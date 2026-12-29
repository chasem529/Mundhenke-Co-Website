import { BUSINESS_TYPES, TRADES } from "../data/site";

export const CARD_ID_PATTERN = /^MC-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export type ResultStatus = "not_mentioned" | "mentioned_not_first";

export type Card = {
  cardId: string;
  campaign: string;
  company: string;
  trade: string;
  city: string;
  state: string;
  website: string;
  query: string;
  aiEngine: string;
  checkDate: string;
  resultStatus: ResultStatus;
  mentionPosition: number | null;
  findingFrontLine: string;
  findingHeadline: string;
  batch: string;
  /** Optional. The dated answer the AI tool gave, as plain text. */
  answerText?: string;
  /** Optional. How the check was run, e.g. "Temporary chat (no memory)". */
  checkMode?: string;
  /** Optional. Businesses named in the answer, in order. */
  businessesNamed?: string[];
};

export type CardStatus = {
  reportDelivered: boolean;
  meetingBooked: boolean;
  clientWon: boolean;
};

const TRADE_PLURAL: Record<string, string> = {
  roofing: "roofers",
  hvac: "HVAC companies",
  electrical: "electricians",
  remodeling: "remodelers",
  plumbing: "plumbers",
  landscaping: "landscapers",
  painting: "painters",
  "pest control": "pest control companies",
  concrete: "concrete contractors",
  "garage doors": "garage door companies",
  siding: "siding contractors",
  dentist: "dentists",
  veterinarian: "veterinarians",
  "auto body": "auto body shops",
  chiropractor: "chiropractors",
  "tree service": "tree service companies",
  "eye doctor": "eye doctors",
  "pool builder": "pool builders",
  accountant: "accountants",
  "divorce lawyer": "divorce lawyers",
  "med spa": "med spas",
  "physical therapist": "physical therapists",
  "plastic surgeon": "plastic surgeons",
  septic: "septic service companies",
  flooring: "flooring contractors",
  "foundation repair": "foundation repair contractors",
};

const FORM_TRADE: Record<string, string> = {
  roofing: "Roofing",
  electrical: "Electrical",
  plumbing: "Plumbing",
  hvac: "HVAC",
  remodeling: "Remodeling",
  landscaping: "Landscaping",
  painting: "Painting",
  "pest control": "Pest control",
  concrete: "Concrete",
  "garage doors": "Garage doors",
  siding: "Siding",
  dentist: "Dentist",
  "med spa": "Med spa",
  "pool builder": "Pool builder",
  "foundation repair": "Foundation repair",
  "tree service": "Tree service",
  "auto body": "Collision repair",
  accountant: "CPA firm",
  "divorce lawyer": "Law firm",
  veterinarian: "Specialty clinic",
  chiropractor: "Specialty clinic",
  "eye doctor": "Specialty clinic",
  "physical therapist": "Specialty clinic",
  "plastic surgeon": "Specialty clinic",
  septic: "Other home service",
  flooring: "Other home service",
};

/** Every trade a card may carry. Exported for tests. */
export const CARD_TRADES: readonly string[] = Object.keys(TRADE_PLURAL);

export function normalizeCardId(raw: string | null | undefined): string {
  if (!raw) return "";
  const code = raw.trim().toUpperCase();
  return CARD_ID_PATTERN.test(code) ? code : "";
}

