/**
 * Assistants named in public copy. One list for pages, the FAQ, schema,
 * /facts, llms.txt, and the example report.
 *
 * /facts and llms.txt said Grok. The FAQ, schema, and example report said
 * Copilot. The facts page is the source that won.
 */
export const AI_TOOLS = [
  "ChatGPT",
  "Gemini",
  "Perplexity",
  "Google AI Overviews",
  "Grok",
] as const;

export const FREE_CHECK_TOOLS = ["ChatGPT", "Gemini", "Perplexity"] as const;

export function humanList(items: readonly string[], conjunction: "and" | "or" = "and"): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, ${conjunction} ${items[items.length - 1]}`;
}

export const AI_TOOLS_AND = humanList(AI_TOOLS, "and");
export const AI_TOOLS_OR = humanList(AI_TOOLS, "or");
export const FREE_CHECK_TOOLS_AND = humanList(FREE_CHECK_TOOLS, "and");
