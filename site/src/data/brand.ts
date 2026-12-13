/**
 * Public name for the whole site.
 * publicName is what we print. legalName stays the legal entity and is
 * not used as the public brand. See PLACEHOLDERS.md.
 */
/** Display form. Postcards use this same string. Schema and tel: links are derived from it. */
export const PUBLIC_PHONE_DISPLAY = "217-720-3242";

/** +1-217-720-3242. Used for JSON-LD telephone and tel: hrefs. */
export function publicPhoneInternational(): string {
  return `+1-${PUBLIC_PHONE_DISPLAY}`;
}

export function publicPhoneHref(): string {
  return `tel:${publicPhoneInternational()}`;
}

export const brand = {
  legalName: "Mundhenke Company",
  shortName: "MundhenkeCo",
  publicName: "MundhenkeCo",
  /**
   * Optional FormSubmit alias baked into the file. Leave this empty.
   * The mailbox must not be the form action. Set PUBLIC_FORMSUBMIT_ID
   * at build time to FormSubmit's random alias. See DOMAIN-SETUP.md.
   */
  formSubmitId: "",
  ownerName: "Chase Mundhenke",
  ownerTitle: "Owner",
  email: "chase@mundhenke.co",
  url: "https://mundhenke.co",
  /** Public business phone. Always PUBLIC_PHONE_DISPLAY so the site matches the postcards. */
  phone: PUBLIC_PHONE_DISPLAY,
  /** Leave blank until Chase sets a founding date. Blank is omitted from schema. */
  foundingDate: "",
  locality: "Springfield",
  region: "IL",
  regionName: "Illinois",
  areaPhrase: "Springfield and central Illinois",
  /** Real profiles only. No placeholders. */
  sameAs: [
    "https://x.com/mundhenkeco",
    "https://www.instagram.com/mundhenkeco",
  ],
  factsUpdated: "Dec 2026",
};

export function founderSummary(): string {
  return `${brand.ownerName} is the owner of ${brand.publicName} and a full-time farmer in central Illinois. He helps businesses show up in AI search answers.`;
}

export function profileLinks(): string[] {
  return brand.sameAs.map((item) => item.trim()).filter((item) => item.startsWith("https://"));
}

export const HEAR_ABOUT = [
  "Google search",
  "ChatGPT",
  "Google AI / Gemini",
  "Perplexity",
  "Other AI assistant",
  "Postcard",
  "Referral",
  "Social media",
  "Other",
] as const;