export function slugifyCampaign(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function tradePlural(trade: string): string {
  const key = trade.trim().toLowerCase();
  return Object.hasOwn(TRADE_PLURAL, key) ? TRADE_PLURAL[key] : "companies";
}

export function formTrade(trade: string): string {
  const key = trade.trim().toLowerCase();
  return Object.hasOwn(FORM_TRADE, key) ? FORM_TRADE[key] : "";
}

export function findingIntro(card: Card): string {
  const where = card.state ? `${card.city}, ${card.state}` : card.city;
  return `${card.company}, here's what we found when we asked ${card.aiEngine} about ${tradePlural(card.trade)} in ${where}.`;
}

export type CheckForm = {
  /** Value to pre-select in the form's type list ("" leaves it unselected). */
  trade: string;
  /** true: the wider BUSINESS_TYPES list. false: the postcard TRADES list ("Trade"). */
  expanded: boolean;
};

/**
 * Which form /check renders. Plain /check, unknown codes, and cards whose trade
 * maps to a TRADES value (septic and flooring map to "Other home service") keep
 * the postcard "Trade" form. Only a card whose mapped trade is outside TRADES but
 * in BUSINESS_TYPES (for example a dentist) gets the wider list, so it still
 * pre-fills. An unrecognized card trade maps to "" and keeps the postcard form.
 */
export function checkForm(card: Pick<Card, "trade"> | null | undefined): CheckForm {
  const trade = card ? formTrade(card.trade) : "";
  const expanded =
    trade !== "" &&
    !(TRADES as readonly string[]).includes(trade) &&
    (BUSINESS_TYPES as readonly string[]).includes(trade);
  return { trade, expanded };
}

/**
 * Reference line shown on a personalized check page. Only a card the server found
 * gets one, so an unknown or stored first-touch code is never displayed.
 */
export function postcardReference(card: Pick<Card, "cardId"> | null | undefined): string | null {
  const id = card?.cardId?.trim();
  return id ? `Postcard Reference: ${id}` : null;
}

export function positionLine(card: Card): string | null {
  if (card.resultStatus !== "mentioned_not_first") return null;
  if (card.mentionPosition == null || !Number.isInteger(card.mentionPosition) || card.mentionPosition < 1) return null;
  return `It was listed #${card.mentionPosition}.`;
}

function clean(value: string, max: number): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Like clean(), but keeps line breaks. Normalizes \r\n and \r to \n, drops
 * other control characters, trims trailing spaces on each line, collapses
 * three or more newlines to two, and cuts to max characters.
 */
export function cleanMultiline(value: string, max: number): string {
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/\s+$/g, "");
}

function sameBusiness(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Up to 10 names from a pipe-separated cell, each up to 160 characters. */
function cleanNames(value: string): string[] {
  return value
    .split("|")
    .map((name) => clean(name, 160))
    .filter(Boolean)
    .slice(0, 10);
}

const PREVIEW_PARAGRAPHS = 6;
const PREVIEW_CHARS = 900;
const SHORT_ANSWER_PARAGRAPHS = 8;
const SHORT_ANSWER_CHARS = 1100;

/**
 * Splits an answer into paragraphs on blank lines. Lines inside a paragraph
 * stay joined by \n. An answer of up to 8 paragraphs and 1,100 characters
 * shows in full. A longer one shows paragraphs until the next would pass 900
 * characters or 6 paragraphs (always at least one) and folds the rest.
 */
export function splitAnswerBlocks(answerText: string): { preview: string[]; rest: string[] } {
  const paragraphs = cleanMultiline(answerText ?? "", Number.MAX_SAFE_INTEGER)
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n"),
    )
    .filter(Boolean);
  const total = paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0);
  if (paragraphs.length <= SHORT_ANSWER_PARAGRAPHS && total <= SHORT_ANSWER_CHARS) {
    return { preview: paragraphs, rest: [] };
  }
  let count = 0;
  let used = 0;
  while (count < paragraphs.length && count < PREVIEW_PARAGRAPHS) {
    const next = paragraphs[count].length;
    if (count > 0 && used + next > PREVIEW_CHARS) break;
    used += next;
    count += 1;
  }
  const rest = paragraphs.slice(count);
  if (!rest.length) return { preview: paragraphs, rest: [] };
  return { preview: paragraphs.slice(0, count), rest };
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const char = src[i];
    if (quoted) {
      if (char === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value.trim()));
}

const COLUMNS = [
  "card_id",
  "campaign",
  "company",
  "trade",
  "city",
  "state",
  "website",
  "query",
  "ai_engine",
  "check_date",
  "result_status",
  "mention_position",
  "finding_front_line",
  "finding_headline",
  "batch",
] as const;

/** Limits for an import. answer_text, check_mode, and businesses_named are optional columns; older CSVs without them still import. */
const MAX_CSV_BYTES = 4_000_000;
const MAX_ANSWER_CHARS = 6000;

