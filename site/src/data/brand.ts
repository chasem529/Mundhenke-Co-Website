/**
 * Public name for the whole site.
 * publicName is what we print. legalName stays the legal entity and is
 * not used as the public brand. See PLACEHOLDERS.md.
 */
export const brand = {
  legalName: "Mundhenke Company",
  shortName: "MundhenkeCo",
  publicName: "MundhenkeCo",
  /**
   * FormSubmit address or random alias. This is the default.
   * Set PUBLIC_FORMSUBMIT_ID at build time to override it in one line
   * without editing this file. See DOMAIN-SETUP.md.
   */
  formSubmitId: "chase@mundhenke.co",
  ownerName: "Chase Mundhenke",
  ownerTitle: "Owner",
  email: "chase@mundhenke.co",
  url: "https://mundhenke.co",
  /** Leave blank until Chase approves a public phone. Blank is omitted everywhere. */
  phone: "",
  /** Leave blank until Chase sets a founding date. Blank is omitted from schema. */
  foundingDate: "",
  locality: "Springfield",
  region: "IL",
  regionName: "Illinois",
  areaPhrase: "Springfield and central Illinois",
  sameAs: [
    "https://x.com/mundhenkeco",
    "https://www.instagram.com/mundhenkeco",
  ],
  /**
   * Future profiles (Google Business Profile, Bing Places, Apple Maps, LinkedIn, Clutch).
   * Add full https URLs when Chase approves them. Empty entries are ignored.
   */
  extraProfiles: [] as string[],
  factsUpdated: "Dec 2026",
};

export function profileLinks(): string[] {
  return [...brand.sameAs, ...brand.extraProfiles.map((item) => item.trim()).filter(Boolean)];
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
