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
};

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
  return TRADE_PLURAL[trade.trim().toLowerCase()] ?? "companies";
}

export function formTrade(trade: string): string {
  return FORM_TRADE[trade.trim().toLowerCase()] ?? "";
}

export function findingIntro(card: Card): string {
  const where = card.state ? `${card.city}, ${card.state}` : card.city;
  return `${card.company}, here's what we found when we asked ${card.aiEngine} about ${tradePlural(card.trade)} in ${where}.`;
}

export function positionLine(card: Card): string | null {
  if (card.resultStatus !== "mentioned_not_first") return null;
  if (card.mentionPosition == null || !Number.isInteger(card.mentionPosition) || card.mentionPosition < 1) return null;
  return `It was listed #${card.mentionPosition}.`;
}

function clean(value: string, max: number): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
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

export function cardsFromCsv(csv: string, campaignName: string): { campaign: string; cards: Card[] } {
  const campaign = slugifyCampaign(campaignName);
  if (!campaign) throw new Error("Enter a campaign name made of letters, numbers, and hyphens.");
  if (csv.length > 1_000_000) throw new Error("That file is too large.");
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
    const cell = (name: string) => clean(raw[index.get(name) ?? -1] ?? "", 500);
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
    cards.push({
      cardId,
      campaign,
      company,
      trade,
      city,
      state: cell("state").toUpperCase().slice(0, 2),
      website: cell("website"),
      query: cell("query"),
      aiEngine: cell("ai_engine") || "ChatGPT",
      checkDate: cell("check_date"),
      resultStatus: status,
      mentionPosition,
      findingFrontLine: cell("finding_front_line"),
      findingHeadline: cell("finding_headline"),
      batch: cell("batch"),
    });
  }
  if (cards.length > 500) throw new Error("A campaign can hold 500 cards.");
  return { campaign, cards };
}
