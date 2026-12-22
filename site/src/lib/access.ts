/**
 * Step 2 technical access notes posted to /api/access. The client reports,
 * per tool, whether they invited chase@mundhenke.co. The route validates the
 * note and emails one summary through Resend. Nothing here stores the note.
 * Passwords are never collected: there is no password field, unknown keys
 * (including any "password") are dropped before validation, and free text
 * in a tool note that looks like it discloses a credential is refused with a
 * 400. The business and contact names are not checked: they are short
 * identity fields where real names ("Pin & Needle", "PW 360 Marketing") trip
 * the heuristics, a client has no way to send the form without them, and the
 * notes are where someone would actually paste a login.
 */

import { brand } from "../data/brand";
import { credentialError, looksLikeCredential } from "./credentials";
import { escapeHtml, sendLeadEmail, type LeadMail } from "./lead";

export const MAX_BODY_BYTES = 32 * 1024;

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export const ACCESS_STATUSES = ["invited", "none", "help"] as const;
export type AccessStatus = (typeof ACCESS_STATUSES)[number];

export const STATUS_LABELS: Record<AccessStatus, string> = {
  invited: "Already invited",
  none: "Don't have this yet",
  help: "Need help setting it up",
};

export const CMS_PLATFORMS = [
  "WordPress",
  "Wix",
  "Squarespace",
  "Webflow",
  "Shopify",
  "Custom",
  "Not sure",
] as const;

export const DNS_REGISTRARS = [
  "GoDaddy",
  "Cloudflare",
  "Namecheap",
  "Squarespace Domains",
  "Not sure",
] as const;

export type AccessTool = {
  key: string;
  name: string;
  /** Form field holding a platform or registrar choice, if this tool asks. */
  choice?: { label: string; options: readonly string[] };
};

/** Order here is the order on the page and in the email. */
export const ACCESS_TOOLS = [
  { key: "gsc", name: "Google Search Console" },
  { key: "ga4", name: "Google Analytics 4" },
  { key: "gbp", name: "Google Business Profile" },
  { key: "bing", name: "Bing Webmaster Tools" },
  { key: "apple", name: "Apple Business Connect" },
  {
    key: "cms",
    name: "Website CMS",
    choice: { label: "Platform", options: CMS_PLATFORMS },
  },
  {
    key: "dns",
    name: "Domain & DNS provider",
    choice: { label: "Registrar", options: DNS_REGISTRARS },
  },
  { key: "gtm", name: "Google Tag Manager" },
] as const satisfies readonly AccessTool[];

export type AccessToolKey = (typeof ACCESS_TOOLS)[number]["key"];

export const NOTE_MAX = 500;

export function statusField(key: string): string {
  return `${key}Status`;
}

export function noteField(key: string): string {
  return `${key}Note`;
}

export function choiceField(key: string): string {
  return `${key}Choice`;
}

const FIELD_NAMES: readonly string[] = [
  "business",
  "name",
  "email",
  "page",
  "_honey",
  ...ACCESS_TOOLS.flatMap((tool) => {
    const names = [statusField(tool.key), noteField(tool.key)];
    if ("choice" in tool) names.push(choiceField(tool.key));
    return names;
  }),
];

export type AccessFields = Partial<Record<string, string>>;

export type ToolAnswer = {
  key: AccessToolKey;
  name: string;
  status: AccessStatus;
  choiceLabel: string;
  choice: string;
  note: string;
};

export type NormalizedAccess = {
  business: string;
  name: string;
  email: string;
  tools: ToolAnswer[];
  page: string;
};

export type AccessMail = LeadMail;

export function pickFields(raw: Record<string, unknown>): AccessFields {
  const fields: AccessFields = {};
  for (const key of FIELD_NAMES) {
    const value = raw[key];
    if (typeof value !== "string") continue;
    fields[key] = value;
  }
  return fields;
}

