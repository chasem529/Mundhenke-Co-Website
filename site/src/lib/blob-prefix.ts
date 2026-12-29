/**
 * One Blob namespace shared by store.ts and throttle.ts.
 *
 * Production (VERCEL_ENV=production) always uses unprefixed paths, even if
 * BLOB_PREFIX is set by mistake. Preview must set a valid BLOB_PREFIX, or
 * every Blob call throws, so a preview deploy can never touch Production
 * paths. A BLOB_PREFIX that is set but invalid also throws instead of being
 * silently dropped.
 */

/** Production top-level directories. A prefix may not start with one of these. */
export const RESERVED_BLOB_DIRS: readonly string[] = ["campaigns", "events", "status", "throttle", "cards"];

/**
 * Trims spaces and outer slashes. Returns "" for anything unsafe: empty,
 * "..", "//", characters outside [a-zA-Z0-9/_-], or a first segment that is
 * a reserved Production directory.
 */
export function sanitizeBlobPrefix(raw: string | undefined): string {
  const value = (raw ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!value) return "";
  if (value.includes("..") || value.includes("//") || !/^[a-zA-Z0-9/_-]+$/.test(value)) return "";
  const first = value.split("/")[0].toLowerCase();
  if (RESERVED_BLOB_DIRS.includes(first)) return "";
  return value;
}

/** The prefix for Blob paths in this environment. Throws when Preview is not isolated. */
export function resolveBlobPrefix(env?: NodeJS.ProcessEnv): string {
  const source = env ?? process.env;
  if (source.VERCEL_ENV === "production") return "";
  const prefix = sanitizeBlobPrefix(source.BLOB_PREFIX);
  if (source.VERCEL_ENV === "preview" && !prefix) {
    throw new Error("Preview requires a valid BLOB_PREFIX.");
  }
  if (source.BLOB_PREFIX?.trim() && !prefix) throw new Error("Invalid BLOB_PREFIX.");
  return prefix;
}

export function blobKey(path: string, env?: NodeJS.ProcessEnv): string {
  const prefix = resolveBlobPrefix(env);
  return prefix ? `${prefix}/${path}` : path;
}

export function stripBlobPrefix(path: string, env?: NodeJS.ProcessEnv): string {
  const prefix = resolveBlobPrefix(env);
  return prefix && path.startsWith(`${prefix}/`) ? path.slice(prefix.length + 1) : path;
}
