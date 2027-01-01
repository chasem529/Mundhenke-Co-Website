import { execSync } from "node:child_process";
import type { APIRoute } from "astro";
import { SITE_URL } from "../data/site";

/** Public pages only. /check, /thanks, /onboarding, /dashboard, and /api are noindex. */
const PATHS = [
  "/",
  "/home-services",
  "/home-services/roofing",
  "/home-services/pool-builders",
  "/healthcare",
  "/healthcare/dentists",
  "/healthcare/med-spas",
  "/websites",
  "/faq",
  "/results",
  "/facts",
  "/privacy",
] as const;

export const prerender = true;

function lastmod(): string {
  try {
    const iso = execSync("git log -1 --format=%cI", { encoding: "utf8" }).trim();
    const day = iso.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  } catch {
    // A build without git history still needs a date.
  }
  return new Date().toISOString().slice(0, 10);
}

export const GET: APIRoute = () => {
  const day = lastmod();
  const urls = PATHS.map((path) => {
    const loc = path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
    return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${day}</lastmod>\n  </url>`;
  }).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
