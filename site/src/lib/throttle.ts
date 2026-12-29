import { createHash } from "node:crypto";
import { BlobError, BlobPreconditionFailedError, BlobUnknownError, get, put } from "@vercel/blob";
import { resolveBlobPrefix, sanitizeBlobPrefix } from "./blob-prefix";

type Bucket = { count: number; until: number };
type Stored = { row: Bucket; etag: string | null };

const memory = new Map<string, Bucket>();
const empty: Bucket = { count: 0, until: 0 };
const WRITE_ATTEMPTS = 4;

function useBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function digest(scope: string, key: string): string {
  return createHash("sha256").update(`${scope}\0${key}`).digest("hex");
}

function fresh(row: Bucket): Bucket {
  if (row.until > 0 && row.until <= Date.now()) return { count: 0, until: 0 };
  return { count: row.count, until: row.until };
}

/**
 * The Blob namespace for counters. With Blob on, this is the same fail-closed
 * prefix store.ts uses (Preview without a valid BLOB_PREFIX throws). Without
 * a token there is no Blob to protect, so local runs never throw; a valid
 * prefix still separates the in-memory keys.
 */
function namespace(env?: NodeJS.ProcessEnv): string {
  const source = env ?? process.env;
  if (Boolean(source.BLOB_READ_WRITE_TOKEN?.trim())) return resolveBlobPrefix(source);
  return source.VERCEL_ENV === "production" ? "" : sanitizeBlobPrefix(source.BLOB_PREFIX);
}

/** Blob path for one counter. Exported for tests. */
export function throttleBlobPath(scope: string, key: string, env?: NodeJS.ProcessEnv): string {
  const prefix = namespace(env);
  const path = `throttle/${scope}/${digest(scope, key)}.json`;
  return prefix ? `${prefix}/${path}` : path;
}

/** In-memory cache key for one counter. Exported for tests. */
export function throttleMemoryKey(scope: string, key: string, env?: NodeJS.ProcessEnv): string {
  return `${namespace(env)}\0${digest(scope, key)}`;
}

/**
 * The in-memory map is a cache. When Blob is configured, the blob is the
 * record that survives a new serverless instance. Keys are hashes, so the
 * network address is not stored as text.
 *
 * Writes use Blob's ifMatch (ETag) so two instances cannot both apply the
 * same count. A lost race throws BlobPreconditionFailedError and the loop
 * reads again. Creating the first blob uses allowOverwrite: false, and a
 * collision is retried the same way.
 *
 * This is still not a substitute for the Vercel Firewall rate-limit rules.
 * Those rules are required. A burst can reach the function before this
 * counter is stored, and the counter only sees requests that get this far.
 * The dashboard steps are in DOMAIN-SETUP.md.
 */
function retryWrite(error: unknown): boolean {
  if (error instanceof BlobPreconditionFailedError || error instanceof BlobUnknownError) return true;
  return error instanceof BlobError && /already exists|precondition|overwrite|conflict/i.test(error.message);
}

async function loadFromBlob(path: string): Promise<Stored> {
  const result = await get(path, { access: "private", useCache: false });
  if (!result?.stream || result.statusCode !== 200) return { row: empty, etag: null };
  const text = await new Response(result.stream).text();
  if (!text) return { row: empty, etag: result.blob.etag || null };
  const parsed = JSON.parse(text) as Partial<Bucket>;
  return {
    row: fresh({
      count: typeof parsed.count === "number" ? parsed.count : 0,
      until: typeof parsed.until === "number" ? parsed.until : 0,
    }),
    etag: result.blob.etag || null,
  };
}

async function readBucket(scope: string, key: string): Promise<Bucket> {
  const id = throttleMemoryKey(scope, key);
  const cached = memory.get(id);
  if (cached && cached.until > Date.now()) return cached;
  if (!useBlob()) return fresh(cached ?? empty);
  // Outside the try: a Preview without BLOB_PREFIX must fail, not fall back.
  const path = throttleBlobPath(scope, key);
  try {
    const stored = await loadFromBlob(path);
    memory.set(id, stored.row);
    return stored.row;
  } catch {
    return fresh(cached ?? empty);
  }
}

async function updateBucket(scope: string, key: string, mutate: (row: Bucket) => Bucket): Promise<void> {
  const id = throttleMemoryKey(scope, key);
  if (!useBlob()) {
    const next = fresh(mutate(fresh(memory.get(id) ?? empty)));
    memory.set(id, next);
    return;
  }
  const path = throttleBlobPath(scope, key);
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    let stored: Stored;
    try {
      stored = await loadFromBlob(path);
    } catch {
      memory.set(id, fresh(mutate(fresh(memory.get(id) ?? empty))));
      return;
    }
    const next = fresh(mutate(stored.row));
    if (stored.etag && JSON.stringify(next) === JSON.stringify(stored.row)) {
      memory.set(id, next);
      return;
    }
    try {
      await put(path, JSON.stringify(next), {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        ...(stored.etag
          ? { allowOverwrite: true as const, ifMatch: stored.etag }
          : { allowOverwrite: false as const }),
      });
      memory.set(id, next);
      return;
    } catch (error) {
      if (retryWrite(error) && attempt < WRITE_ATTEMPTS - 1) continue;
      memory.set(id, next);
      return;
    }
  }
}

export async function throttleBlocked(scope: string, key: string): Promise<boolean> {
  const row = await readBucket(scope, key);
  return row.until > Date.now();
}

export async function noteThrottleFailure(
  scope: string,
  key: string,
  limit: number,
  windowMs: number,
): Promise<void> {
  if (await throttleBlocked(scope, key)) return;
  await updateBucket(scope, key, (row) => {
    if (row.until > Date.now()) return row;
    const next: Bucket = { count: row.count + 1, until: 0 };
    if (next.count >= limit) {
      next.until = Date.now() + windowMs;
      next.count = 0;
    }
    return next;
  });
}

export async function noteThrottleSuccess(scope: string, key: string): Promise<void> {
  await updateBucket(scope, key, () => empty);
}

/** True when the cooldown window is not active. Does not start one. */
export async function cooldownOpen(scope: string, key: string): Promise<boolean> {
  const row = await readBucket(scope, key);
  return row.until <= Date.now();
}

export async function startCooldown(scope: string, key: string, windowMs: number): Promise<void> {
  await updateBucket(scope, key, () => ({ count: 1, until: Date.now() + windowMs }));
}

/**
 * Counts one event in a fixed window. False once `limit` events are already
 * in the open window. The lead form uses this. Sign-in lockouts use
 * noteThrottleFailure instead, which does not share this shape of window.
 */
export async function consumeWindow(scope: string, key: string, limit: number, windowMs: number): Promise<boolean> {
  let allowed = false;
  await updateBucket(scope, key, (row) => {
    const now = Date.now();
    const open = row.until > now;
    const count = open ? row.count : 0;
    if (count >= limit) {
      allowed = false;
      return { count, until: open ? row.until : now };
    }
    allowed = true;
    return { count: count + 1, until: open ? row.until : now + windowMs };
  });
  return allowed;
}
