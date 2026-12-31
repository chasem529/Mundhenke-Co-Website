import * as vercelBlob from "@vercel/blob";
import { FIXTURE_CAMPAIGN, FIXTURE_CARDS } from "../data/fixture-cards";
import { blobKey, stripBlobPrefix } from "./blob-prefix";
import type { Card, CardStatus } from "./cards";
import { CARD_LOOKUP_TTL_MS, SCAN_COOLDOWN_MS } from "./limits";
import { cooldownOpen, startCooldown } from "./throttle";

export type CampaignInfo = { id: string; name: string; updatedAt: string; cardCount: number };
export type CampaignMailing = { mailed: boolean; mailedAt: string | null };
export type EventKind = "visit" | "request";

type Memory = {
  campaigns: CampaignInfo[];
  cards: Map<string, Card[]>;
  status: Map<string, CardStatus>;
  mailing: Map<string, CampaignMailing>;
  events: { campaign: string; cardId: string; type: EventKind; at: string }[];
};

const memory: Memory = {
  campaigns: [],
  cards: new Map(),
  status: new Map(),
  mailing: new Map(),
  events: [],
};

let lookupCache: { at: number; cards: Map<string, Card> } | null = null;

function rememberLookup(cards: Map<string, Card>): void {
  lookupCache = { at: Date.now(), cards };
}

function cachedLookup(): Map<string, Card> | null {
  if (!lookupCache) return null;
  if (Date.now() - lookupCache.at > CARD_LOOKUP_TTL_MS) return null;
  return lookupCache.cards;
}

function useBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function statusKey(campaign: string, cardId: string): string {
  return `${campaign}/${cardId}`;
}

function seedMemory(): void {
  if (memory.campaigns.length) return;
  memory.campaigns.push({
    id: FIXTURE_CAMPAIGN,
    name: "Fixture local only",
    updatedAt: "2026-12-11T00:00:00.000Z",
    cardCount: FIXTURE_CARDS.length,
  });
  memory.cards.set(FIXTURE_CAMPAIGN, FIXTURE_CARDS.map((card) => ({ ...card })));
}

/**
 * The Blob calls the store makes, keyed by full (already prefixed) pathname.
 * Production uses @vercel/blob; tests swap in an in-memory backend.
 */
export type BlobRead = { text: string; etag?: string };
export type BlobWriteOptions = {
  /** false: fail if the blob exists (atomic create). */
  allowOverwrite: boolean;
  /** Only write if the stored blob still has this ETag. */
  ifMatch?: string;
};

export type BlobBackend = {
  read(key: string): Promise<BlobRead | null>;
  /** Resolves with the ETag of the version just written, when the backend reports one. */
  write(key: string, body: string, options: BlobWriteOptions): Promise<{ etag?: string }>;
  list(prefix: string, cursor?: string): Promise<{ pathnames: string[]; cursor?: string }>;
  /**
   * Deletes the keys. With ifMatch, exactly one key is allowed and it is
   * deleted only if its stored ETag still matches; otherwise this rejects
   * with a precondition failure and nothing is deleted.
   */
  del(keys: string[], options?: { ifMatch?: string }): Promise<void>;
};

const vercelBackend: BlobBackend = {
  async read(key) {
    const result = await vercelBlob.get(key, { access: "private", useCache: false });
    if (!result?.stream || result.statusCode !== 200) return null;
    const text = await new Response(result.stream).text();
    return { text, etag: result.blob.etag || undefined };
  },
  async write(key, body, { allowOverwrite, ifMatch }) {
    const result = await vercelBlob.put(key, body, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite,
      contentType: "application/json",
      ...(ifMatch ? { ifMatch } : {}),
    });
    return { etag: result.etag || undefined };
  },
  async list(prefix, cursor) {
    const page = await vercelBlob.list({ prefix, cursor, limit: 1000 });
    return { pathnames: page.blobs.map((blob) => blob.pathname), cursor: page.hasMore ? page.cursor : undefined };
  },
  async del(keys, options) {
    if (options?.ifMatch) {
      // The SDK only supports ifMatch when deleting a single blob.
      if (keys.length !== 1) throw new Error("Conditional delete takes exactly one key.");
      await vercelBlob.del(keys[0], { ifMatch: options.ifMatch });
      return;
    }
    await vercelBlob.del(keys);
  },
};

