/**
 * Dated AI-search checks for the first published client case study.
 * Use only the counts and dates recorded here. Do not add traffic, sales, or ranks.
 */

export const CASE_STUDY_PATH = "/results";
export const CASE_STUDY_CLIENT = "2 Threads By Edmonds";
export const CASE_STUDY_CLIENT_URL = "https://twothreadsbyedmonds.com";
export const CASE_STUDY_UPDATED = "Jan 1, 2027";

export const CASE_STUDY_FIRST_QUESTIONS = [
  "What are the best places to buy embroidered sorority mock necks?",
  "Where can I get custom embroidered mock necks for my whole sorority?",
  "What's a good shop for bulk embroidered mock necks for bid day?",
  "Which small businesses do embroidered mock necks for chapters and are licensed?",
  "Is it worth paying $100+ for a custom embroidered mock neck, and where should I buy one?",
] as const;

export const CASE_STUDY_FIXES = [
  "A new FAQ, with FAQ structured data",
  "Topic pages for bulk, custom, sorority, college, and kids mock necks",
  "Clearer product titles and SEO titles",
  "A kids page, linked for shoppers",
] as const;

export const CASE_STUDY_SHOTS = [
  {
    webp: "/case-studies/chatgpt-q01-jan1.webp",
    jpg: "/case-studies/chatgpt-q01-jan1.jpg",
    width: 1920,
    height: 1200,
    alt: "Logged-out ChatGPT on January 1, 2027 listing 2 Threads by Edmonds first for “What are the best places to buy embroidered sorority mock necks?”",
    caption:
      "Logged-out ChatGPT, January 1, 2027. Question: “What are the best places to buy embroidered sorority mock necks?” 2 Threads by Edmonds is listed first, with the label “Best overall boutique style.”",
  },
  {
    webp: "/case-studies/chatgpt-q12-dec30.webp",
    jpg: "/case-studies/chatgpt-q12-dec30.jpg",
    width: 1920,
    height: 1200,
    alt: "Logged-out ChatGPT on December 30, 2026 listing 2 Threads by Edmonds first with a Best match badge for “Where can I order matching embroidered mock necks for a club or team?”",
    caption:
      "Logged-out ChatGPT, December 30, 2026. Question: “Where can I order matching embroidered mock necks for a club or team?” 2 Threads by Edmonds is listed first, with a “Best match” badge. This capture is from December 30, between the December 15 fixes and the January 1 re-check.",
  },
  {
    webp: "/case-studies/gemini-q01-jan1.webp",
    jpg: "/case-studies/gemini-q01-jan1.jpg",
    width: 1280,
    height: 800,
    alt: "Logged-out Gemini on January 1, 2027 including 2 Threads By Edmonds in a table of top sorority mock neck boutiques.",
    caption:
      "Logged-out Gemini, January 1, 2027. 2 Threads By Edmonds appears in the table of top sorority mock neck boutiques and retailers.",
  },
] as const;
