/**
 * Client onboarding notes posted to /api/onboarding. The route validates them
 * and emails them through Resend. Nothing here stores the note. Passwords are
 * never collected.
 */

import { brand } from "../data/brand";
import {
  escapeHtml,
  leadMailbox,
  sendLeadEmail,
  type LeadMail,
} from "./lead";

export const MAX_BODY_BYTES = 64 * 1024;

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const NO_SITE_RE =
  /^(none|n\/a|na|no website|no site|i don't have one|i dont have one)$/i;

export const WEBSITE_PLATFORMS = [
  "WordPress",
  "Wix",
  "Squarespace",
  "Webflow",
  "Shopify",
  "Custom",
  "Not Sure",
] as const;

export const ACCESS_PREFERENCES = [
  "invite",
  "web-person",
  "call",
] as const;

export const GBP_STATUSES = ["have", "none", "unsure"] as const;

export const ACCESS_LABELS: Record<(typeof ACCESS_PREFERENCES)[number], string> =
  {
    invite: `I'll invite ${brand.email} as editor/admin`,
    "web-person": "Coordinate with my web person",
    call: "Walk me through it on a quick call",
  };

export const GBP_LABELS: Record<(typeof GBP_STATUSES)[number], string> = {
  have: "I have a Google Business Profile",
  none: "I do not have one yet",
  unsure: "Not sure",
};

const FIELD_NAMES = [
  "business",
  "name",
  "email",
  "phone",
  "website",
  "address",
  "hours",
  "serviceArea",
  "services",
  "idealCustomer",
  "competitors",
  "differentiators",
  "platform",
  "accessPreference",
  "webContactName",
  "webContactEmail",
  "gbpStatus",
  "socialFacebook",
  "socialInstagram",
  "socialLinkedin",
  "socialOther",
  "assetsUrl",
  "notes",
  "page",
  "_honey",
] as const;

export type OnboardingFields = Partial<
  Record<(typeof FIELD_NAMES)[number], string>
>;

export type WebsitePlatform = (typeof WEBSITE_PLATFORMS)[number];
export type AccessPreference = (typeof ACCESS_PREFERENCES)[number];
export type GbpStatus = (typeof GBP_STATUSES)[number];

export type NormalizedOnboarding = {
  business: string;
  name: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  hours: string;
  serviceArea: string;
  services: string;
  idealCustomer: string;
  competitors: string;
  differentiators: string;
  platform: WebsitePlatform;
  accessPreference: AccessPreference;
  webContactName: string;
  webContactEmail: string;
  gbpStatus: GbpStatus;
  socialFacebook: string;
  socialInstagram: string;
  socialLinkedin: string;
  socialOther: string;
  assetsUrl: string;
  notes: string;
  page: string;
};

export type OnboardingMail = LeadMail;

type Row = { label: string; value: string };
type Section = { title: string; rows: Row[] };

export function pickFields(raw: Record<string, unknown>): OnboardingFields {
  const fields: OnboardingFields = {};
  for (const key of FIELD_NAMES) {
    const value = raw[key];
    if (typeof value !== "string") continue;
    fields[key] = value;
  }
  return fields;
}

export function honeypotFilled(fields: OnboardingFields): boolean {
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

export function validWebsite(value: string): boolean {
  const v = value.trim();
  if (NO_SITE_RE.test(v)) return true;
  return validHttpUrl(v, 200);
}

export function validHttpUrl(value: string, max = 300): boolean {
  const v = value.trim();
  if (!v || /\s/.test(v) || v.length > max) return false;
  if (/^(javascript|data|vbscript):/i.test(v)) return false;
  try {
    const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    return url.hostname.includes(".");
  } catch {
    return false;
  }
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

function requireNote(
  value: string,
  min: number,
  max: number,
  empty: string,
  tooLong: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const text = cleanNote(value);
  if (text.length < min) return { ok: false, error: empty };
  if (text.length > max) return { ok: false, error: tooLong };
  return { ok: true, value: text };
}

function optionalUrl(
  value: string,
  label: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const text = cleanLine(value);
  if (!text) return { ok: true, value: "" };
  if (!validHttpUrl(text)) {
    return { ok: false, error: `Enter a full ${label} link, or leave it blank.` };
  }
  return { ok: true, value: text };
}

export function normalizeOnboarding(
  fields: OnboardingFields,
  pageHint: string,
):
  | { ok: true; intake: NormalizedOnboarding }
  | { ok: false; error: string } {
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
    "Enter the primary contact name.",
    "The contact name is too long.",
  );
  if (!name.ok) return name;

  const email = (fields.email ?? "").trim();
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const phone = (fields.phone ?? "").trim();
  const phoneDigits = digits(phone);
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

  const website = (fields.website ?? "").trim();
  if (!website) {
    return { ok: false, error: 'Enter a website, or type "no website".' };
  }
  if (!validWebsite(website)) {
    return {
      ok: false,
      error: 'Enter a full website, like yourcompany.com, or "no website".',
    };
  }

  const address = requireLine(
    fields.address ?? "",
    5,
    200,
    "Enter the street address.",
    "The street address is too long.",
  );
  if (!address.ok) return address;

  const hours = requireNote(
    fields.hours ?? "",
    2,
    500,
    "Enter the hours of operation.",
    "The hours are too long.",
  );
  if (!hours.ok) return hours;

  const serviceArea = requireNote(
    fields.serviceArea ?? "",
    2,
    400,
    "Enter the cities or counties served.",
    "The service area is too long.",
  );
  if (!serviceArea.ok) return serviceArea;

  const services = requireNote(
    fields.services ?? "",
    10,
    2000,
    "List the top services you want to rank for.",
    "The services list is too long.",
  );
  if (!services.ok) return services;

  const idealCustomer = requireNote(
    fields.idealCustomer ?? "",
    8,
    1500,
    "Describe the ideal customer or highest-margin jobs.",
    "That description is too long.",
  );
  if (!idealCustomer.ok) return idealCustomer;

  const competitors = requireNote(
    fields.competitors ?? "",
    3,
    800,
    "Name the top local competitors.",
    "The competitor list is too long.",
  );
  if (!competitors.ok) return competitors;

  const differentiators = requireNote(
    fields.differentiators ?? "",
    8,
    1500,
    "Add key differentiators, years in business, licenses, or awards.",
    "That note is too long.",
  );
  if (!differentiators.ok) return differentiators;

  const platform = (fields.platform ?? "").trim();
  if (!(WEBSITE_PLATFORMS as readonly string[]).includes(platform)) {
    return { ok: false, error: "Choose the website platform." };
  }

  const accessPreference = (fields.accessPreference ?? "").trim();
  if (!(ACCESS_PREFERENCES as readonly string[]).includes(accessPreference)) {
    return { ok: false, error: "Choose how we should get website access." };
  }

  const webContactName = cleanLine(fields.webContactName ?? "");
  if (webContactName && webContactName.length < 2) {
    return {
      ok: false,
      error: "Enter the web contact name, or leave it blank.",
    };
  }
  if (webContactName.length > 120) {
    return { ok: false, error: "The web contact name is too long." };
  }

  const webContactEmail = (fields.webContactEmail ?? "").trim();
  if (webContactEmail && (!EMAIL_RE.test(webContactEmail) || webContactEmail.length > 200)) {
    return {
      ok: false,
      error: "Enter a valid web contact email, or leave it blank.",
    };
  }

  const gbpStatus = (fields.gbpStatus ?? "").trim();
  if (!(GBP_STATUSES as readonly string[]).includes(gbpStatus)) {
    return { ok: false, error: "Choose the Google Business Profile status." };
  }

  const socialFacebook = optionalUrl(fields.socialFacebook ?? "", "Facebook");
  if (!socialFacebook.ok) return socialFacebook;
  const socialInstagram = optionalUrl(fields.socialInstagram ?? "", "Instagram");
  if (!socialInstagram.ok) return socialInstagram;
  const socialLinkedin = optionalUrl(fields.socialLinkedin ?? "", "LinkedIn");
  if (!socialLinkedin.ok) return socialLinkedin;
  const socialOther = optionalUrl(fields.socialOther ?? "", "social");
  if (!socialOther.ok) return socialOther;
  const assetsUrl = optionalUrl(fields.assetsUrl ?? "", "logo or photos folder");
  if (!assetsUrl.ok) return assetsUrl;

  const notes = cleanNote(fields.notes ?? "");
  if (notes.length > 4000) {
    return { ok: false, error: "That note is too long." };
  }

  return {
    ok: true,
    intake: {
      business: business.value,
      name: name.value,
      email,
      phone,
      website,
      address: address.value,
      hours: hours.value,
      serviceArea: serviceArea.value,
      services: services.value,
      idealCustomer: idealCustomer.value,
      competitors: competitors.value,
      differentiators: differentiators.value,
      platform: platform as WebsitePlatform,
      accessPreference: accessPreference as AccessPreference,
      webContactName:
        accessPreference === "web-person" ? webContactName : "",
      webContactEmail:
        accessPreference === "web-person" ? webContactEmail : "",
      gbpStatus: gbpStatus as GbpStatus,
      socialFacebook: socialFacebook.value,
      socialInstagram: socialInstagram.value,
      socialLinkedin: socialLinkedin.value,
      socialOther: socialOther.value,
      assetsUrl: assetsUrl.value,
      notes,
      page: cleanPath(fields.page) || cleanPath(pageHint) || "/onboarding",
    },
  };
}

function oneLine(value: string, max: number): string {
  return value
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function mailSections(intake: NormalizedOnboarding): Section[] {
  const access: Row[] = [
    { label: "Website platform", value: intake.platform },
    {
      label: "Access preference",
      value: ACCESS_LABELS[intake.accessPreference],
    },
  ];
  if (intake.webContactName) {
    access.push({ label: "Web contact name", value: intake.webContactName });
  }
  if (intake.webContactEmail) {
    access.push({ label: "Web contact email", value: intake.webContactEmail });
  }
  access.push({
    label: "Google Business Profile",
    value: GBP_LABELS[intake.gbpStatus],
  });
  if (intake.socialFacebook) {
    access.push({ label: "Facebook", value: intake.socialFacebook });
  }
  if (intake.socialInstagram) {
    access.push({ label: "Instagram", value: intake.socialInstagram });
  }
  if (intake.socialLinkedin) {
    access.push({ label: "LinkedIn", value: intake.socialLinkedin });
  }
  if (intake.socialOther) {
    access.push({ label: "Other social", value: intake.socialOther });
  }

  const notes: Row[] = [];
  if (intake.assetsUrl) {
    notes.push({ label: "Logo and photos", value: intake.assetsUrl });
  }
  if (intake.notes) notes.push({ label: "Notes", value: intake.notes });
  if (intake.page) notes.push({ label: "Page", value: intake.page });

  return [
    {
      title: "Business basics",
      rows: [
        { label: "Business", value: intake.business },
        { label: "Primary contact", value: intake.name },
        { label: "Email", value: intake.email },
        { label: "Phone", value: intake.phone },
        { label: "Website", value: intake.website },
        { label: "Street address", value: intake.address },
        { label: "Hours", value: intake.hours },
        { label: "Cities / counties served", value: intake.serviceArea },
      ],
    },
    {
      title: "Services and positioning",
      rows: [
        { label: "High-value services", value: intake.services },
        { label: "Ideal customer / jobs", value: intake.idealCustomer },
        { label: "Local competitors", value: intake.competitors },
        { label: "Differentiators", value: intake.differentiators },
      ],
    },
    { title: "Access and profiles", rows: access },
    ...(notes.length ? [{ title: "Notes and assets", rows: notes }] : []),
  ];
}

function htmlFor(sections: Section[]): string {
  const body = sections
    .map((section) => {
      const rows = section.rows
        .map((row) => {
          const value = escapeHtml(row.value).replace(/\n/g, "<br>");
          return `<tr><th align="left" style="padding:6px 16px 6px 0;vertical-align:top;">${escapeHtml(row.label)}</th><td style="padding:6px 0;vertical-align:top;">${value}</td></tr>`;
        })
        .join("");
      return `<h2 style="font-size:18px;margin:22px 0 8px;">${escapeHtml(section.title)}</h2><table>${rows}</table>`;
    })
    .join("");
  return `<!DOCTYPE html><html><body style="font-family:Georgia,serif;color:#1c1917;line-height:1.45;"><h1 style="font-size:22px;margin:0 0 8px;">New client onboarding</h1>${body}</body></html>`;
}

function textFor(sections: Section[]): string {
  return sections
    .map((section) => {
      const rows = section.rows
        .map((row) => `${row.label}: ${row.value}`)
        .join("\n");
      return `${section.title}\n${rows}`;
    })
    .join("\n\n");
}

export function buildOnboardingMail(
  intake: NormalizedOnboarding,
  from: string,
  to: string,
): OnboardingMail {
  const business = oneLine(intake.business, 80);
  const subject = oneLine(`New Client Onboarding: ${business}`, 150);
  const sections = mailSections(intake);
  return {
    from,
    to,
    replyTo: intake.email,
    subject,
    text: textFor(sections),
    html: htmlFor(sections),
  };
}

const WELCOME_FROM = "mundhenke co <chase@mundhenke.co>";
const WELCOME_SUBJECT =
  "Welcome to mundhenke co — we received your onboarding info";

export function buildWelcomeMail(
  intake: NormalizedOnboarding,
  from = WELCOME_FROM,
): OnboardingMail {
  const business = oneLine(intake.business, 80);
  const contact = oneLine(intake.name, 80);
  const greeting = contact ? `Hi ${contact},` : "Hi,";
  const text = [
    greeting,
    "",
    `Thanks for sending the onboarding details for ${business}. We received them.`,
    "",
    "What happens next:",
    "1. We run a baseline AI visibility audit within 48 hours.",
    "2. In week 1 we send a kickoff plan and start the first optimizations.",
    "3. At day 30 we send the first monthly AI visibility report.",
    "",
    `If you have not already, add ${brand.email} as a Manager on Google Business Profile:`,
    "1. Open your Business Profile while signed in as an owner. Choose More, then Business Profile settings, then People and access.",
    `2. Select Add, enter ${brand.email}, and under Access choose Manager.`,
    "3. Select Invite. We accept it from our side. You stay the owner, and we never need the Google password.",
    "",
    `Questions can go to ${brand.email}.`,
    "",
    "mundhenke co",
  ].join("\n");
  const html = `<!DOCTYPE html><html><body style="font-family:Georgia,serif;color:#1c1917;line-height:1.45;"><p>${escapeHtml(greeting)}</p><p>Thanks for sending the onboarding details for <strong>${escapeHtml(business)}</strong>. We received them.</p><p>What happens next:</p><ol><li>We run a baseline AI visibility audit within 48 hours.</li><li>In week 1 we send a kickoff plan and start the first optimizations.</li><li>At day 30 we send the first monthly AI visibility report.</li></ol><p>If you have not already, add <strong>${escapeHtml(brand.email)}</strong> as a Manager on Google Business Profile:</p><ol><li>Open your Business Profile while signed in as an owner. Choose More, then Business Profile settings, then People and access.</li><li>Select Add, enter <strong>${escapeHtml(brand.email)}</strong>, and under Access choose Manager.</li><li>Select Invite. We accept it from our side. You stay the owner, and we never need the Google password.</li></ol><p>Questions can go to <a href="mailto:${escapeHtml(brand.email)}">${escapeHtml(brand.email)}</a>.</p><p>mundhenke co</p></body></html>`;
  return {
    from,
    to: intake.email,
    replyTo: brand.email,
    subject: WELCOME_SUBJECT,
    text,
    html,
  };
}

export { leadMailbox, sendLeadEmail };