let blob: BlobBackend = vercelBackend;

/** Test hook: swap the Blob backend (null restores @vercel/blob) and drop warm caches. */
export function setBlobBackendForTest(backend: BlobBackend | null): void {
  blob = backend ?? vercelBackend;
  lookupCache = null;
  cardCache.clear();
}

/** A quoted entity tag (RFC 9110 entity-tag), optionally weak. */
const QUOTED_ETAG = /^(W\/)?("[\x21\x23-\x7e\x80-\xff]*")$/;

/**
 * Observed Vercel Blob behavior, not a general HTTP guarantee: get() has
 * returned a weak ETag (W/"...") for responses it served compressed (seen on
 * larger card JSON), while head() and list() returned the same quoted value
 * without the W/ prefix for that object. ifMatch uses strong comparison, so
 * the weak form never matches and every overwrite of such a card failed as a
 * conflict. Dropping the prefix lets the conditional write compare that
 * value; if the object changed since the read, its ETag differs and the
 * write is still rejected.
 *
 * Only a well-formed quoted ETag is normalized. A malformed weak value comes
 * back as undefined, so callers treat it as missing and fail closed rather
 * than writing without a validator. Any other value is returned unchanged.
 */
export function strongEtag(etag: string | undefined): string | undefined {
  if (!etag) return undefined;
  const match = QUOTED_ETAG.exec(etag);
  if (match) return match[2];
  return etag.startsWith("W/") ? undefined : etag;
}

async function readBlobWithEtag<T>(path: string): Promise<{ value: T; etag?: string } | null> {
  const result = await blob.read(blobKey(path));
  if (!result?.text) return null;
  return { value: JSON.parse(result.text) as T, etag: strongEtag(result.etag) };
}

async function readBlob<T>(path: string): Promise<T | null> {
  return (await readBlobWithEtag<T>(path))?.value ?? null;
}

/** A conditional write lost a race (blob already exists, or its ETag moved). */
function isWriteConflict(error: unknown): boolean {
  if (error instanceof vercelBlob.BlobPreconditionFailedError) return true;
  return error instanceof Error && /already exists|precondition|overwrite|conflict/i.test(error.message);
}

async function writeBlob(path: string, value: unknown): Promise<void> {
  await blob.write(blobKey(path), JSON.stringify(value), { allowOverwrite: true });
}

async function listPaths(prefix: string): Promise<string[]> {
  const paths: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await blob.list(blobKey(prefix), cursor);
    for (const pathname of page.pathnames) paths.push(stripBlobPrefix(pathname));
    cursor = page.cursor;
  } while (cursor);
  return paths;
}

