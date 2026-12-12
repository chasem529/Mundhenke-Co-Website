import type { APIRoute } from "astro";
import type { CardStatus } from "../../../lib/cards";
import { csrfMatches, sessionCookie, sessionFromRequest } from "../../../lib/session";
import { findCard, toggleStatus } from "../../../lib/store";

export const prerender = false;

const FIELDS = new Set<keyof CardStatus>(["reportDelivered", "meetingBooked", "clientWon"]);

export const POST: APIRoute = async ({ request, redirect }) => {
  const session = sessionFromRequest(request);
  if (!session) return redirect("/dashboard/login");
  const form = await request.formData();
  const csrf = String(form.get("csrf") ?? "");
  if (!csrfMatches(session, csrf)) return new Response("Forbidden", { status: 403 });
  const cardId = String(form.get("cardId") ?? "");
  const field = String(form.get("field") ?? "") as keyof CardStatus;
  const campaign = String(form.get("campaign") ?? "");
  if (!FIELDS.has(field)) return new Response("Bad field", { status: 400 });
  const card = await findCard(cardId);
  if (!card || card.campaign !== campaign) return new Response("Not found", { status: 404 });
  await toggleStatus(campaign, cardId, field);
  return redirect(`/dashboard?campaign=${encodeURIComponent(campaign)}`);
};