export function honeypotFilled(fields: AccessFields): boolean {
  return Boolean(fields._honey?.trim());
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

function requireLine(
  value: string,
  min: number,
  max: number,
  empty: string,
  tooLong: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const text = cleanLine(value);
  if (text.length < min) return { ok: false, error: empty };
  if (text.length > max) return { ok: false, error: tooLong };
  return { ok: true, value: text };
}

export function normalizeAccess(
  fields: AccessFields,
  pageHint: string,
): { ok: true; access: NormalizedAccess } | { ok: false; error: string } {
  const business = requireLine(
    fields.business ?? "",
    2,
    120,
    "Enter the business name.",
    "The business name is too long.",
  );
  if (!business.ok) return business;

  const name = requireLine(
    fields.name ?? "",
    2,
    120,
    "Enter the contact name.",
    "The contact name is too long.",
  );
  if (!name.ok) return name;

  const email = (fields.email ?? "").trim();
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const tools: ToolAnswer[] = [];
  for (const tool of ACCESS_TOOLS) {
    const status = (fields[statusField(tool.key)] ?? "").trim();
    if (!(ACCESS_STATUSES as readonly string[]).includes(status)) {
      return { ok: false, error: `Choose a status for ${tool.name}.` };
    }
    let choiceLabel = "";
    let choice = "";
    if ("choice" in tool) {
      choiceLabel = tool.choice.label;
      choice = (fields[choiceField(tool.key)] ?? "").trim();
      if (choice && !(tool.choice.options as readonly string[]).includes(choice)) {
        return {
          ok: false,
          error: `Choose a ${tool.choice.label.toLowerCase()} for ${tool.name} from the list.`,
        };
      }
    }
    const note = cleanNote(fields[noteField(tool.key)] ?? "");
    if (note.length > NOTE_MAX) {
      return { ok: false, error: `The ${tool.name} note is too long.` };
    }
    if (looksLikeCredential(note)) {
      return { ok: false, error: credentialError(`The ${tool.name} note`) };
    }
    tools.push({
      key: tool.key,
      name: tool.name,
      status: status as AccessStatus,
      choiceLabel,
      choice,
      note,
    });
  }

  return {
    ok: true,
    access: {
      business: business.value,
      name: name.value,
      email,
      tools,
      page: cleanPath(fields.page) || cleanPath(pageHint) || "/access",
    },
  };
}

function oneLine(value: string, max: number): string {
  return value
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

type Row = { label: string; value: string };

function toolRows(tool: ToolAnswer): Row[] {
  const rows: Row[] = [{ label: "Status", value: STATUS_LABELS[tool.status] }];
  if (tool.choiceLabel) {
    rows.push({ label: tool.choiceLabel, value: tool.choice || "Not chosen" });
  }
  if (tool.note) rows.push({ label: "Note", value: tool.note });
  return rows;
}

function countLine(access: NormalizedAccess): string {
  const count = (status: AccessStatus) =>
    access.tools.filter((tool) => tool.status === status).length;
  return `${count("invited")} invited, ${count("help")} need help, ${count("none")} not set up yet`;
}

function rowHtml(row: Row): string {
  const value = escapeHtml(row.value).replace(/\n/g, "<br>");
  return `<tr><th align="left" style="padding:4px 16px 4px 0;vertical-align:top;">${escapeHtml(row.label)}</th><td style="padding:4px 0;vertical-align:top;">${value}</td></tr>`;
}

function htmlFor(access: NormalizedAccess): string {
  const contact: Row[] = [
    { label: "Business", value: access.business },
    { label: "Contact", value: access.name },
    { label: "Email", value: access.email },
    { label: "Summary", value: countLine(access) },
    { label: "Page", value: access.page },
  ];
  const tools = access.tools
    .map(
      (tool) =>
        `<h2 style="font-size:17px;margin:20px 0 6px;">${escapeHtml(tool.name)}</h2><table>${toolRows(tool).map(rowHtml).join("")}</table>`,
    )
    .join("");
  return `<!DOCTYPE html><html><body style="font-family:Georgia,serif;color:#1c1917;line-height:1.45;"><h1 style="font-size:22px;margin:0 0 8px;">Technical access (Step 2)</h1><table>${contact.map(rowHtml).join("")}</table>${tools}</body></html>`;
}

function textFor(access: NormalizedAccess): string {
  const head = [
    "Technical access (Step 2)",
    `Business: ${access.business}`,
    `Contact: ${access.name}`,
    `Email: ${access.email}`,
    `Summary: ${countLine(access)}`,
    `Page: ${access.page}`,
  ].join("\n");
  const tools = access.tools.map((tool) =>
    [tool.name, ...toolRows(tool).map((row) => `  ${row.label}: ${row.value}`)].join("\n"),
  );
  return [head, ...tools].join("\n\n");
}

/** Step 2 access notes always go to chase@mundhenke.co, whatever LEAD_TO_EMAIL says. */
export const ACCESS_EMAIL = brand.email;

export function buildAccessMail(
  access: NormalizedAccess,
  from: string,
): AccessMail {
  const business = oneLine(access.business, 80);
  return {
    from,
    to: ACCESS_EMAIL,
    replyTo: access.email,
    subject: oneLine(`Technical access (Step 2): ${business}`, 150),
    text: textFor(access),
    html: htmlFor(access),
  };
}

const DEFAULT_FROM = "MundhenkeCo <leads@mundhenke.co>";

/** Same rule lib/lead.ts applies to LEAD_FROM_EMAIL: "Name <a@b.co>" or "a@b.co". */
function validFrom(value: string): boolean {
  if (!value || value.length > 200 || /[\r\n]/.test(value)) return false;
  const wrapped = value.match(/^([^<>"]+?)\s*<\s*([^<>\s]+)\s*>$/);
  if (wrapped) {
    const name = wrapped[1].trim();
    return name.length > 0 && name.length <= 80 && EMAIL_RE.test(wrapped[2]);
  }
  return EMAIL_RE.test(value);
}

/**
 * Resend settings for /api/access. Unlike leadMailbox(), this ignores
 * LEAD_TO_EMAIL entirely (Step 2 notes always go to ACCESS_EMAIL), so a bad
 * LEAD_TO_EMAIL cannot take this form down.
 */
export function accessMailbox():
  | { ok: true; apiKey: string; from: string }
  | { ok: false; reason: "missing-key" | "invalid-from" } {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  if (!apiKey) return { ok: false, reason: "missing-key" };
  const from = process.env.LEAD_FROM_EMAIL?.trim() || DEFAULT_FROM;
  if (!validFrom(from)) return { ok: false, reason: "invalid-from" };
  return { ok: true, apiKey, from };
}

export { sendLeadEmail };
