import type { APIRoute } from "astro";
import { csrfMatches, sessionFromRequest } from "../../../lib/session";
import { listCampaigns, setMailing } from "../../../lib/store";

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect }) => {
  const session = sessionFromRequest(request);
  if (!session) return redirect("/dashboard/login");
  const form = await request.formData();
  if (!csrfMatches(session, String(form.get("csrf") ?? ""))) return new Response("Forbidden", { status: 403 });
  const campaign = String(form.get("campaign") ?? "");
  const known = (await listCampaigns()).some((item) => item.id === campaign);
  if (!known) return new Response("Not found", { status: 404 });
  await setMailing(campaign, form.get("mailed") === "1");
  return redirect(`/dashboard?campaign=${encodeURIComponent(campaign)}`);
};
