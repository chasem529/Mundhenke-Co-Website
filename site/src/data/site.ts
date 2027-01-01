/**
 * Public facts for the site.
 * The public name lives in brand.ts. Do not hard-code a second name here.
 * Anything that is still a stand-in is listed in /PLACEHOLDERS.md.
 * Do not add client names, testimonials, or results here. The dated 2 Threads check lives in case-study.ts.
 */

import { AI_TOOLS_AND, AI_TOOLS_OR, FREE_CHECK_TOOLS_AND } from "./assistants";
import { brand, founderSummary, profileLinks, publicPhoneInternational } from "./brand";

export const SITE_URL = brand.url;
export const CONTACT_EMAIL = brand.email;
export const OWNER_NAME = brand.ownerName;
export const SHORT_NAME = brand.shortName;
export const PUBLIC_NAME = brand.publicName;

/**
 * Live Google Calendar appointment schedule for the free 15-minute call.
 * External links open in a new tab with rel="noopener" via bookingLinkAttrs().
 */
export const BOOKING_URL = "https://calendar.google.com/calendar/appointments/schedules/AcZssZ1Spnb5_Vqm41WMKnOu2K2beOSQbVZpqmhVB83SHHKy0SK-tjyeZZCKKu_Sel45V6FUKrJuAlXt";

export type BookingLinkAttrs = { href: string; target?: "_blank"; rel?: "noopener" };

