import type { APIRoute } from "astro";
import { AI_TOOLS_OR, FREE_CHECK_TOOLS_AND } from "../data/assistants";
import { brand, founderSummary, PUBLIC_PHONE_DISPLAY } from "../data/brand";

const body = `# ${brand.publicName}

> ${brand.publicName} is a small studio in the Springfield, Illinois area. The company helps local businesses get named when people ask ${AI_TOOLS_OR} who to hire or where to go. That includes home-service contractors such as roofers and pool builders, and healthcare practices such as dentists and med spas. It also builds websites and dashboards. It does not guarantee a mention.

Founded by ${brand.ownerName} in Springfield, Illinois. ${founderSummary()}

Based in the Springfield, Illinois area.

This file is a plain description of the business. It is not a ranking trick, and publishing it does not make an AI name the business.

Last updated: ${brand.factsUpdated}

## Pages

- [Home](${brand.url}/): AI search visibility is the main service. Custom websites and dashboards are secondary.
- [AI search for home-service contractors](${brand.url}/home-services): Free 5-question check, $495 audit, and monthly plans for roofing, electrical, plumbing, and HVAC in Springfield and central Illinois.
- [AI search for roofing companies](${brand.url}/home-services/roofing): What homeowners ask AI about roofers, what those answers read, and a dated Springfield roofer check (counts only).
- [AI search for pool builders](${brand.url}/home-services/pool-builders): How pool builders get named when people research a pool build, often months before they call.
- [AI search for healthcare practices](${brand.url}/healthcare): Who the healthcare work is for and how it differs. We never need patient information.
- [AI search for dentists](${brand.url}/healthcare/dentists): Dental practices and the questions patients ask, such as who is taking new patients or takes their insurance.
- [AI search for med spas](${brand.url}/healthcare/med-spas): Med spas and the questions clients ask about treatments, providers, and where to go.
- [Questions](${brand.url}/faq): Direct answers on AEO, price, guarantees, llms.txt, and how progress is measured.
- [2 Threads case study](${brand.url}/results): Dated ChatGPT, Gemini, and Perplexity checks for 2 Threads By Edmonds, a Springfield shop. ChatGPT named the shop in 2 of 12 retail and sorority questions on December 8, 2026, and in 6 of 12 on January 1, 2027. AI answers vary. This is a sample, and a mention is not guaranteed.
- [Facts](${brand.url}/facts): Plain facts about the company, the service area, and the prices.
- [Privacy](${brand.url}/privacy): What the forms collect and what a card scan logs.
- [Websites and dashboards](${brand.url}/websites): Custom sites and back-office tools, quoted per project.

## Contact

- Email: ${brand.email}
- Phone: ${PUBLIC_PHONE_DISPLAY}
- Free AI visibility check: ${brand.url}/home-services#check

## Pricing

- Free AI visibility check: $0. Five questions on ${FREE_CHECK_TOOLS_AND}. A dated snapshot, not a ranking.
- Audit: $495, credited toward setup if a plan starts within 14 days.
- Starter: $750 setup, then $500 a month.
- Growth: $1,500 setup, then $1,000 a month. This is the plan we suggest.
- Authority: $2,500 setup, then $1,800 a month.
- Each paid plan: 3 months, then month to month with 30 days' notice. The client keeps the pages, profiles, and content.

## The shift in search

These are published survey findings, not MundhenkeCo results.

- 45% of US consumers used AI tools for local business recommendations in the past year. BrightLocal, 2026: https://www.brightlocal.com/research/lcrs-ai-trust/
- 7.5× growth in one year: up from just 6% the year before. BrightLocal, 2026: https://www.brightlocal.com/research/lcrs-ai-trust/
- Google users click regular results about half as often when an AI summary appears (8% vs. 15% of visits). Pew Research Center, 2025: https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/
- 28% of surveyed consumers tried a new local business because of an AI recommendation in the past six months. Yext, 2026: https://www.yext.com/resources/consumer-search-behaviors-full-report

## What we will not claim

- No guaranteed mention in ${AI_TOOLS_OR}.
- The 2 Threads By Edmonds page is a dated sample from specific runs. AI answers vary. It is not a promise that a later run will name the shop, or any other business.
- No testimonials.
- No bought reviews and no paid placement on best-of lists.
`;

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
