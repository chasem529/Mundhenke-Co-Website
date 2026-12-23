/**
 * Lead notes posted to /api/lead. The route validates them and emails them
 * through Resend. Nothing here stores the note.
 */

import { brand } from "../data/brand";
import { normalizeCardId } from "./cards";
import { BUSINESS_TYPES, PROJECT_NEEDS } from "../data/site";
import { sanitizePostcardCode } from "../scripts/attribution";

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";
export const MAX_BODY_BYTES = 48 * 1024;

const DEFAULT_FROM = "MundhenkeCo <leads@mundhenke.co>";
const DEFAULT_TO = "chase@mundhenke.co";
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const NO_SITE_RE =
  /^(none|n\/a|na|no website|no site|i don't have one|i dont have one)$/i;

const FIELD_NAMES = [
  "kind",
  "projectType",
  "business",
  "website",
  "city",
  "businessType",
  "name",
  "email",
  "phone",
  "details",
  "howHeard",
  "postcard_code",
  "card_id",
  "landing_path",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "page",
  "_honey",
] as const;

export type LeadFields = Partial<Record<(typeof FIELD_NAMES)[number], string>>;
export type LeadKind = "visibility" | "project";

export type NormalizedLead = {
  kind: LeadKind;
  business: string;
  website: string;
  city: string;
  businessType: string;
  name: string;
  email: string;
  phone: string;
  details: string;
  howHeard: string;
  postcardCode: string;
  cardId: string;
  landingPath: string;
  page: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
};

export type LeadMail = {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  html: string;
};

type Row = { label: string; value: string };

export function pickFields(raw: Record<string, unknown>): LeadFields {
  const fields: LeadFields = {};
  for (const key of FIELD_NAMES) {
    const value = raw[key];
    if (typeof value !== "string") continue;
    fields[key] = value;
  }
  return fields;
}

export function honeypotFilled(fields: LeadFields): boolean {
  return Boolean(fields._honey?.trim());
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function cleanLine(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[ \t\f\v]+/g, " ")
    .trim();
}

function cleanNote(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export function validWebsite(value: string): boolean {
  const v = value.trim();
  if (NO_SITE_RE.test(v)) return true;
  if (/\s/.test(v) || v.length > 200) return false;
  try {
    const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    const url = new URL(withProtocol);
    return url.hostname.includes(".");
  } catch {
    return false;
  }
}

function resolveKind(fields: LeadFields): LeadKind | null {
  const kind = fields.kind?.trim();
  if (kind === "visibility" || kind === "project") return kind;
  const projectType = fields.projectType?.trim();
  if (projectType === "ai-visibility-check") return "visibility";
  if (projectType === "website-inquiry") return "project";
  return null;
}

function cleanPath(value: string | undefined): string {
  const text = (value ?? "").trim().slice(0, 200);
  if (
    !text.startsWith("/") ||
    text.startsWith("//") ||
    text.includes("\\") ||
    /[\u0000-\u001F]/.test(text)
  ) {
    return "";
  }
  return text;
}

function cleanLanding(value: string | undefined): string {
  const text = cleanLine(value ?? "").slice(0, 200);
  if (!text.startsWith("/") || text.startsWith("//")) return "";
  return text;
}

function cleanUtm(value: string | undefined): string {
  return cleanLine(value ?? "").slice(0, 100);
}

export function normalizeLead(
  fields: LeadFields,
  pageHint: string,
): { ok: true; lead: NormalizedLead } | { ok: false; error: string } {
  const kind = resolveKind(fields);
  if (!kind) return { ok: false, error: "The form could not be recognized." };

  const business = cleanLine(fields.business ?? "");
  if (business.length < 2)
    return { ok: false, error: "Enter the business name." };
  if (business.length > 120)
    return { ok: false, error: "The business name is too long." };

  const website = (fields.website ?? "").trim();
  const city = cleanLine(fields.city ?? "");
  if (kind === "visibility") {
    if (!website)
      return { ok: false, error: 'Enter a website, or type "no website".' };
    if (!validWebsite(website)) {
      return {
        ok: false,
        error: 'Enter a full website, like yourcompany.com, or "no website".',
      };
    }
    if (city.length < 2) return { ok: false, error: "Enter the city." };
    if (city.length > 80) return { ok: false, error: "The city is too long." };
  }

  const businessType = (fields.businessType ?? "").trim();
  if (kind === "visibility") {
    // BUSINESS_TYPES includes every TRADES value, so /check still works.
    if (!(BUSINESS_TYPES as readonly string[]).includes(businessType)) {
      return { ok: false, error: "Choose a trade." };
    }
  } else if (!PROJECT_NEEDS.some((item) => item.label === businessType)) {
    return { ok: false, error: "Choose what you need." };
  }

  const name = cleanLine(fields.name ?? "");
  if (kind === "project") {
    if (name.length < 2) return { ok: false, error: "Enter your name." };
    if (name.length > 120)
      return { ok: false, error: "Your name is too long." };
  } else if (name && name.length < 2) {
    return { ok: false, error: "Enter your name, or leave it blank." };
  } else if (name.length > 120) {
    return { ok: false, error: "Your name is too long." };
  }

  const email = (fields.email ?? "").trim();
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const phone = (fields.phone ?? "").trim();
  const phoneDigits = digits(phone);
  if (kind === "project") {
    if (
      phone.length > 30 ||
      phoneDigits.length < 10 ||
      phoneDigits.length > 15
    ) {
      return {
        ok: false,
        error: "Enter a phone number with at least 10 digits.",
      };
    }
  } else if (
    phone &&
    (phone.length > 30 || phoneDigits.length < 10 || phoneDigits.length > 15)
  ) {
    return {
      ok: false,
      error: "Enter a phone number with at least 10 digits, or leave it blank.",
    };
  }

  const details = cleanNote(fields.details ?? "");
  if (kind === "project") {
    if (details.length < 10) {
      return {
        ok: false,
        error:
          "Add a sentence or two about the project (at least 10 characters).",
      };
    }
    if (details.length > 4000)
      return { ok: false, error: "That note is too long." };
  } else if (details.length > 4000) {
    return { ok: false, error: "That note is too long." };
  }

  const howHeard = cleanLine(fields.howHeard ?? "");
  if (howHeard.length > 80)
    return { ok: false, error: "That answer is too long." };

  return {
    ok: true,
    lead: {
      kind,
      business,
      website: kind === "visibility" ? website : "",
      city: kind === "visibility" ? city : "",
      businessType,
      name,
      email,
      phone,
      details: kind === "project" ? details : "",
      howHeard,
      postcardCode: sanitizePostcardCode(fields.postcard_code),
      cardId: normalizeCardId(fields.card_id),
      landingPath: cleanLanding(fields.landing_path),
      page: cleanPath(fields.page) || cleanPath(pageHint),
      utmSource: cleanUtm(fields.utm_source),
      utmMedium: cleanUtm(fields.utm_medium),
      utmCampaign: cleanUtm(fields.utm_campaign),
      utmTerm: cleanUtm(fields.utm_term),
      utmContent: cleanUtm(fields.utm_content),
    },
  };
}

function validTo(value: string): boolean {
  return value.length <= 200 && EMAIL_RE.test(value) && !/[\r\n]/.test(value);
}

function validFrom(value: string): boolean {
  if (!value || value.length > 200 || /[\r\n]/.test(value)) return false;
  const wrapped = value.match(/^([^<>"]+?)\s*<\s*([^<>\s]+)\s*>$/);
  if (wrapped) {
    const name = wrapped[1].trim();
    return name.length > 0 && name.length <= 80 && EMAIL_RE.test(wrapped[2]);
  }
  return EMAIL_RE.test(value);
}

export function leadMailbox():
  | { ok: true; apiKey: string; from: string; to: string }
  | { ok: false; error: string } {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  if (!apiKey) {
    return {
      ok: false,
      error: `Lead email is not set up yet. Email ${brand.email} instead.`,
    };
  }
  const from = process.env.LEAD_FROM_EMAIL?.trim() || DEFAULT_FROM;
  const to = process.env.LEAD_TO_EMAIL?.trim() || DEFAULT_TO;
  if (!validFrom(from) || !validTo(to)) {
    return {
      ok: false,
      error: `The lead mailbox settings are not valid. Email ${brand.email} instead.`,
    };
  }
  return { ok: true, apiKey, from, to };
}

function oneLine(value: string, max: number): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function mailRows(lead: NormalizedLead): Row[] {
  const rows: Row[] = [
    {
      label: "Form",
      value:
        lead.kind === "visibility"
          ? "AI visibility check"
          : "Website or dashboard inquiry",
    },
    { label: "Business", value: lead.business },
  ];
  if (lead.kind === "visibility") {
    rows.push({ label: "Website", value: lead.website });
    rows.push({ label: "City", value: lead.city });
    rows.push({ label: "Trade", value: lead.businessType });
  } else {
    rows.push({ label: "Looking for", value: lead.businessType });
  }
  if (lead.name) rows.push({ label: "Name", value: lead.name });
  rows.push({ label: "Email", value: lead.email });
  if (lead.phone) rows.push({ label: "Phone", value: lead.phone });
  if (lead.details) rows.push({ label: "Note", value: lead.details });
  if (lead.page) rows.push({ label: "Page", value: lead.page });
  if (lead.postcardCode)
    rows.push({ label: "Postcard code", value: lead.postcardCode });
  if (lead.cardId) rows.push({ label: "Card", value: lead.cardId });
  if (lead.landingPath)
    rows.push({ label: "Landing page", value: lead.landingPath });
  if (lead.utmSource) rows.push({ label: "UTM source", value: lead.utmSource });
  if (lead.utmMedium) rows.push({ label: "UTM medium", value: lead.utmMedium });
  if (lead.utmCampaign)
    rows.push({ label: "UTM campaign", value: lead.utmCampaign });
  if (lead.utmTerm) rows.push({ label: "UTM term", value: lead.utmTerm });
  if (lead.utmContent)
    rows.push({ label: "UTM content", value: lead.utmContent });
  if (lead.howHeard)
    rows.push({ label: "How they heard", value: lead.howHeard });
  return rows;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function htmlFor(rows: Row[]): string {
  const body = rows
    .map((row) => {
      const value = escapeHtml(row.value).replace(/\n/g, "<br>");
      return `<tr><th align="left" style="padding:6px 16px 6px 0;vertical-align:top;">${escapeHtml(row.label)}</th><td style="padding:6px 0;vertical-align:top;">${value}</td></tr>`;
    })
    .join("");
  return `<!DOCTYPE html><html><body style="font-family:Georgia,serif;color:#1c1917;line-height:1.45;"><table>${body}</table></body></html>`;
}

export function buildLeadMail(
  lead: NormalizedLead,
  from: string,
  to: string,
): LeadMail {
  const business = oneLine(lead.business, 80);
  const subject =
    lead.kind === "visibility"
      ? oneLine(
          `New /check request (code: ${lead.postcardCode || "none"}): ${business}`,
          150,
        )
      : oneLine(`New ${brand.publicName} inquiry: ${business}`, 150);
  const rows = mailRows(lead);
  return {
    from,
    to,
    replyTo: lead.email,
    subject,
    text: rows.map((row) => `${row.label}: ${row.value}`).join("\n"),
    html: htmlFor(rows),
  };
}

export async function sendLeadEmail(
  mail: LeadMail,
  apiKey: string,
): Promise<boolean> {
  try {
    const response = await fetch(RESEND_EMAILS_URL, {
      method: "POST",
      redirect: "manual",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        from: mail.from,
        to: [mail.to],
        reply_to: mail.replyTo,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
