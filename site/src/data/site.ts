/**
 * Public facts for mundhenke.co.
 * Anything that is still a stand-in is listed in /PLACEHOLDERS.md.
 * Do not add client names, testimonials, or results here.
 */

export const SITE_URL = "https://mundhenke.co";
export const CONTACT_EMAIL = "chase@mundhenke.co";
export const OWNER_NAME = "Chase Mundhenke";
export const BUSINESS_NAME = "Mundhenke Company";
export const SHORT_NAME = "MundhenkeCo";

/**
 * Where both forms POST. One value, set before the site is built.
 * Paste a Formspree form URL, for example https://formspree.io/f/xxxxxxxx
 * The old /api/contact server is not used. If this is empty or not https,
 * the form does not pretend to send: it opens an email draft instead.
 */
function formEndpoint(): string {
  const raw = import.meta.env.PUBLIC_FORM_ENDPOINT?.trim() ?? "";
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

export const FORM_ENDPOINT = formEndpoint();

export const TRADES = [
  "Roofing",
  "Electrical",
  "Plumbing",
  "HVAC",
  "Other home service",
] as const;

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

export const LANDING_FAQS: Faq[] = [
  {
    question: "What is a free AI visibility check?",
    answer:
      "It is a one-page snapshot of whether ChatGPT, Gemini, and Perplexity name your business. We ask 5 customer questions in each tool, 15 answers in all, and send you how often you were named, who was named instead, and the 3 biggest gaps we saw. AI answers change from day to day, so the page is labeled with the date we ran it. It is not a ranking.",
  },
  {
    question: "Do you guarantee my business will show up in ChatGPT or Google's AI?",
    answer:
      "No. Nobody honestly can. AI tools give different answers to different people and on different days. MundhenkeCo measures how often you are named and reports that every month, including months when nothing changes.",
  },
  {
    question: "How much does AI search visibility cost?",
    answer:
      "Starter is $750 to set up and $500 a month. Growth is $1,500 to set up and $1,000 a month. Authority is $2,500 to set up and $1,800 a month. Every plan starts with 3 months, then continues month to month with 30 days' notice. A full audit is $495 and is credited toward setup if you start a plan within 14 days.",
  },
  {
    question: "What do I get for the $495 audit?",
    answer:
      "A written report that asks about 20 customer questions across 5 AI tools, more than once, and saves what they said. You see your mention rate, where an AI got a fact wrong, which websites the answers relied on, how you compare with the businesses that were named, and the top fixes in plain language. If you start a plan within 14 days, the $495 comes off the setup fee.",
  },
  {
    question: "What happens every month after setup?",
    answer:
      "We ask the same questions again, write a short proof report, and do the upkeep for your plan: page updates, listing checks, and, on Growth and Authority, review drafts, Google Business Profile posts, and outreach drafts. The report shows the mention rate, who was named, what changed, and the plan for next month. If the number does not move, the report says so.",
  },
  {
    question: "Who is this for?",
    answer:
      "Home-service contractors in Springfield and central Illinois: roofing, electrical, plumbing, and HVAC. The owner of the company should be the person who can say yes. Shops in nearby towns such as Chatham, Rochester, Jacksonville, Decatur, Bloomington-Normal, and Champaign are in range. Other local service businesses can still ask.",
  },
  {
    question: "What if I don't have a website?",
    answer:
      "You can still get the free check. A lot of the work is your Google Business Profile, your reviews, and the directories AI tools cite. If the site itself needs to be built, MundhenkeCo does that too and quotes it separately. We do not hold your pages hostage if you later stop.",
  },
  {
    question: "How is this different from regular SEO?",
    answer:
      "Regular SEO is mostly about Google's blue links. This work is about the sentences AI tools say when someone asks who to call. We still take care of Google and your map listing, because those feed the AI answers. Most people still start on Google. Treat AI as a second front door, not a replacement.",
  },
  {
    question: "What happens after the first three months?",
    answer:
      "The plan becomes month to month. You can stop with 30 days' notice. You keep the pages, the profiles, and the content. Nothing is locked up if you leave.",
  },
  {
    question: "Do you buy reviews or pay to be put on a best-of list?",
    answer:
      "No. Review requests go to real customers, and only the customer decides what to write. We do not buy, invent, or gate reviews. We do not pay a list to call you the best. We will draft a plain, honest note asking a list to consider you. That is all.",
  },
  {
    question: "Who actually does the work?",
    answer:
      "Chase Mundhenke, in Springfield. He runs MundhenkeCo. Software helps run the tests and draft the pages. Chase reviews what goes out under his name, and you approve every fact before it is published on your site or your listings.",
  },
  {
    question: "Does an llms.txt file get me recommended?",
    answer:
      "No. An llms.txt file is a short plain-text description of a business. MundhenkeCo publishes one on this site because it takes a few minutes. Google has said Search does not use it, and it is not a way to force an AI mention.",
  },
  {
    question: "How long until I see a change?",
    answer:
      "We do not promise a date. Mentions can move in weeks, or they can sit still. The first month is mostly setup. Each month you get the same measurement, so you can see whether anything moved. That record is the product, not a promise of a mention.",
  },
  {
    question: "Will this replace my website person or my SEO person?",
    answer:
      "Not unless you want it to. If someone already handles your site, we work with them. If you want the pages built here, MundhenkeCo can do that. The monthly report is still yours either way.",
  },
];

export const HOME_FAQS: Faq[] = [
  LANDING_FAQS[1],
  LANDING_FAQS[2],
  LANDING_FAQS[0],
  LANDING_FAQS[7],
  LANDING_FAQS[10],
];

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
  return {
    "@type": ["Organization", "ProfessionalService", "LocalBusiness"],
    "@id": `${SITE_URL}/#organization`,
    name: BUSINESS_NAME,
    alternateName: SHORT_NAME,
    url: SITE_URL,
    email: CONTACT_EMAIL,
    image: `${SITE_URL}/og.jpg`,
    logo: `${SITE_URL}/favicon.svg`,
    founder: {
      "@type": "Person",
      name: OWNER_NAME,
    },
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
      "Owner-run studio in Springfield, Illinois. MundhenkeCo helps service businesses get named when people ask ChatGPT, Gemini, Perplexity, Grok, and Google's AI for a business like theirs, and builds custom websites and dashboards. Placement in AI answers is not guaranteed.",
    sameAs: ["https://x.com/mundhenkeco", "https://www.instagram.com/mundhenkeco"],
    knowsLanguage: "en",
  };
}

function packageOffer(pkg: Package) {
  return {
    "@type": "Offer",
    name: `${pkg.name} AI search visibility plan`,
    url: `${SITE_URL}/home-services#plans`,
    priceCurrency: "USD",
    description: `${pkg.tagline}. ${dollars(pkg.setup)} one-time setup and ${dollars(pkg.monthly)} per month. 3-month minimum, then month to month. No guaranteed AI placement. ${pkg.fit}`,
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
      "Find out whether ChatGPT, Gemini, Perplexity, Grok, and Google's AI name a home-service contractor in Springfield and central Illinois, then fix what is keeping the business out and report the mention rate every month. Placement is not guaranteed.",
    termsOfService:
      "3-month minimum, then month to month with 30 days' notice. The client keeps the pages, profiles, and content. No guaranteed mentions.",
    offers: [
      ...PACKAGES.map(packageOffer),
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
          "5 questions on ChatGPT, Gemini, and Perplexity. One page. A dated snapshot, not a ranking.",
      },
    ],
  };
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
