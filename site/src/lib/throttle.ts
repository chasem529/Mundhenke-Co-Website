import { createHash } from "node:crypto";
import { get, put } from "@vercel/blob";

type Bucket = { count: number; until: number };

const memory = new Map<string, Bucket>();
const empty: Bucket = { count: 0, until: 0 };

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
 * The in-memory map is a cache. When Blob is configured, the blob is the
 * record that survives a new serverless instance. Keys are hashes, so the
 * network address is not stored as text.
 */
async function readBucket(scope: string, key: string): Promise<Bucket> {
  const id = digest(scope, key);
  const cached = memory.get(id);
  if (cached && cached.until > Date.now()) return cached;
  if (!useBlob()) return fresh(cached ?? empty);
  try {
    const result = await get(`throttle/${scope}/${id}.json`, { access: "private", useCache: false });
    if (!result?.stream) return fresh(cached ?? empty);
    const text = await new Response(result.stream).text();
    if (!text) return fresh(cached ?? empty);
    const parsed = JSON.parse(text) as Partial<Bucket>;
    const row = fresh({
      count: typeof parsed.count === "number" ? parsed.count : 0,
      until: typeof parsed.until === "number" ? parsed.until : 0,
    });
    memory.set(id, row);
    return row;
  } catch {
    return fresh(cached ?? empty);
  }
}

async function writeBucket(scope: string, key: string, row: Bucket): Promise<void> {
  const id = digest(scope, key);
  const next = fresh(row);
  memory.set(id, next);
  if (!useBlob()) return;
  try {
    await put(`throttle/${scope}/${id}.json`, JSON.stringify(next), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  } catch {
    // This instance still enforces the in-memory row.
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
  const row = await readBucket(scope, key);
  if (row.until > Date.now()) return;
  const next: Bucket = { count: row.count + 1, until: 0 };
  if (next.count >= limit) {
    next.until = Date.now() + windowMs;
    next.count = 0;
  }
  await writeBucket(scope, key, next);
}

export async function noteThrottleSuccess(scope: string, key: string): Promise<void> {
  await writeBucket(scope, key, empty);
}

/** True when the cooldown window is not active. Does not start one. */
export async function cooldownOpen(scope: string, key: string): Promise<boolean> {
  const row = await readBucket(scope, key);
  return row.until <= Date.now();
}

export async function startCooldown(scope: string, key: string, windowMs: number): Promise<void> {
  await writeBucket(scope, key, { count: 1, until: Date.now() + windowMs });
}
