import type { APIRoute } from "astro";
import { brand } from "../../data/brand";
import { escapeHtml } from "../../lib/lead";
import {
  MAX_BODY_BYTES,
  buildOnboardingMail,
  buildWelcomeMail,
  honeypotFilled,
  leadMailbox,
  normalizeOnboarding,
  pickFields,
  sendLeadEmail,
} from "../../lib/onboarding";
import {
  ONBOARDING_RATE_LIMIT,
  ONBOARDING_RATE_WINDOW_MS,
} from "../../lib/limits";
import { clientKey } from "../../lib/session";
import { consumeWindow } from "../../lib/throttle";

export const prerender = false;

const SITE_HOSTS = new Set(["mundhenke.co", "www.mundhenke.co"]);

function mediaType(request: Request): string {
  return (request.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
}

function originMatches(origin: string, request: Request): boolean {
  let incoming: URL;
  try {
    incoming = new URL(origin);
  } catch {
    return false;
  }
  const here = new URL(request.url);
  if (incoming.origin === here.origin) return true;
  return (
    incoming.protocol === "https:" &&
    here.protocol === "https:" &&
    SITE_HOSTS.has(incoming.hostname) &&
    SITE_HOSTS.has(here.hostname)
  );
}

function originAllowed(request: Request): boolean {
  const sec = request.headers.get("sec-fetch-site");
  if (sec === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (origin) return originMatches(origin, request);
  const referer = request.headers.get("referer");
  if (!referer) return false;
  try {
    return originMatches(new URL(referer).origin, request);
  } catch {
    return false;
  }
}

function refererPath(request: Request): string {
  const referer = request.headers.get("referer");
  if (!referer) return "";
  try {
    const url = new URL(referer);
    if (!originMatches(url.origin, request)) return "";
    return url.pathname;
  } catch {
    return "";
  }
}

function fail(json: boolean, status: number, error: string): Response {
  if (json) {
    return Response.json(
      { error },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Onboarding not sent</title>
</head>
<body>
<main>
<p>${escapeHtml(error)}</p>
<p><a href="mailto:${escapeHtml(brand.email)}">Email ${escapeHtml(brand.email)}</a></p>
<p><a href="/onboarding">Back to onboarding</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

function succeed(json: boolean): Response {
  if (json) {
    return Response.json(
      { ok: true },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Onboarding received</title>
</head>
<body>
<main>
<p>Onboarding received. We will run a baseline AI visibility audit within 48 hours, then follow up to schedule a kickoff.</p>
<p><a href="/">Back to the homepage</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

type ReadResult =
  | { ok: true; fields: ReturnType<typeof pickFields> }
  | { ok: false; status: number; error: string };

async function readFields(request: Request): Promise<ReadResult> {
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: "That form is too large." };
  }
  let buffer: ArrayBuffer;
  try {
    buffer = await request.arrayBuffer();
  } catch {
    return { ok: false, status: 400, error: "The form could not be read." };
  }
  if (buffer.byteLength > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: "That form is too large." };
  }
  const type = mediaType(request);
  try {
    if (type === "application/json") {
      const parsed = JSON.parse(new TextDecoder().decode(buffer)) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, status: 400, error: "The form could not be read." };
      }
      return {
        ok: true,
        fields: pickFields(parsed as Record<string, unknown>),
      };
    }
    if (type === "application/x-www-form-urlencoded") {
      const params = new URLSearchParams(new TextDecoder().decode(buffer));
      const record: Record<string, unknown> = {};
      for (const [key, value] of params.entries()) record[key] = value;
      return { ok: true, fields: pickFields(record) };
    }
    if (type === "multipart/form-data") {
      const copy = new Request(request.url, {
        method: "POST",
        headers: request.headers,
        body: buffer,
      });
      const form = await copy.formData();
      const record: Record<string, unknown> = {};
      for (const [key, value] of form.entries()) {
        if (typeof value === "string") record[key] = value;
      }
      return { ok: true, fields: pickFields(record) };
    }
  } catch {
    return { ok: false, status: 400, error: "The form could not be read." };
  }
  return {
    ok: false,
    status: 415,
    error: "Send the form as JSON or as a normal form.",
  };
}

export const POST: APIRoute = async ({ request }) => {
  const json = mediaType(request) === "application/json";
  if (!originAllowed(request)) {
    return fail(json, 403, "This form only accepts notes sent from this site.");
  }
  const network = clientKey(request);
  if (
    !(await consumeWindow(
      "onboarding",
      network,
      ONBOARDING_RATE_LIMIT,
      ONBOARDING_RATE_WINDOW_MS,
    ))
  ) {
    return fail(
      json,
      429,
      `Too many notes from this network. Wait a few minutes, or email ${brand.email}.`,
    );
  }
  const read = await readFields(request);
  if (!read.ok) return fail(json, read.status, read.error);
  if (honeypotFilled(read.fields)) return succeed(json);
  const normalized = normalizeOnboarding(read.fields, refererPath(request));
  if (!normalized.ok) return fail(json, 400, normalized.error);
  const mailbox = leadMailbox();
  if (!mailbox.ok) {
    const missingKey = !(process.env.RESEND_API_KEY?.trim());
    return fail(
      json,
      503,
      missingKey
        ? `Onboarding email is not set up yet. Email ${brand.email} instead.`
        : `The onboarding mailbox settings are not valid. Email ${brand.email} instead.`,
    );
  }
  const mail = buildOnboardingMail(normalized.intake, mailbox.from, mailbox.to);
  const sent = await sendLeadEmail(mail, mailbox.apiKey);
  if (!sent) {
    return fail(
      json,
      500,
      `The form could not be sent. Email ${brand.email} instead.`,
    );
  }
  try {
    const welcome = buildWelcomeMail(normalized.intake);
    const welcomed = await sendLeadEmail(welcome, mailbox.apiKey);
    if (!welcomed) {
      console.error("Onboarding welcome email was not sent.");
    }
  } catch {
    console.error("Onboarding welcome email was not sent.");
  }
  return succeed(json);
};
