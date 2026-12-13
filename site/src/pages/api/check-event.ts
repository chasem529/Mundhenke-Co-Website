import type { APIRoute } from "astro";
import { normalizeCardId } from "../../lib/cards";
import { clientKey } from "../../lib/session";
import { findCard, recordScan } from "../../lib/store";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let cardId = "";
  try {
    const body = (await request.json()) as { cardId?: string };
    cardId = normalizeCardId(body.cardId);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!cardId) return new Response(null, { status: 400 });
  const card = await findCard(cardId);
  if (!card) return new Response(null, { status: 404 });
  await recordScan(card, "request", clientKey(request));
  return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
};
