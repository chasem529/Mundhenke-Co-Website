/**
 * Public name for the whole site.
 * Change legalName or shortName here only. publicName is what we print
 * when both should appear. See PLACEHOLDERS.md.
 */
export const brand = {
  legalName: "Mundhenke Company",
  shortName: "MundhenkeCo",
  publicName: "Mundhenke Company (MundhenkeCo)",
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
