import type { APIRoute } from "astro";
import { cardsFromCsv } from "../../../lib/cards";
import { csrfMatches, passwordsMatch, sessionFromRequest } from "../../../lib/session";
import { replaceCampaign } from "../../../lib/store";

export const prerender = false;

async function readUpload(request: Request): Promise<{ name: string; csv: string; csrf: string }> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("text/csv") || type.includes("text/plain")) {
    return {
      name: request.headers.get("x-campaign-name") ?? "",
      csv: await request.text(),
      csrf: "",
    };
  }
  const form = await request.formData();
  const file = form.get("file");
  const csv = file instanceof File ? await file.text() : String(form.get("csv") ?? "");
  return {
    name: String(form.get("campaign") ?? ""),
    csv,
    csrf: String(form.get("csrf") ?? ""),
  };
}

export const POST: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  if (url.searchParams.has("password") || url.searchParams.has("token")) {
    return Response.json({ error: "Send the password in the Authorization header, not the URL." }, { status: 400 });
  }
  const header = request.headers.get("authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const session = sessionFromRequest(request);
  const upload = await readUpload(request);
  const allowed = bearer ? passwordsMatch(bearer) : Boolean(session && csrfMatches(session, upload.csrf));
  if (!allowed) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const parsed = cardsFromCsv(upload.csv, upload.name);
    await replaceCampaign(upload.name.trim(), parsed.campaign, parsed.cards);
    if (session) {
      return Response.redirect(new URL(`/dashboard?campaign=${encodeURIComponent(parsed.campaign)}`, url), 303);
    }
    return Response.json({ ok: true, campaign: parsed.campaign, cards: parsed.cards.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The file could not be imported.";
    if (session) {
      return Response.redirect(new URL(`/dashboard?error=${encodeURIComponent(message)}`, url), 303);
    }
    return Response.json({ error: message }, { status: 400 });
  }
};
