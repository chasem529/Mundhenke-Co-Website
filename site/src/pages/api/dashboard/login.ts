import type { APIRoute } from "astro";
import {
  clientKey,
  createSessionToken,
  loginBlocked,
  noteLoginFailure,
  noteLoginSuccess,
  passwordsMatch,
  sessionCookie,
} from "../../../lib/session";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const key = clientKey(request);
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const secure = new URL(request.url).protocol === "https:";
  if (loginBlocked(key) || !passwordsMatch(password)) {
    if (!loginBlocked(key)) noteLoginFailure(key);
    return redirect("/dashboard/login?error=1");
  }
  noteLoginSuccess(key);
  const session = createSessionToken();
  if (!session) return redirect("/dashboard/login?error=1");
  cookies.set(sessionCookie.name, session.token, sessionCookie.options(secure));
  return redirect("/dashboard");
};
