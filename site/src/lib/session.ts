import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const COOKIE = "mc_session";
const MAX_AGE = 60 * 60 * 12;

type Session = { exp: number; csrf: string };

const failures = new Map<string, { count: number; until: number }>();

function secret(): string {
  return process.env.DASHBOARD_SESSION_SECRET?.trim() ?? "";
}

export function passwordsMatch(submitted: string): boolean {
  const expected = process.env.DASHBOARD_PASSWORD ?? "";
  const left = createHash("sha256").update(expected).digest();
  const right = createHash("sha256").update(submitted).digest();
  const same = timingSafeEqual(left, right);
  return Boolean(expected) && same;
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}

export function loginBlocked(key: string): boolean {
  const row = failures.get(key);
  if (!row) return false;
  if (row.until > Date.now()) return true;
  if (row.until && row.until <= Date.now()) failures.delete(key);
  return false;
}

export function noteLoginFailure(key: string): void {
  const row = failures.get(key) ?? { count: 0, until: 0 };
  row.count += 1;
  if (row.count >= 8) {
    row.until = Date.now() + 10 * 60 * 1000;
    row.count = 0;
  }
  failures.set(key, row);
}

export function noteLoginSuccess(key: string): void {
  failures.delete(key);
}

export function createSessionToken(): { token: string; csrf: string } | null {
  if (!secret()) return null;
  const csrf = randomBytes(24).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + MAX_AGE * 1000, csrf } satisfies Session)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(payload).digest("base64url");
  return { token: `${payload}.${mac}`, csrf };
}

export function readSessionToken(token: string | undefined): Session | null {
  if (!token || !secret()) return null;
  const split = token.lastIndexOf(".");
  if (split < 1) return null;
  const payload = token.slice(0, split);
  const mac = token.slice(split + 1);
  const expected = createHmac("sha256", secret()).update(payload).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (!data.exp || data.exp < Date.now() || !data.csrf) return null;
    return data;
  } catch {
    return null;
  }
}

export function sessionFromRequest(request: Request): Session | null {
  const header = request.headers.get("cookie") ?? "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return readSessionToken(match?.[1] ? decodeURIComponent(match[1]) : undefined);
}

export function csrfMatches(session: Session, supplied: string): boolean {
  const left = createHash("sha256").update(session.csrf).digest();
  const right = createHash("sha256").update(supplied).digest();
  return timingSafeEqual(left, right);
}

export const sessionCookie = {
  name: COOKIE,
  options(secure: boolean) {
    return {
      httpOnly: true,
      secure,
      sameSite: "strict" as const,
      path: "/",
      maxAge: MAX_AGE,
    };
  },
};
