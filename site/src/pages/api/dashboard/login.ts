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
  const blocked = await loginBlocked(key);
  if (blocked || !passwordsMatch(password)) {
    if (!blocked) await noteLoginFailure(key);
    return redirect("/dashboard/login?error=1");
  }
  await noteLoginSuccess(key);
  const session = createSessionToken();
  if (!session) return redirect("/dashboard/login?error=1");
  cookies.set(sessionCookie.name, session.token, sessionCookie.options(secure));
  return redirect("/dashboard");
};
