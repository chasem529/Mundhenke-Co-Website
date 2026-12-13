import { get, list, put } from "@vercel/blob";
import { FIXTURE_CAMPAIGN, FIXTURE_CARDS } from "../data/fixture-cards";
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

async function readBlob<T>(path: string): Promise<T | null> {
  const result = await get(path, { access: "private", useCache: false });
  if (!result?.stream) return null;
  const text = await new Response(result.stream).text();
  if (!text) return null;
  return JSON.parse(text) as T;
}

async function writeBlob(path: string, value: unknown): Promise<void> {
  await put(path, JSON.stringify(value), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

async function listPaths(prefix: string): Promise<string[]> {
  const paths: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    for (const blob of page.blobs) paths.push(blob.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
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

async function scanAllCards(): Promise<Map<string, Card>> {
  const map = new Map<string, Card>();
  if (!useBlob()) {
    seedMemory();
    for (const cards of memory.cards.values()) {
      for (const card of cards) map.set(card.cardId, card);
    }
    return map;
  }
  const campaigns = await listCampaigns();
  for (const campaign of campaigns) {
    for (const card of await getCards(campaign.id)) map.set(card.cardId, card);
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

export async function findCard(cardId: string): Promise<Card | null> {
  const map = await loadLookup();
  return map.get(cardId) ?? null;
}

export async function replaceCampaign(name: string, id: string, cards: Card[]): Promise<void> {
  const info: CampaignInfo = {
    id,
    name,
    updatedAt: new Date().toISOString(),
    cardCount: cards.length,
  };
  if (!useBlob()) {
    seedMemory();
    const rest = memory.campaigns.filter((item) => item.id !== id);
    memory.campaigns = [info, ...rest];
    memory.cards.set(id, cards);
    lookupCache = null;
    rememberLookup(await scanAllCards());
    return;
  }
  await writeBlob(`campaigns/${id}/cards.json`, cards);
  const index = (await readBlob<{ campaigns: CampaignInfo[] }>("campaigns/index.json")) ?? { campaigns: [] };
  index.campaigns = [info, ...index.campaigns.filter((item) => item.id !== id)];
  await writeBlob("campaigns/index.json", index);
  lookupCache = null;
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
  await put(
    `events/${card.campaign}/${card.cardId}/${Date.now()}-${type}-${suffix}.json`,
    JSON.stringify({ cardId: card.cardId, campaign: card.campaign, type, at }),
    { access: "private", addRandomSuffix: false, contentType: "application/json" },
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