export function cardsFromCsv(csv: string, campaignName: string): { campaign: string; cards: Card[] } {
  const campaign = slugifyCampaign(campaignName);
  if (!campaign) throw new Error("Enter a campaign name made of letters, numbers, and hyphens.");
  if (Buffer.byteLength(csv, "utf8") > MAX_CSV_BYTES) throw new Error("That file is too large.");
  const rows = parseCsv(csv);
  if (rows.length < 2) throw new Error("The file needs a header and at least one card.");
  const header = rows[0].map((item) => item.trim());
  const index = new Map(header.map((name, position) => [name, position]));
  for (const column of COLUMNS) {
    if (!index.has(column)) throw new Error(`Missing column ${column}.`);
  }
  const cards: Card[] = [];
  const seen = new Set<string>();
  for (const [line, raw] of rows.slice(1).entries()) {
    const rawCell = (name: string) => (index.has(name) ? raw[index.get(name) as number] ?? "" : "");
    const cell = (name: string) => clean(rawCell(name), 500);
    const cardId = normalizeCardId(cell("card_id"));
    if (!cardId) throw new Error(`Row ${line + 2} has a card id that is not MC-XXXX-XXXX.`);
    if (seen.has(cardId)) throw new Error(`Card ${cardId} is repeated.`);
    seen.add(cardId);
    const rowCampaign = slugifyCampaign(cell("campaign"));
    if (rowCampaign && rowCampaign !== campaign) {
      throw new Error(`Row ${line + 2} belongs to ${rowCampaign}, not ${campaign}.`);
    }
    const status = cell("result_status");
    if (status !== "not_mentioned" && status !== "mentioned_not_first") {
      throw new Error(`Row ${line + 2} has a result status we do not use.`);
    }
    const positionRaw = cell("mention_position");
    const mentionPosition = positionRaw ? Number(positionRaw) : null;
    if (mentionPosition != null && (!Number.isInteger(mentionPosition) || mentionPosition < 1 || mentionPosition > 50)) {
      throw new Error(`Row ${line + 2} has a mention position that is not a whole number.`);
    }
    const company = cell("company");
    const city = cell("city");
    const trade = cell("trade").toLowerCase();
    if (!company || !city || !trade) throw new Error(`Row ${line + 2} is missing a company, trade, or city.`);
    const answerText = cleanMultiline(rawCell("answer_text"), Number.MAX_SAFE_INTEGER);
    if (answerText.length > MAX_ANSWER_CHARS) {
      throw new Error(`Row ${line + 2} answer_text exceeds ${MAX_ANSWER_CHARS} characters.`);
    }
    const checkMode = clean(rawCell("check_mode"), 120);
    const businessesNamed = cleanNames(rawCell("businesses_named"));
    const query = cell("query");
    const checkDate = cell("check_date");
    const aiEngine = cell("ai_engine");
    if (answerText && (!checkDate || !query || !aiEngine)) {
      throw new Error(`Row ${line + 2} has answer_text but is missing check_date, query, or ai_engine.`);
    }
    if (status === "mentioned_not_first" && mentionPosition === 1) {
      throw new Error(`Row ${line + 2} is mentioned_not_first but mention_position is 1.`);
    }
    if (status === "not_mentioned" && mentionPosition !== null) {
      throw new Error(`Row ${line + 2} is not_mentioned but has mention_position ${mentionPosition}.`);
    }
    const ownIndex = businessesNamed.findIndex((name) => sameBusiness(name, company));
    if (status === "not_mentioned" && ownIndex >= 0) {
      throw new Error(`Row ${line + 2} is not_mentioned but businesses_named includes ${company}.`);
    }
    if (status === "mentioned_not_first") {
      if (ownIndex === 0) {
        throw new Error(`Row ${line + 2} is mentioned_not_first but businesses_named lists ${company} first.`);
      }
      if (ownIndex > 0 && mentionPosition !== null && ownIndex + 1 !== mentionPosition) {
        throw new Error(`Row ${line + 2} has mention_position ${mentionPosition}, but businesses_named lists ${company} at ${ownIndex + 1}.`);
      }
      if (
        mentionPosition !== null &&
        businessesNamed.length >= mentionPosition &&
        !sameBusiness(businessesNamed[mentionPosition - 1], company)
      ) {
        throw new Error(
          `Row ${line + 2} has mention_position ${mentionPosition}, but businesses_named lists ${businessesNamed[mentionPosition - 1]} there.`,
        );
      }
    }
    cards.push({
      cardId,
      campaign,
      company,
      trade,
      city,
      state: cell("state").toUpperCase().slice(0, 2),
      website: cell("website"),
      query,
      aiEngine: aiEngine || "ChatGPT",
      checkDate,
      resultStatus: status,
      mentionPosition,
      findingFrontLine: cell("finding_front_line"),
      findingHeadline: cell("finding_headline"),
      batch: cell("batch"),
      ...(answerText ? { answerText } : {}),
      ...(checkMode ? { checkMode } : {}),
      ...(businessesNamed.length ? { businessesNamed } : {}),
    });
  }
  if (cards.length > 500) throw new Error("A campaign can hold 500 cards.");
  return { campaign, cards };
}
