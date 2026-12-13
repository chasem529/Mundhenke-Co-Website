import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { LOGIN_FAILURE_LIMIT, LOGIN_LOCK_MS, SESSION_MAX_AGE_SECONDS } from "./limits";
import { noteThrottleFailure, noteThrottleSuccess, throttleBlocked } from "./throttle";

const COOKIE = "mc_session";
const MAX_AGE = SESSION_MAX_AGE_SECONDS;

type Session = { exp: number; csrf: string };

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

export async function loginBlocked(key: string): Promise<boolean> {
  return throttleBlocked("login", key);
}

export async function noteLoginFailure(key: string): Promise<void> {
  await noteThrottleFailure("login", key, LOGIN_FAILURE_LIMIT, LOGIN_LOCK_MS);
}

export async function noteLoginSuccess(key: string): Promise<void> {
  await noteThrottleSuccess("login", key);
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