/** Link attributes for the booking page. External URLs open in a new tab. */
export function bookingLinkAttrs(url: string = BOOKING_URL): BookingLinkAttrs {
  if (/^https?:\/\//i.test(url)) return { href: url, target: "_blank", rel: "noopener" };
  return { href: url };
}

export const TRADES = [
  "Roofing",
  "Electrical",
  "Plumbing",
  "HVAC",
  "Remodeling",
  "Landscaping",
  "Painting",
  "Pest control",
  "Concrete",
  "Garage doors",
  "Siding",
  "Other home service",
] as const;

/**
 * The wider list for the free check on the home page, /home-services, and
 * the niche pages. /check keeps TRADES (the postcard list), except a
 * personalized card whose trade is only in this list (see checkForm() in
 * lib/cards.ts). Server validation accepts this list, which contains every
 * TRADES value.
 */
export const BUSINESS_TYPES = [
  ...TRADES,
  "Pool builder",
  "Foundation repair",
  "Tree service",
  "Dentist",
  "Med spa",
  "Specialty clinic",
  "Law firm",
  "Wealth advisor",
  "CPA firm",
  "Collision repair",
  "Other business",
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const PROJECT_NEEDS = [
  { value: "website", label: "A new website" },
  { value: "dashboard", label: "A dashboard or internal tool" },
  { value: "both", label: "A website and a back-office tool" },
  { value: "not-sure", label: "Not sure yet" },
] as const;

export type Package = {
  id: "starter" | "growth" | "authority";
  name: string;
  tagline: string;
  setup: number;
  monthly: number;
  featured: boolean;
  fit: string;
  items: string[];
};

/** Per-page "who it fits" lines for the plan cards, keyed by package id. */
export type PackageFits = Record<Package["id"], string>;

export const PACKAGES: Package[] = [
  {
    id: "starter",
    name: "Starter",
    tagline: "Get on the map for AI",
    setup: 750,
    monthly: 500,
    featured: false,
    fit: "A smaller shop that already has a decent website.",
    items: [
      "20 customer questions checked each month, on 3 AI tools",
      "A plain facts page and 5 answers written the way customers ask",
      "Name, address, and phone lined up on the main listings",
      "One small update a month",
      "Email when you have a question",
      "One location",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    tagline: "Get recommended",
    setup: 1500,
    monthly: 1000,
    featured: true,
    fit: "Most roofing, electrical, plumbing, and HVAC shops.",
    items: [
      "40 customer questions a month, on 4 or 5 AI tools",
      "About 10 answers on the site, plus 3 service or town pages",
      "Review-request drafts each month, for real customers only",
      "Two Google Business Profile posts a month",
      "Two outreach drafts a month for directories and lists",
      "A 20-minute call each month, and a simple page of the numbers",
      "One location",
    ],
  },
  {
    id: "authority",
    name: "Authority",
    tagline: "Own your market",
    setup: 2500,
    monthly: 1800,
    featured: false,
    fit: "A multi-service shop, or up to three locations.",
    items: [
      "75 questions a month, on 5 AI tools, plus a shorter mid-month check",
      "About 20 answers, and up to 6 service or town pages",
      "Review requests, reply drafts, and a second review site",
      "Four to eight Google Business Profile posts a month",
      "Five outreach drafts a month",
      "A monthly call, email in between, and a fuller dashboard",
      "Up to 3 locations",
    ],
  },
];

export const AUDIT = {
  price: 495,
  creditDays: 14,
};

export const ADD_ONS = [
  { name: "Extra location", price: "$300 a month" },
  { name: "Extra 20 tracked questions", price: "$100 a month" },
  { name: "Extra page", price: "$150 each" },
];

export type Faq = { question: string; answer: string };

export const FAQS: Faq[] = [
  {
    question: "What is AEO, or AI search optimization?",
    answer:
      `AEO is the work of getting a business named when a person asks an AI assistant who to hire. We test real customer questions in ${AI_TOOLS_AND}, then fix the pages, listings, and reviews those answers use. It does not force a mention. ${PUBLIC_NAME} does this for contractors around Springfield, Illinois, and we say so when the count does not move.`,
  },
  {
    question: "How do contractors get recommended by AI assistants like ChatGPT?",
    answer:
      "Contractors get recommended when an assistant can match a question to a consistent public record of the shop. We line up the name, phone, and services on the website, the Google Business Profile, and the directories those answers cite, then publish plain pages for the work and the towns. We retest the same questions and report whether the shop was named. We do not control the sentence the assistant writes.",
  },
  {
    question: "How is AI search optimization different from SEO?",
    answer:
      "SEO is mostly about where you sit in Google's list of links. AI search optimization is about whether an assistant names you when someone asks who to call. We still work on Google and your map listing, because those sources feed the assistants. Most people still start on Google. We treat the AI question as another way in, not a replacement for search.",
  },
  {
    question: "How long does it take to see a change?",
    answer:
      "We do not promise a date. A mention can show up in a few weeks, or the count can sit still. The first month is mostly setup: listings, pages, and the facts you approve. After that we ask the same questions again and send the count, including months when nothing moves. The record is what you are paying for.",
  },
  {
    question: "What does AI search optimization cost?",
    answer:
      "Starter is $750 to set up and $500 a month. Growth is $1,500 to set up and $1,000 a month. Authority is $2,500 to set up and $1,800 a month. Each plan runs 3 months, then month to month with 30 days' notice. A full audit is $495 and comes off the setup fee if you start a plan within 14 days. The free check costs nothing.",
  },
  {
    question: "Do you guarantee results?",
    answer:
      `No. We do not guarantee that ${AI_TOOLS_OR} will name your business. Those answers change by person and by day. We commit to the testing, the fixes you approve, and a monthly report with the mention count, who was named instead, and what changed. If the number does not move, the report says so.`,
  },
  {
    question: "Does this work for roofers, HVAC companies, and plumbers in Springfield, IL?",
    answer:
      "Yes. Roofing, HVAC, plumbing, and electrical shops in Springfield and central Illinois are who this is built for. We test questions such as \"best roofer in Springfield, IL\" and \"emergency plumber near me.\" The same method fits shops in Chatham, Jacksonville, Decatur, Bloomington-Normal, and Champaign. We still do not guarantee that an assistant will name you.",
  },
  {
    question: "What is llms.txt?",
    answer:
      "llms.txt is a short text file that describes a business in plain language for software that requests it. We publish one on mundhenke.co because it takes a few minutes to write. Google has said Search does not use it, and it does not make ChatGPT or any other assistant mention you. We treat it as simple hygiene, not as a way to force a mention.",
  },
  {
    question: "What does the free AI visibility check include?",
    answer:
      `The free check is 5 customer questions asked in ${FREE_CHECK_TOOLS_AND}, which is 15 answers. You get one page: how often you were named, who was named instead, and the main gaps we saw. It is labeled with the date we ran it. It is a snapshot, not a rank, and it does not promise you will be named on a later run.`,
  },
  {
    question: "What does the $495 audit include?",
    answer:
      `The $495 audit tests about 20 customer questions in ${AI_TOOLS_AND}, and we ask them more than once. You get mention counts, any wrong facts, the sites the answers leaned on, and a written fix list. If you start Starter, Growth, or Authority within 14 days, that $495 comes off the setup fee.`,
  },
  {
    question: "How long is the contract?",
    answer:
      "Every paid plan starts with 3 months, then becomes month to month. After those 3 months you can stop with 30 days' notice. You keep the pages, the profiles, and the content if you leave. Setup is paid before the work starts. We do not hold your site or your listings if you cancel.",
  },
  {
    question: "What do I need to provide?",
    answer:
      "You confirm the facts: services, towns you cover, hours, phone, and any license details you want published. You approve every sentence before it goes on your site or your Google listing. We need a way to edit the site, or the name of the person who edits it. We do not ask you to email us a password.",
  },
  {
    question: "Do I need a new website?",
    answer:
      "No. You can start with the free check if the site is old or if you do not have one. Much of the work is your Google Business Profile, your reviews, and directory listings. If an assistant cannot read the site, we can rebuild it and we quote that job separately. You keep the pages if you later stop the monthly plan.",
  },
  {
    question: "How do you measure progress?",
    answer:
      "We measure a mention rate: how often your business is named, out of the questions we ask, on the assistants we check that month. We keep the same question list and we write down who was named instead. We do not call that a rank. If the rate does not change, the monthly report says that in plain words.",
  },
  {
    question: "Is there an AI search optimization company in Springfield, IL?",
    answer:
      `Yes. ${PUBLIC_NAME} is in the Springfield, Illinois area and does AI search optimization for local businesses. We test whether assistants name a business, then fix the site, the Google listing, reviews, and directories. We do not guarantee that ChatGPT or any other assistant will name you. The free check is the place to start.`,
  },
  {
    question: "Is there an AEO agency in central Illinois?",
    answer:
      `Yes. ${PUBLIC_NAME} works as an AEO agency for central Illinois. AEO is also called GEO or AI SEO. We serve Springfield and nearby towns including Chatham, Rochester, Jacksonville, Decatur, Bloomington-Normal, and Champaign. The work is getting a business named when someone asks an assistant who to hire. We do not guarantee placement, and we report the count even when it does not move.`,
  },
  {
    question: "How can a roofing company get mentioned by ChatGPT and Google AI Overviews?",
    answer:
      "A roofing company gets mentioned when those tools can read a clear record of the roof work and the towns served. We test questions such as \"best roofer in Springfield, IL,\" then fix the Google Business Profile, the reviews that name the job and the town, and the service pages. We retest ChatGPT and Google AI Overviews on the same questions. We do not guarantee the mention.",
  },
  {
    question: "Who offers a free AI visibility check in Springfield, Illinois?",
    answer:
      `${PUBLIC_NAME} does. The free check is five real customer questions asked on ${FREE_CHECK_TOOLS_AND}. You get a dated one-page result that shows whether the business was named and who was named instead. It is a snapshot, not a rank. We send it from Springfield. It does not promise you will be named later.`,
  },
  {
    question: `What is ${PUBLIC_NAME}?`,
    answer:
      `${PUBLIC_NAME} is a small studio in the Springfield, Illinois area. It does AI search visibility for local businesses, and it also builds custom websites and dashboards. You work with us, not a call center. We do not guarantee that an assistant will name your business.`,
  },
  {
    question: "Who builds custom websites for service businesses in central Illinois?",
    answer:
      `${PUBLIC_NAME} does. We build custom websites, dashboards, and simple job tools for service businesses in Springfield and central Illinois. The website price is quoted per project after a conversation, not as a package of features you will not use. AI search plans are separate and are listed on the contractor page. You keep the pages if you later stop.`,
  },
];

const HOME_SERVICE_FAQ_QUESTIONS = [
  "Does this work for roofers, HVAC companies, and plumbers in Springfield, IL?",
  "What does AI search optimization cost?",
  "Do you guarantee results?",
  "What does the free AI visibility check include?",
  "What does the $495 audit include?",
  "How long is the contract?",
  "How is AI search optimization different from SEO?",
  "How do you measure progress?",
] as const;

export const HOME_FAQS: Faq[] = FAQS;

export const HOME_SERVICE_FAQS: Faq[] = HOME_SERVICE_FAQ_QUESTIONS.map((question) => {
  const found = FAQS.find((faq) => faq.question === question);
  if (!found) throw new Error(`Missing FAQ: ${question}`);
  return found;
});

export const WEBSITE_FAQS: Faq[] = [
  {
    question: "What does a website or dashboard cost?",
    answer:
      "We quote it after a short conversation, as a fixed price, before any work starts. There is no package of features you will not use. AI search plans are separate and are listed on the contractor page.",
  },
  {
    question: "Do I need to be technical?",
    answer:
      "No. You keep running the business. We handle the build, explain it in plain language, and show you the few things you will touch.",
  },
  {
    question: "Can you take over a site someone else built?",
    answer:
      "Often, yes. We look at what you have and tell you straight whether it is worth keeping or whether it should be rebuilt.",
  },
  {
    question: "What happens after the site launches?",
    answer:
      "We can stay on for hosting, backups, and the small edits that come up, so you are not hunting for a developer when a price changes. That care is arranged up front, not assumed.",
  },
];

export const QUESTION_EXAMPLES = [
  "Best roofer in Springfield, Illinois?",
  "Who fixes a leaking roof after a storm near Springfield?",
  "Electrician for an old house in Chatham?",
  "Furnace repair in Jacksonville this week?",
  "Is [your business] any good?",
];

function money(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function dollars(amount: number): string {
  return money(amount);
}

export function organizationNode() {
  const node: Record<string, unknown> = {
    "@type": ["Organization", "ProfessionalService", "LocalBusiness"],
    "@id": `${SITE_URL}/#organization`,
    name: PUBLIC_NAME,
    url: SITE_URL,
    email: CONTACT_EMAIL,
    image: `${SITE_URL}/og.jpg`,
    logo: `${SITE_URL}/favicon.svg`,
    founder: {
      "@type": "Person",
      name: OWNER_NAME,
      jobTitle: brand.ownerTitle,
      description: founderSummary(),
    },
    knowsAbout: [
      "AI search visibility",
      "Answer engine optimization",
      "Generative engine optimization",
      "Local SEO",
      "Google Business Profile",
      "Custom websites",
      "Business dashboards",
    ],
    address: {
      "@type": "PostalAddress",
      addressLocality: "Springfield",
      addressRegion: "IL",
      addressCountry: "US",
    },
    areaServed: [
      {
        "@type": "City",
        name: "Springfield",
        containedInPlace: { "@type": "State", name: "Illinois" },
      },
      { "@type": "AdministrativeArea", name: "Central Illinois" },
    ],
    description:
      `${PUBLIC_NAME}, a small studio in Springfield, Illinois, helps local businesses get named when people ask ${AI_TOOLS_OR} who to hire or where to go. That means home-service contractors such as roofers and pool builders, and healthcare practices such as dentists and med spas. The company also builds websites and dashboards. It does not guarantee a mention.`,
    knowsLanguage: "en",
  };
  const profiles = profileLinks();
  if (profiles.length) node.sameAs = profiles;
  const phone = brand.phone.trim();
  const founded = brand.foundingDate.trim();
  if (phone) node.telephone = publicPhoneInternational();
  if (founded) node.foundingDate = founded;
  return node;
}

function packageOffer(
  pkg: Package,
  url = `${SITE_URL}/home-services#plans`,
  fit = pkg.fit,
) {
  return {
    "@type": "Offer",
    name: `${pkg.name} AI search visibility plan`,
    url,
    priceCurrency: "USD",
    description: `${pkg.tagline}. ${dollars(pkg.setup)} one-time setup and ${dollars(pkg.monthly)} per month. 3-month minimum, then month to month. No guaranteed AI placement. ${fit}`,
    priceSpecification: [
      {
        "@type": "UnitPriceSpecification",
        price: pkg.setup,
        priceCurrency: "USD",
        name: "One-time setup",
        unitText: "setup",
      },
      {
        "@type": "UnitPriceSpecification",
        price: pkg.monthly,
        priceCurrency: "USD",
        name: "Monthly fee",
        unitText: "MON",
        billingDuration: "P1M",
      },
    ],
  };
}

export function serviceNode() {
  return {
    "@type": "Service",
    "@id": `${SITE_URL}/home-services#service`,
    name: "AI search visibility for home-service contractors",
    serviceType: "AI search visibility",
    provider: { "@id": `${SITE_URL}/#organization` },
    areaServed: [
      { "@type": "City", name: "Springfield" },
      { "@type": "AdministrativeArea", name: "Central Illinois" },
    ],
    url: `${SITE_URL}/home-services`,
    description:
      `Test whether ${AI_TOOLS_OR} name a home-service contractor in Springfield and central Illinois, then fix what is keeping the business out and report the mention rate every month. Placement is not guaranteed.`,
    termsOfService:
      "3-month minimum, then month to month with 30 days' notice. The client keeps the pages, profiles, and content. No guaranteed mentions.",
    offers: [
      ...PACKAGES.map((pkg) => packageOffer(pkg)),
      {
        "@type": "Offer",
        name: "AI visibility audit",
        url: `${SITE_URL}/home-services#audit`,
        price: AUDIT.price,
        priceCurrency: "USD",
        description: `One-time audit for ${dollars(AUDIT.price)}, credited in full toward setup if a plan starts within ${AUDIT.creditDays} days.`,
      },
      {
        "@type": "Offer",
        name: "Free AI visibility check",
        url: `${SITE_URL}/home-services#check`,
        price: 0,
        priceCurrency: "USD",
        description:
          `5 questions on ${FREE_CHECK_TOOLS_AND}. One page. A dated snapshot, not a ranking.`,
      },
    ],
  };
}

/**
 * Service node for a niche page or hub. Describe only what the page shows.
 * Offers are included only when the page shows the plans (PriceCards).
 */
export function nicheServiceNode(options: {
  path: string;
  name: string;
  audience: string;
  description: string;
  showsPlans: boolean;
  /** Fit lines shown on this page's plan cards; defaults to PACKAGES fit. */
  fits?: PackageFits;
}) {
  const url = `${SITE_URL}${options.path}`;
  const node: Record<string, unknown> = {
    "@type": "Service",
    "@id": `${url}#service`,
    name: options.name,
    serviceType: "AI search visibility",
    provider: { "@id": `${SITE_URL}/#organization` },
    audience: { "@type": "BusinessAudience", audienceType: options.audience },
    areaServed: [
      { "@type": "City", name: "Springfield" },
      { "@type": "AdministrativeArea", name: "Central Illinois" },
    ],
    url,
    description: options.description,
  };
  if (options.showsPlans) {
    node.termsOfService =
      "3-month minimum, then month to month with 30 days' notice. No guaranteed mentions.";
    node.offers = PACKAGES.map((pkg) =>
      packageOffer(pkg, `${url}#plans`, options.fits?.[pkg.id] ?? pkg.fit),
    );
  }
  return node;
}

export function websiteServiceNode() {
  return {
    "@type": "Service",
    "@id": `${SITE_URL}/websites#service`,
    name: "Custom websites and dashboards for service businesses",
    serviceType: "Web design and custom software",
    provider: { "@id": `${SITE_URL}/#organization` },
    url: `${SITE_URL}/websites`,
    description:
      "Custom websites, operations dashboards, and simple customer tools for service businesses. Quoted per project after a conversation. Not a template.",
  };
}

export function faqNode(faqs: Faq[], pageUrl: string) {
  return {
    "@type": "FAQPage",
    "@id": `${pageUrl}#faq`,
    url: `${pageUrl}#faq`,
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function breadcrumbNode(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: new URL(item.path, SITE_URL).href,
    })),
  };
}

export function graph(nodes: Record<string, unknown>[]) {
  return {
    "@context": "https://schema.org",
    "@graph": [organizationNode(), { "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: SITE_URL, name: SHORT_NAME, publisher: { "@id": `${SITE_URL}/#organization` } }, ...nodes],
  };
}