export async function listCampaigns(): Promise<CampaignInfo[]> {
  if (!useBlob()) {
    seedMemory();
    return [...memory.campaigns].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  const index = await readBlob<{ campaigns: CampaignInfo[] }>("campaigns/index.json");
  return [...(index?.campaigns ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const unmailed: CampaignMailing = { mailed: false, mailedAt: null };

export async function getMailing(campaign: string): Promise<CampaignMailing> {
  if (!useBlob()) {
    seedMemory();
    return memory.mailing.get(campaign) ?? unmailed;
  }
  return (await readBlob<CampaignMailing>(`campaigns/${campaign}/mailed.json`)) ?? unmailed;
}

export async function setMailing(campaign: string, mailed: boolean): Promise<CampaignMailing> {
  const next: CampaignMailing = { mailed, mailedAt: mailed ? new Date().toISOString() : null };
  if (!useBlob()) {
    seedMemory();
    memory.mailing.set(campaign, next);
    return next;
  }
  await writeBlob(`campaigns/${campaign}/mailed.json`, next);
  return next;
}

export async function getCards(campaign: string): Promise<Card[]> {
  if (!useBlob()) {
    seedMemory();
    return memory.cards.get(campaign) ?? [];
  }
  return (await readBlob<Card[]>(`campaigns/${campaign}/cards.json`)) ?? [];
}

/** Newest campaign first, so an older campaign never overwrites a newer one's card. */
async function scanAllCards(): Promise<Map<string, Card>> {
  const map = new Map<string, Card>();
  for (const campaign of await listCampaigns()) {
    for (const card of await getCards(campaign.id)) {
      if (!map.has(card.cardId)) map.set(card.cardId, card);
    }
  }
  return map;
}

async function persistLookup(map: Map<string, Card>): Promise<void> {
  rememberLookup(map);
  if (!useBlob() || map.size === 0) return;
  await writeBlob("campaigns/lookup.json", { cards: [...map.values()] });
}

async function loadLookup(): Promise<Map<string, Card>> {
  const cached = cachedLookup();
  if (cached) return cached;
  if (!useBlob()) {
    const map = await scanAllCards();
    rememberLookup(map);
    return map;
  }
  const stored = await readBlob<{ cards: Card[] }>("campaigns/lookup.json");
  if (stored?.cards?.length) {
    const map = new Map(stored.cards.map((card) => [card.cardId, card]));
    rememberLookup(map);
    return map;
  }
  const map = await scanAllCards();
  await persistLookup(map);
  return map;
}

/** Per-card hits read from cards/<cardId>.json, kept as long as the lookup cache. */
const cardCache = new Map<string, { at: number; card: Card }>();
const CARD_CACHE_MAX = 1000;
const CARD_WRITE_BATCH = 16;

function cardPath(cardId: string): string {
  return `cards/${cardId}.json`;
}

function cachedCard(cardId: string): Card | null {
  const hit = cardCache.get(cardId);
  if (!hit) return null;
  if (Date.now() - hit.at > CARD_LOOKUP_TTL_MS) {
    cardCache.delete(cardId);
    return null;
  }
  return hit.card;
}

function rememberCard(card: Card): void {
  if (cardCache.size >= CARD_CACHE_MAX) {
    const oldest = cardCache.keys().next().value;
    if (oldest !== undefined) cardCache.delete(oldest);
  }
  cardCache.set(card.cardId, { at: Date.now(), card });
}

/**
 * With Blob: memory first, then the small cards/<cardId>.json written at
 * import. Campaigns imported before those files existed are still found
 * through campaigns/lookup.json, or a scan of every campaign.
 */
export async function findCard(cardId: string): Promise<Card | null> {
  if (!useBlob()) {
    const map = await loadLookup();
    return map.get(cardId) ?? null;
  }
  const cached = cachedCard(cardId) ?? cachedLookup()?.get(cardId);
  if (cached) return cached;
  const direct = await readBlob<Card>(cardPath(cardId));
  if (direct?.cardId === cardId) {
    rememberCard(direct);
    return direct;
  }
  const map = await loadLookup();
  return map.get(cardId) ?? null;
}

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(run));
  }
}

/** Throws if any incoming card id already belongs to a different campaign. */
async function assertCardsUnique(id: string, cards: Card[]): Promise<void> {
  const incoming = new Set(cards.map((card) => card.cardId));
  for (const other of await listCampaigns()) {
    if (other.id === id) continue;
    for (const card of await getCards(other.id)) {
      if (incoming.has(card.cardId)) {
        throw new Error(`Card ${card.cardId} already belongs to campaign ${other.id}.`);
      }
    }
  }
}

/** In-memory twin of assertCardsUnique. Synchronous, so no import can interleave. */
function assertCardsUniqueInMemory(id: string, cards: Card[]): void {
  const incoming = new Set(cards.map((card) => card.cardId));
  for (const other of memory.campaigns) {
    if (other.id === id) continue;
    for (const card of memory.cards.get(other.id) ?? []) {
      if (incoming.has(card.cardId)) {
        throw new Error(`Card ${card.cardId} already belongs to campaign ${other.id}.`);
      }
    }
  }
}

type CardClaim = { card: Card; etag?: string; previous?: Card };
/** A card file this import wrote: the ETag of its write, and what it replaced. */
type WrittenCard = { card: Card; writtenEtag?: string; previous?: Card };

/**
 * Reads each incoming card's file. Throws, before anything is written, if one
 * already belongs to another campaign or has no usable ETag (an existing card
 * is only ever overwritten conditionally).
 */
async function readCardClaims(id: string, cards: Card[]): Promise<CardClaim[]> {
  const claims: CardClaim[] = [];
  await inBatches(cards, CARD_WRITE_BATCH, async (card) => {
    const stored = await readBlobWithEtag<Card>(cardPath(card.cardId));
    if (stored && stored.value.campaign !== id) {
      throw new Error(`Card ${card.cardId} already belongs to campaign ${stored.value.campaign}.`);
    }
    if (stored && !stored.etag) {
      throw new Error(`Card ${card.cardId} has no usable ETag, so it cannot be replaced safely.`);
    }
    claims.push({ card, etag: stored?.etag, previous: stored?.value });
  });
  return claims;
}

/**
 * Writes card files in batches. Every write settles before this returns, and
 * `onWritten` runs for each successful write even when another one fails.
 */
async function writeCardClaims(
  claims: CardClaim[],
  options: (claim: CardClaim) => BlobWriteOptions,
  onWritten: (claim: CardClaim, writtenEtag: string | undefined) => void,
): Promise<void> {
  let failure: unknown = null;
  for (let i = 0; i < claims.length; i += CARD_WRITE_BATCH) {
    const results = await Promise.allSettled(
      claims.slice(i, i + CARD_WRITE_BATCH).map(async (claim) => {
        const writeOptions = options(claim);
        let written: { etag?: string };
        try {
          written = await blob.write(blobKey(cardPath(claim.card.cardId)), JSON.stringify(claim.card), writeOptions);
        } catch (error) {
          if (isWriteConflict(error)) {
            throw new Error(`Card ${claim.card.cardId} is being imported by another campaign.`);
          }
          throw error;
        }
        onWritten(claim, written?.etag);
      }),
    );
    for (const result of results) {
      if (result.status === "rejected" && failure === null) failure = result.reason;
    }
    if (failure !== null) throw failure;
  }
}

/**
 * Claims card files in two phases so a failed import never leaves an
 * existing card modified:
 *
 * 1. New cards are written with allowOverwrite: false, so only one campaign
 *    can create each. No existing card file is touched in this phase.
 * 2. Only once every new card is ours are existing cards of this campaign
 *    overwritten, with ifMatch so a concurrent change is not lost.
 *
 * Each card created goes into `created`, and each card overwritten (with
 * its previous contents) into `overwritten`, even when a write fails, so the
 * caller can undo them. Both record the ETag of this import's write, so the
 * undo only touches a file nothing has written since.
 */
async function claimCards(
  claims: CardClaim[],
  created: Map<string, WrittenCard>,
  overwritten: Map<string, WrittenCard>,
): Promise<void> {
  const fresh = claims.filter((claim) => !claim.previous);
  const existing = claims.filter((claim) => claim.previous);
  await writeCardClaims(
    fresh,
    () => ({ allowOverwrite: false }),
    ({ card }, writtenEtag) => created.set(card.cardId, { card, writtenEtag }),
  );
  await writeCardClaims(
    existing,
    ({ card, etag }) => {
      // readCardClaims already rejects this; never fall back to an unconditional overwrite.
      if (!etag) throw new Error(`Card ${card.cardId} has no usable ETag, so it cannot be replaced safely.`);
      return { allowOverwrite: true, ifMatch: etag };
    },
    ({ card, previous }, writtenEtag) => overwritten.set(card.cardId, { card, writtenEtag, previous }),
  );
}

/**
 * True if the card file still appears to hold exactly this import's write.
 * Without an ETag from the write, ownership cannot be established, so this
 * is false and the rollback leaves the file alone. This is only a pre-check:
 * the rollback mutation itself is conditional on the write's ETag.
 */
async function stillOurs(id: string, written: WrittenCard): Promise<boolean> {
  if (!written.writtenEtag) return false;
  const stored = await readBlobWithEtag<Card>(cardPath(written.card.cardId));
  if (!stored || stored.value.campaign !== id) return false;
  return stored.etag === written.writtenEtag;
}

/**
 * Writes back the previous contents of cards this import overwrote, only
 * while the file still holds this import's write. The restore is conditional
 * (ifMatch on this import's write), so a newer import that wrote the card in
 * the meantime is never reverted; that lost race is not an error.
 */
async function restoreCards(id: string, overwritten: Map<string, WrittenCard>): Promise<void> {
  let failure: unknown = null;
  await inBatches([...overwritten.values()], CARD_WRITE_BATCH, async (written) => {
    const { previous, writtenEtag } = written;
    if (!previous || !writtenEtag) return;
    try {
      if (!(await stillOurs(id, written))) return;
      await blob.write(blobKey(cardPath(previous.cardId)), JSON.stringify(previous), {
        allowOverwrite: true,
        ifMatch: writtenEtag,
      });
    } catch (error) {
      if (isWriteConflict(error)) return;
      if (failure === null) failure = error;
    }
  });
  if (failure !== null) throw failure;
}

/**
 * Deletes card files this import created, only while each still holds this
 * import's write. Each delete is conditional (ifMatch on this import's
 * write), so a newer import that wrote the card in the meantime keeps it;
 * that lost race is not an error.
 */
async function releaseCards(id: string, created: WrittenCard[]): Promise<void> {
  let failure: unknown = null;
  await inBatches(created, CARD_WRITE_BATCH, async (written) => {
    const { writtenEtag } = written;
    if (!writtenEtag) return;
    try {
      if (!(await stillOurs(id, written))) return;
      await blob.del([blobKey(cardPath(written.card.cardId))], { ifMatch: writtenEtag });
    } catch (error) {
      if (isWriteConflict(error)) return;
      if (failure === null) failure = error;
    }
  });
  if (failure !== null) throw failure;
}

/**
 * Card files dropped from a re-imported campaign. A file is deleted only if
 * it still belongs to this campaign, so a code that moved keeps its file.
 */
async function staleCardKeys(id: string, previous: Card[], current: Card[]): Promise<string[]> {
  const keep = new Set(current.map((card) => card.cardId));
  const dropped = previous.map((card) => card.cardId).filter((cardId) => !keep.has(cardId));
  const keys: string[] = [];
  await inBatches(dropped, CARD_WRITE_BATCH, async (cardId) => {
    const stored = await readBlob<Card>(cardPath(cardId));
    if (stored && stored.campaign === id) keys.push(blobKey(cardPath(cardId)));
  });
  return keys;
}

/**
 * Retry-safe with Blob: the campaign manifest (campaigns/<id>/cards.json) is
 * written only after every card file is written and every stale one deleted.
 * If a step throws, the manifest still lists the previous cards, so a retry
 * finds and deletes every stale card file again.
 *
 * Card ownership is claimed with conditional writes, so two concurrent
 * imports that share a cardId cannot both succeed. New cards are claimed
 * before any existing card is overwritten; on failure the import deletes the
 * card files it created and restores the ones it overwrote before rethrowing.
 */
export async function replaceCampaign(name: string, id: string, cards: Card[]): Promise<void> {
  const info: CampaignInfo = {
    id,
    name,
    updatedAt: new Date().toISOString(),
    cardCount: cards.length,
  };
  cardCache.clear();
  if (!useBlob()) {
    // No await between the check and the update, so concurrent imports
    // sharing a cardId cannot both pass.
    seedMemory();
    assertCardsUniqueInMemory(id, cards);
    const rest = memory.campaigns.filter((item) => item.id !== id);
    memory.campaigns = [info, ...rest];
    memory.cards.set(id, cards);
    lookupCache = null;
    rememberLookup(await scanAllCards());
    return;
  }
  // Covers legacy campaigns whose cards have no cards/<cardId>.json yet.
  await assertCardsUnique(id, cards);
  const previous = (await readBlob<Card[]>(`campaigns/${id}/cards.json`)) ?? [];
  const claims = await readCardClaims(id, cards);
  const before = new Set(previous.map((card) => card.cardId));
  const created = new Map<string, WrittenCard>();
  const overwritten = new Map<string, WrittenCard>();
  try {
    await claimCards(claims, created, overwritten);
    const stale = await staleCardKeys(id, previous, cards);
    if (stale.length) await blob.del(stale);
    await writeBlob(`campaigns/${id}/cards.json`, cards);
  } catch (error) {
    const claimed = [...created.values()].filter(({ card }) => !before.has(card.cardId));
    cardCache.clear();
    if (claimed.length) await releaseCards(id, claimed).catch(() => undefined);
    if (overwritten.size) await restoreCards(id, overwritten).catch(() => undefined);
    cardCache.clear();
    throw error;
  }
  const index = (await readBlob<{ campaigns: CampaignInfo[] }>("campaigns/index.json")) ?? { campaigns: [] };
  index.campaigns = [info, ...index.campaigns.filter((item) => item.id !== id)];
  await writeBlob("campaigns/index.json", index);
  lookupCache = null;
  cardCache.clear();
  // The legacy lookup stays current so its fallback never serves a removed card.
  await persistLookup(await scanAllCards());
}

export async function recordScan(card: Card, type: EventKind, ip: string): Promise<boolean> {
  const key = `${type}:${card.cardId}:${ip || "unknown"}`;
  if (!(await cooldownOpen("scan", key))) return false;
  await recordEvent(card, type);
  await startCooldown("scan", key, SCAN_COOLDOWN_MS);
  return true;
}

export async function recordEvent(card: Card, type: EventKind): Promise<void> {
  const at = new Date().toISOString();
  if (!useBlob()) {
    seedMemory();
    memory.events.push({ campaign: card.campaign, cardId: card.cardId, type, at });
    return;
  }
  const suffix = Math.random().toString(16).slice(2, 8);
  await blob.write(
    blobKey(`events/${card.campaign}/${card.cardId}/${Date.now()}-${type}-${suffix}.json`),
    JSON.stringify({ cardId: card.cardId, campaign: card.campaign, type, at }),
    { allowOverwrite: false },
  );
}

export async function listEvents(campaign: string): Promise<{ cardId: string; type: EventKind; at: string }[]> {
  if (!useBlob()) {
    seedMemory();
    return memory.events.filter((event) => event.campaign === campaign);
  }
  const paths = await listPaths(`events/${campaign}/`);
  return paths.flatMap((path) => {
    const match = path.match(/events\/[^/]+\/([^/]+)\/(\d+)-(visit|request)-/);
    if (!match) return [];
    return [{ cardId: match[1], type: match[3] as EventKind, at: new Date(Number(match[2])).toISOString() }];
  });
}

export async function getStatus(campaign: string, cardId: string): Promise<CardStatus> {
  const empty = { reportDelivered: false, meetingBooked: false, clientWon: false };
  if (!useBlob()) {
    return memory.status.get(statusKey(campaign, cardId)) ?? empty;
  }
  return (await readBlob<CardStatus>(`status/${campaign}/${cardId}.json`)) ?? empty;
}

export async function getStatuses(campaign: string, cardIds: string[]): Promise<Map<string, CardStatus>> {
  const map = new Map<string, CardStatus>();
  await Promise.all(cardIds.map(async (cardId) => {
    map.set(cardId, await getStatus(campaign, cardId));
  }));
  return map;
}

export async function toggleStatus(
  campaign: string,
  cardId: string,
  field: keyof CardStatus,
): Promise<CardStatus> {
  const current = await getStatus(campaign, cardId);
  const next = { ...current, [field]: !current[field] };
  if (!useBlob()) {
    memory.status.set(statusKey(campaign, cardId), next);
    return next;
  }
  await writeBlob(`status/${campaign}/${cardId}.json`, next);
  return next;
}
