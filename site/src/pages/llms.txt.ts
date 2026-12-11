import type { APIRoute } from "astro";
import { brand } from "../data/brand";

const body = `# ${brand.publicName}

> ${brand.publicName} is run by ${brand.ownerName} in the Springfield, Illinois area. The company helps home-service contractors get named when people ask ChatGPT, Gemini, Perplexity, Google AI Overviews, or Grok who to hire. It also builds websites and dashboards. It does not guarantee a mention.

Also known as ${brand.shortName}. Based in the Springfield, Illinois area.

This file is a plain description of the business. It is not a ranking trick, and publishing it does not make an AI name the business.

Last updated: ${brand.factsUpdated}

## Pages

- [Home](${brand.url}/): AI search visibility is the main service. Custom websites and dashboards are secondary.
- [AI search for home-service contractors](${brand.url}/home-services): Free 5-question check, $495 audit, and monthly plans for roofing, electrical, plumbing, and HVAC in Springfield and central Illinois.
- [Questions](${brand.url}/faq): Direct answers on AEO, price, guarantees, llms.txt, and how progress is measured.
- [Facts](${brand.url}/facts): Plain facts about the company, the service area, and the prices.
- [Websites and dashboards](${brand.url}/websites): Custom sites and back-office tools, quoted per project.

## Contact

- Email: ${brand.email}
- Free AI visibility check: ${brand.url}/home-services#check
- Owner: ${brand.ownerName}, Springfield, Illinois

## Pricing

- Free AI visibility check: $0. Five questions on ChatGPT, Gemini, and Perplexity. A dated snapshot, not a ranking.
- Audit: $495, credited toward setup if a plan starts within 14 days.
- Starter: $750 setup, then $500 a month.
- Growth: $1,500 setup, then $1,000 a month. This is the plan we suggest.
- Authority: $2,500 setup, then $1,800 a month.
- Each paid plan: 3 months, then month to month with 30 days' notice. The client keeps the pages, profiles, and content.

## What we will not claim

- No guaranteed mention in ChatGPT, Gemini, Perplexity, Google AI Overviews, or Grok.
- No client results, testimonials, or client names are published yet.
- No bought reviews and no paid placement on best-of lists.
`;

export const GET: APIRoute = () =>
  new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
