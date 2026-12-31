import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  CARD_TRADES,
  cardsFromCsv,
  cleanMultiline,
  findingIntro,
  formTrade,
  splitAnswerBlocks,
  tradePlural,
} from "../src/lib/cards.ts";
import { blobKey, resolveBlobPrefix, sanitizeBlobPrefix, stripBlobPrefix } from "../src/lib/blob-prefix.ts";
import { consumeWindow, throttleBlobPath, throttleMemoryKey } from "../src/lib/throttle.ts";
import { BOOKING_URL, BUSINESS_TYPES, bookingLinkAttrs } from "../src/data/site.ts";
import { FIXTURE_CARDS } from "../src/data/fixture-cards.ts";
import { BlobPreconditionFailedError } from "@vercel/blob";
import {
  type BlobBackend,
  type BlobWriteOptions,
  findCard,
  getCards,
  listEvents,
  recordEvent,
  replaceCampaign,
  setBlobBackendForTest,
  strongEtag,
  setMailing,
  toggleStatus,
} from "../src/lib/store.ts";
import type { Card } from "../src/lib/cards.ts";

const REQUIRED = [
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
];

type Row = Record<string, string>;

function quote(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function baseRow(overrides: Row = {}): Row {
  return {
    card_id: "MC-TEST-0001",
    campaign: "test-batch",
    company: "Example Roofing Co.",
    trade: "Roofing",
    city: "Springfield",
    state: "il",
    website: "https://example.com",
    query: "best roofer in Springfield, IL",
    ai_engine: "ChatGPT",
    check_date: "Dec 11, 2026",
    result_status: "not_mentioned",
    mention_position: "",
    finding_front_line: "We asked ChatGPT.",
    finding_headline: "Not mentioned.",
    batch: "b1",
    ...overrides,
  };
}

function toCsv(rows: Row[], columns: string[] = REQUIRED, eol = "\n"): string {
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(columns.map((name) => quote(row[name] ?? "")).join(","));
  return lines.join(eol) + eol;
}

const OPTIONAL = [...REQUIRED, "answer_text", "check_mode", "businesses_named"];

const ALL_TRADES: [string, string][] = [
  ["roofing", "roofers"],
  ["hvac", "HVAC companies"],
  ["electrical", "electricians"],
  ["remodeling", "remodelers"],
  ["plumbing", "plumbers"],
  ["landscaping", "landscapers"],
  ["painting", "painters"],
  ["pest control", "pest control companies"],
  ["concrete", "concrete contractors"],
  ["garage doors", "garage door companies"],
  ["siding", "siding contractors"],
  ["dentist", "dentists"],
  ["veterinarian", "veterinarians"],
  ["auto body", "auto body shops"],
  ["chiropractor", "chiropractors"],
  ["tree service", "tree service companies"],
  ["eye doctor", "eye doctors"],
  ["pool builder", "pool builders"],
  ["accountant", "accountants"],
  ["divorce lawyer", "divorce lawyers"],
  ["med spa", "med spas"],
  ["physical therapist", "physical therapists"],
  ["plastic surgeon", "plastic surgeons"],
  ["septic", "septic service companies"],
  ["flooring", "flooring contractors"],
  ["foundation repair", "foundation repair contractors"],
];

const EXPECTED_FORM: Record<string, string> = {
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

describe("cardsFromCsv without optional columns", () => {
  it("imports the original header and leaves optional fields unset", () => {
    const { campaign, cards } = cardsFromCsv(toCsv([baseRow()]), "Test Batch");
    assert.equal(campaign, "test-batch");
    assert.equal(cards.length, 1);
    const [card] = cards;
    assert.equal(card.cardId, "MC-TEST-0001");
    assert.equal(card.trade, "roofing");
    assert.equal(card.state, "IL");
    assert.equal(card.mentionPosition, null);
    assert.equal("answerText" in card, false);
    assert.equal("checkMode" in card, false);
    assert.equal("businessesNamed" in card, false);
  });

  it("accepts CRLF line endings", () => {
    const { cards } = cardsFromCsv(toCsv([baseRow()], REQUIRED, "\r\n"), "test-batch");
    assert.equal(cards[0].batch, "b1");
  });

  it("keeps the required-column and row validations", () => {
    assert.throws(() => cardsFromCsv(toCsv([baseRow()], REQUIRED.filter((c) => c !== "query")), "test-batch"), /Missing column query/);
    assert.throws(() => cardsFromCsv(toCsv([baseRow({ card_id: "nope" })]), "test-batch"), /MC-XXXX-XXXX/);
    assert.throws(() => cardsFromCsv(toCsv([baseRow(), baseRow()]), "test-batch"), /repeated/);
    assert.throws(() => cardsFromCsv(toCsv([baseRow({ campaign: "other" })]), "test-batch"), /belongs to other/);
    assert.throws(() => cardsFromCsv(toCsv([baseRow({ result_status: "first" })]), "test-batch"), /result status/);
    assert.throws(() => cardsFromCsv(toCsv([baseRow({ mention_position: "1.5" })]), "test-batch"), /whole number/);
    assert.throws(() => cardsFromCsv(toCsv([baseRow({ company: "" })]), "test-batch"), /missing a company/);
    assert.throws(() => cardsFromCsv(REQUIRED.join(",") + "\n", "test-batch"), /at least one card/);
    assert.throws(() => cardsFromCsv(toCsv([baseRow()]), "!!!"), /campaign name/);
  });

  it("still flattens single-line fields", () => {
    const { cards } = cardsFromCsv(toCsv([baseRow({ finding_headline: "Not\nmentioned\u0007 here." })]), "test-batch");
    assert.equal(cards[0].findingHeadline, "Not mentioned here.");
  });
});

describe("cardsFromCsv with optional columns", () => {
  it("parses answer_text, check_mode, and businesses_named", () => {
    const row = baseRow({
      result_status: "mentioned_not_first",
      mention_position: "2",
      answer_text: "Here are some roofers:\r\n\r\n1. Shop One   \r\nGood reviews.\r\n\r\n\r\n\r\n2. Shop Two",
      check_mode: "Temporary chat (no memory)",
      businesses_named: " Shop One | Example Roofing Co. ||  | Shop Three ",
    });
    const [card] = cardsFromCsv(toCsv([row], OPTIONAL), "test-batch").cards;
    assert.equal(card.answerText, "Here are some roofers:\n\n1. Shop One\nGood reviews.\n\n2. Shop Two");
    assert.equal(card.checkMode, "Temporary chat (no memory)");
    assert.deepEqual(card.businessesNamed, ["Shop One", "Example Roofing Co.", "Shop Three"]);
  });

  it("omits empty optional cells", () => {
    const [card] = cardsFromCsv(toCsv([baseRow()], OPTIONAL), "test-batch").cards;
    assert.equal("answerText" in card, false);
    assert.equal("checkMode" in card, false);
    assert.equal("businessesNamed" in card, false);
  });

  it("strips control characters from the answer but keeps newlines", () => {
    const row = baseRow({ answer_text: "Line\u0000one\u0007\nLine\ttwo\u007f" });
    const [card] = cardsFromCsv(toCsv([row], OPTIONAL), "test-batch").cards;
    assert.equal(card.answerText, "Line one\nLine two");
    assert.doesNotMatch(card.answerText ?? "", /[\u0000-\u0009\u000b-\u001f\u007f]/);
  });

  it("caps check_mode at 120 and names at 10 x 160", () => {
    const names = Array.from({ length: 14 }, (_, i) => `Shop ${i + 1} ${"x".repeat(200)}`).join("|");
    const row = baseRow({ answer_text: "word ".repeat(1000), check_mode: "m".repeat(300), businesses_named: names });
    const [card] = cardsFromCsv(toCsv([row], OPTIONAL), "test-batch").cards;
    assert.doesNotMatch(card.answerText ?? "", /\s$/);
    assert.equal(card.checkMode?.length, 120);
    assert.equal(card.businessesNamed?.length, 10);
    assert.ok(card.businessesNamed?.every((name) => name.length <= 160));
    assert.equal(card.businessesNamed?.[0].startsWith("Shop 1 "), true);
  });

  it("works when optional columns come in any order", () => {
    const columns = ["businesses_named", ...REQUIRED, "check_mode"];
    const [card] = cardsFromCsv(toCsv([baseRow({ businesses_named: "A|B", check_mode: "Logged out" })], columns), "test-batch").cards;
    assert.deepEqual(card.businessesNamed, ["A", "B"]);
    assert.equal(card.checkMode, "Logged out");
    assert.equal(card.company, "Example Roofing Co.");
  });
});

describe("cardsFromCsv limits", () => {
  it("accepts a file over 1 MB and rejects one over 4 MB", () => {
    const big = "a".repeat(5000);
    const rows = Array.from({ length: 300 }, (_, i) =>
      baseRow({ card_id: `MC-T${String(i).padStart(3, "0")}-0001`, answer_text: big }),
    );
    const csv = toCsv(rows, OPTIONAL);
    assert.ok(csv.length > 1_000_000 && csv.length <= 4_000_000);
    assert.equal(cardsFromCsv(csv, "test-batch").cards.length, 300);
    assert.throws(() => cardsFromCsv(csv + " ".repeat(4_000_001 - csv.length), "test-batch"), /too large/);
  });

  it("rejects more than 500 cards", () => {
    const rows = Array.from({ length: 501 }, (_, i) => baseRow({ card_id: `MC-${String(i).padStart(4, "0")}-ABCD` }));
    assert.throws(() => cardsFromCsv(toCsv(rows), "test-batch"), /500 cards/);
    assert.equal(cardsFromCsv(toCsv(rows.slice(0, 500)), "test-batch").cards.length, 500);
  });
});

describe("trades", () => {
  it("covers exactly the 26 trades", () => {
    assert.equal(ALL_TRADES.length, 26);
    assert.deepEqual([...CARD_TRADES].sort(), ALL_TRADES.map(([trade]) => trade).sort());
  });

  for (const [trade, plural] of ALL_TRADES) {
    it(`${trade} reads naturally and maps to a business type`, () => {
      assert.equal(tradePlural(trade), plural);
      assert.equal(tradePlural(` ${trade.toUpperCase()} `), plural);
      const type = formTrade(trade);
      assert.equal(type, EXPECTED_FORM[trade]);
      assert.ok((BUSINESS_TYPES as readonly string[]).includes(type), `${type} is not in BUSINESS_TYPES`);
    });
  }

  it("falls back for an unknown trade", () => {
    assert.equal(tradePlural("blacksmith"), "companies");
    assert.equal(formTrade("blacksmith"), "");
  });

  it("every fixture card maps to a business type", () => {
    for (const card of FIXTURE_CARDS) {
      assert.ok((BUSINESS_TYPES as readonly string[]).includes(formTrade(card.trade)));
    }
  });

  it("uses the plural in the greeting", () => {
    const [card] = cardsFromCsv(toCsv([baseRow({ trade: "Auto Body" })]), "test-batch").cards;
    assert.match(findingIntro(card), /about auto body shops in Springfield, IL\.$/);
  });
});

describe("cleanMultiline", () => {
  it("normalizes line endings and trailing spaces and collapses blank runs", () => {
    assert.equal(cleanMultiline("a  \r\nb\rc\n\n\n\n\nd   ", 100), "a\nb\nc\n\nd");
  });

  it("truncates without leaving trailing whitespace", () => {
    assert.equal(cleanMultiline("abc def ghi", 4), "abc");
    assert.equal(cleanMultiline("abc", 10), "abc");
  });
});

describe("splitAnswerBlocks", () => {
  it("returns nothing for empty text", () => {
    assert.deepEqual(splitAnswerBlocks(""), { preview: [], rest: [] });
    assert.deepEqual(splitAnswerBlocks(" \n\n \n"), { preview: [], rest: [] });
  });

  it("splits on blank lines and keeps single line breaks inside a paragraph", () => {
    const { preview, rest } = splitAnswerBlocks("Intro\n\n1. One  \n   Detail\n \n\n2. Two\r\n\r\nEnd");
    assert.deepEqual(preview, ["Intro", "1. One\nDetail", "2. Two", "End"]);
    assert.deepEqual(rest, []);
  });

  it("keeps up to 8 paragraphs in the preview", () => {
    const text = Array.from({ length: 8 }, (_, i) => `P${i + 1}`).join("\n\n");
    const { preview, rest } = splitAnswerBlocks(text);
    assert.equal(preview.length, 8);
    assert.deepEqual(rest, []);
  });

  it("folds paragraphs after the sixth when there are more than 8", () => {
    const text = Array.from({ length: 9 }, (_, i) => `P${i + 1}`).join("\n\n");
    const { preview, rest } = splitAnswerBlocks(text);
    assert.deepEqual(preview, ["P1", "P2", "P3", "P4", "P5", "P6"]);
    assert.deepEqual(rest, ["P7", "P8", "P9"]);
  });

  it("handles the fixture answers", () => {
    const [long, short, none] = FIXTURE_CARDS;
    assert.ok(splitAnswerBlocks(long.answerText ?? "").rest.length > 0);
    assert.equal(splitAnswerBlocks(short.answerText ?? "").rest.length, 0);
    assert.equal(none.answerText, undefined);
  });
});

describe("cardsFromCsv strict validation", () => {
  const csvFor = (overrides: Row) => toCsv([baseRow(overrides)], OPTIONAL);

  it("rejects not_mentioned when businesses_named lists the company", () => {
    assert.throws(
      () => cardsFromCsv(csvFor({ businesses_named: "Shop One| example roofing co. |Shop Three" }), "test-batch"),
      /Row 2 is not_mentioned but businesses_named includes/,
    );
    assert.equal(cardsFromCsv(csvFor({ businesses_named: "Shop One|Shop Two" }), "test-batch").cards.length, 1);
  });

  it("rejects mentioned_not_first with mention_position 1", () => {
    assert.throws(
      () => cardsFromCsv(csvFor({ result_status: "mentioned_not_first", mention_position: "1" }), "test-batch"),
      /Row 2 is mentioned_not_first but mention_position is 1/,
    );
  });

  it("rejects a mention_position that contradicts businesses_named", () => {
    assert.throws(
      () =>
        cardsFromCsv(
          csvFor({ result_status: "mentioned_not_first", mention_position: "3", businesses_named: "A|Example Roofing Co.|C" }),
          "test-batch",
        ),
      /mention_position 3, but businesses_named lists Example Roofing Co\. at 2/,
    );
    const [card] = cardsFromCsv(
      csvFor({ result_status: "mentioned_not_first", mention_position: "2", businesses_named: "A| EXAMPLE roofing co. |C" }),
      "test-batch",
    ).cards;
    assert.equal(card.mentionPosition, 2);
  });

  it("rejects not_mentioned with a mention_position", () => {
    assert.throws(
      () => cardsFromCsv(csvFor({ result_status: "not_mentioned", mention_position: "3" }), "test-batch"),
      /Row 2 is not_mentioned but has mention_position 3/,
    );
  });

  it("rejects mentioned_not_first when businesses_named lists the company first", () => {
    assert.throws(
      () =>
        cardsFromCsv(
          csvFor({ result_status: "mentioned_not_first", mention_position: "", businesses_named: "Example Roofing Co.|B|C" }),
          "test-batch",
        ),
      /Row 2 is mentioned_not_first but businesses_named lists Example Roofing Co\. first/,
    );
  });

  it("rejects a mention_position past the list that contradicts the company's place", () => {
    assert.throws(
      () =>
        cardsFromCsv(
          csvFor({ result_status: "mentioned_not_first", mention_position: "4", businesses_named: "A|Example Roofing Co." }),
          "test-batch",
        ),
      /mention_position 4, but businesses_named lists Example Roofing Co\. at 2/,
    );
  });

  it("rejects a mention_position held by another business", () => {
    assert.throws(
      () =>
        cardsFromCsv(
          csvFor({ result_status: "mentioned_not_first", mention_position: "2", businesses_named: "A|B|C" }),
          "test-batch",
        ),
      /mention_position 2, but businesses_named lists B there/,
    );
    const [card] = cardsFromCsv(
      csvFor({ result_status: "mentioned_not_first", mention_position: "4", businesses_named: "A|B|C" }),
      "test-batch",
    ).cards;
    assert.equal(card.mentionPosition, 4);
  });

  it("rejects answer_text over 6000 characters instead of cutting it", () => {
    assert.throws(
      () => cardsFromCsv(csvFor({ answer_text: "a".repeat(6001) }), "test-batch"),
      /^Error: Row 2 answer_text exceeds 6000 characters\.$/,
    );
    const [card] = cardsFromCsv(csvFor({ answer_text: "a".repeat(6000) }), "test-batch").cards;
    assert.equal(card.answerText?.length, 6000);
    // Counted after CRLF normalization and control stripping.
    const crlf = "a".repeat(2999) + "\r\n" + "b".repeat(3000);
    assert.equal(cardsFromCsv(csvFor({ answer_text: crlf }), "test-batch").cards[0].answerText?.length, 6000);
  });

  it("requires check_date, query, and an explicit ai_engine with answer_text", () => {
    for (const column of ["check_date", "query", "ai_engine"]) {
      assert.throws(
        () => cardsFromCsv(csvFor({ answer_text: "An answer.", [column]: "" }), "test-batch"),
        /Row 2 has answer_text but is missing check_date, query, or ai_engine/,
        column,
      );
    }
  });

  it("rejects a multibyte UTF-8 file over 4 MB even when it has fewer than 4M characters", () => {
    const rows = Array.from({ length: 400 }, (_, i) =>
      baseRow({ card_id: `MC-U${String(i).padStart(3, "0")}-0001`, answer_text: "é".repeat(5900) }),
    );
    const csv = toCsv(rows, OPTIONAL);
    assert.ok(csv.length < 4_000_000);
    assert.ok(Buffer.byteLength(csv, "utf8") > 4_000_000);
    assert.throws(() => cardsFromCsv(csv, "test-batch"), /too large/);
  });

  it("keeps legacy rows without optional columns working", () => {
    const rows = [
      baseRow({ ai_engine: "", query: "", check_date: "" }),
      baseRow({ card_id: "MC-TEST-0002", result_status: "mentioned_not_first", mention_position: "4" }),
    ];
    const { cards } = cardsFromCsv(toCsv(rows), "test-batch");
    assert.equal(cards.length, 2);
    assert.equal(cards[0].aiEngine, "ChatGPT");
    assert.equal(cards[1].mentionPosition, 4);
  });
});

describe("trade lookups ignore inherited properties", () => {
  for (const key of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
    it(`${key} falls back safely`, () => {
      assert.equal(tradePlural(key), "companies");
      assert.equal(formTrade(key), "");
    });
  }
});

describe("splitAnswerBlocks character budget", () => {
  it("shows a short answer in full", () => {
    const text = Array.from({ length: 8 }, () => "x".repeat(130)).join("\n\n");
    assert.deepEqual(splitAnswerBlocks(text).rest, []);
  });

  it("folds a few long paragraphs once they pass about 900 characters", () => {
    const text = Array.from({ length: 4 }, (_, i) => `${i}${"y".repeat(399)}`).join("\n\n");
    const { preview, rest } = splitAnswerBlocks(text);
    assert.equal(preview.length, 2);
    assert.equal(rest.length, 2);
  });

  it("always keeps at least one paragraph in the preview", () => {
    const text = ["z".repeat(2000), "short"].join("\n\n");
    const { preview, rest } = splitAnswerBlocks(text);
    assert.equal(preview.length, 1);
    assert.deepEqual(rest, ["short"]);
  });

  it("does not fold when nothing would be left over", () => {
    const { preview, rest } = splitAnswerBlocks("w".repeat(1500));
    assert.equal(preview.length, 1);
    assert.deepEqual(rest, []);
  });

  it("still caps the preview at 6 paragraphs", () => {
    const text = Array.from({ length: 12 }, (_, i) => `P${i + 1}`).join("\n\n");
    assert.equal(splitAnswerBlocks(text).preview.length, 6);
  });
});

describe("sanitizeBlobPrefix", () => {
  it("is empty when unset or blank", () => {
    assert.equal(sanitizeBlobPrefix(undefined), "");
    assert.equal(sanitizeBlobPrefix(""), "");
    assert.equal(sanitizeBlobPrefix("   "), "");
    assert.equal(sanitizeBlobPrefix("///"), "");
  });

  it("trims spaces and outer slashes", () => {
    assert.equal(sanitizeBlobPrefix(" preview "), "preview");
    assert.equal(sanitizeBlobPrefix("/preview/"), "preview");
    assert.equal(sanitizeBlobPrefix("previews/branch_1-a"), "previews/branch_1-a");
  });

  it("rejects traversal and other characters", () => {
    assert.equal(sanitizeBlobPrefix(".."), "");
    assert.equal(sanitizeBlobPrefix("preview/../prod"), "");
    assert.equal(sanitizeBlobPrefix("pre view"), "");
    assert.equal(sanitizeBlobPrefix("preview.1"), "");
    assert.equal(sanitizeBlobPrefix("preview?x=1"), "");
    assert.equal(sanitizeBlobPrefix("pre\\view"), "");
    assert.equal(sanitizeBlobPrefix("a//b"), "");
  });

  it("rejects reserved Production directories as the first segment", () => {
    for (const name of ["campaigns", "events", "status", "throttle", "cards"]) {
      assert.equal(sanitizeBlobPrefix(name), "", name);
      assert.equal(sanitizeBlobPrefix(`/${name}/x`), "", name);
      assert.equal(sanitizeBlobPrefix(name.toUpperCase()), "", name);
    }
    assert.equal(sanitizeBlobPrefix("preview/cards"), "preview/cards");
    assert.equal(sanitizeBlobPrefix("cardsx"), "cardsx");
  });
});

describe("resolveBlobPrefix", () => {
  it("throws on Preview without a valid BLOB_PREFIX", () => {
    assert.throws(() => resolveBlobPrefix({ VERCEL_ENV: "preview" }), /Preview requires a valid BLOB_PREFIX/);
    assert.throws(() => resolveBlobPrefix({ VERCEL_ENV: "preview", BLOB_PREFIX: " " }), /Preview requires/);
    assert.throws(() => resolveBlobPrefix({ VERCEL_ENV: "preview", BLOB_PREFIX: "../x" }), /Preview requires/);
    assert.throws(() => resolveBlobPrefix({ VERCEL_ENV: "preview", BLOB_PREFIX: "campaigns" }), /Preview requires/);
    assert.equal(resolveBlobPrefix({ VERCEL_ENV: "preview", BLOB_PREFIX: "/preview/" }), "preview");
  });

  it("ignores BLOB_PREFIX on Production", () => {
    assert.equal(resolveBlobPrefix({ VERCEL_ENV: "production", BLOB_PREFIX: "preview" }), "");
    assert.equal(resolveBlobPrefix({ VERCEL_ENV: "production", BLOB_PREFIX: "../bad" }), "");
    assert.equal(blobKey("campaigns/index.json", { VERCEL_ENV: "production", BLOB_PREFIX: "preview" }), "campaigns/index.json");
  });

  it("throws on an invalid BLOB_PREFIX elsewhere and allows none", () => {
    assert.throws(() => resolveBlobPrefix({ BLOB_PREFIX: "a//b" }), /Invalid BLOB_PREFIX/);
    assert.throws(() => resolveBlobPrefix({ VERCEL_ENV: "development", BLOB_PREFIX: "throttle" }), /Invalid BLOB_PREFIX/);
    assert.equal(resolveBlobPrefix({}), "");
    assert.equal(resolveBlobPrefix({ BLOB_PREFIX: "dev" }), "dev");
  });

  it("prefixes and strips store paths", () => {
    const env = { VERCEL_ENV: "preview", BLOB_PREFIX: "preview" };
    assert.equal(blobKey("campaigns/index.json", env), "preview/campaigns/index.json");
    assert.equal(blobKey("cards/MC-TEST-0001.json", env), "preview/cards/MC-TEST-0001.json");
    assert.equal(stripBlobPrefix("preview/events/c/MC-TEST-0001/1-visit-a.json", env), "events/c/MC-TEST-0001/1-visit-a.json");
    assert.equal(stripBlobPrefix("events/c/x.json", env), "events/c/x.json");
    assert.equal(stripBlobPrefix("preview/events/c/x.json", {}), "preview/events/c/x.json");
    assert.throws(() => blobKey("campaigns/index.json", { VERCEL_ENV: "preview" }), /Preview requires/);
  });
});

describe("throttle isolation", () => {
  const token = { BLOB_READ_WRITE_TOKEN: "test-token" };

  it("prefixes throttle Blob paths and memory keys", () => {
    const preview = { ...token, VERCEL_ENV: "preview", BLOB_PREFIX: "preview" };
    const production = { ...token, VERCEL_ENV: "production", BLOB_PREFIX: "preview" };
    const previewPath = throttleBlobPath("login", "1.2.3.4", preview);
    const productionPath = throttleBlobPath("login", "1.2.3.4", production);
    assert.match(previewPath, /^preview\/throttle\/login\/[0-9a-f]{64}\.json$/);
    assert.match(productionPath, /^throttle\/login\/[0-9a-f]{64}\.json$/);
    assert.equal(previewPath, `preview/${productionPath}`);
    assert.notEqual(throttleMemoryKey("login", "1.2.3.4", preview), throttleMemoryKey("login", "1.2.3.4", production));
    assert.doesNotMatch(previewPath, /1\.2\.3\.4/);
  });

  it("fails closed on Preview with Blob but not in local mode", () => {
    assert.throws(() => throttleBlobPath("login", "k", { ...token, VERCEL_ENV: "preview" }), /Preview requires/);
    assert.throws(() => throttleMemoryKey("login", "k", { ...token, VERCEL_ENV: "preview" }), /Preview requires/);
    assert.doesNotThrow(() => throttleMemoryKey("login", "k", { VERCEL_ENV: "preview" }));
    assert.doesNotThrow(() => throttleMemoryKey("login", "k", { BLOB_PREFIX: "../bad" }));
    assert.equal(throttleBlobPath("login", "k", {}), throttleBlobPath("login", "k", { BLOB_PREFIX: "../bad" }));
  });

  it("keeps in-memory counters apart for different prefixes", async () => {
    const saved = { token: process.env.BLOB_READ_WRITE_TOKEN, prefix: process.env.BLOB_PREFIX, env: process.env.VERCEL_ENV };
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.VERCEL_ENV;
    try {
      process.env.BLOB_PREFIX = "one";
      assert.equal(await consumeWindow("iso-test", "k", 1, 60_000), true);
      assert.equal(await consumeWindow("iso-test", "k", 1, 60_000), false);
      process.env.BLOB_PREFIX = "two";
      assert.equal(await consumeWindow("iso-test", "k", 1, 60_000), true);
      process.env.BLOB_PREFIX = "one";
      assert.equal(await consumeWindow("iso-test", "k", 1, 60_000), false);
    } finally {
      for (const [name, value] of [["BLOB_READ_WRITE_TOKEN", saved.token], ["BLOB_PREFIX", saved.prefix], ["VERCEL_ENV", saved.env]] as const) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });
});

describe("bookingLinkAttrs", () => {
  it("opens the default Google Calendar booking page in a new tab", () => {
    assert.match(BOOKING_URL, /^https:\/\/calendar\.google\.com\/calendar\/appointments\/schedules\//);
    assert.deepEqual(bookingLinkAttrs(), { href: BOOKING_URL, target: "_blank", rel: "noopener" });
  });

  it("keeps an internal URL in the same tab", () => {
    assert.deepEqual(bookingLinkAttrs("/#check"), { href: "/#check" });
  });

  it("opens an external booking page in a new tab", () => {
    assert.deepEqual(bookingLinkAttrs("https://calendar.app.google/example"), {
      href: "https://calendar.app.google/example",
      target: "_blank",
      rel: "noopener",
    });
    assert.equal(bookingLinkAttrs("HTTP://example.com").target, "_blank");
  });
});

class FakeBlob implements BlobBackend {
  files = new Map<string, string>();
  etags = new Map<string, string>();
  private version = 0;
  /** When true, write() yields to the event loop before it commits. */
  yieldBeforeWrite = false;
  reads: string[] = [];
  touched: string[] = [];
  /** When set, del() deletes this many keys and then throws once. */
  failDelAfter: number | null = null;
  /** When set, write() awaits this before its conditional check and commit. */
  beforeWrite: ((key: string, body: string) => Promise<void> | void) | null = null;
  /** When set, del() awaits this before its conditional check and delete. */
  beforeDel: ((keys: string[], ifMatch: string | undefined) => Promise<void> | void) | null = null;
  /** When set and true for a key, write() commits but reports no ETag. */
  omitWriteEtag: ((key: string) => boolean) | null = null;
  /** Every write's key and options, in call order. */
  writes: { key: string; options: BlobWriteOptions }[] = [];
  /** Every del() call, in call order. */
  dels: { keys: string[]; ifMatch: string | undefined }[] = [];

  async read(key: string) {
    this.reads.push(key);
    this.touched.push(key);
    const text = this.files.get(key);
    return text === undefined ? null : { text, etag: this.etags.get(key) };
  }
  async write(key: string, body: string, options: BlobWriteOptions) {
    const { allowOverwrite, ifMatch } = options;
    this.touched.push(key);
    this.writes.push({ key, options: { ...options } });
    if (this.yieldBeforeWrite) await new Promise((resolve) => setImmediate(resolve));
    if (this.beforeWrite) await this.beforeWrite(key, body);
    // Check and commit with no await in between, like Blob's conditional put.
    if (!allowOverwrite && this.files.has(key)) throw new Error(`This blob already exists: ${key}`);
    if (ifMatch !== undefined && this.etags.get(key) !== ifMatch) throw new BlobPreconditionFailedError();
    this.files.set(key, body);
    const etag = `"v${++this.version}"`;
    this.etags.set(key, etag);
    return this.omitWriteEtag?.(key) ? {} : { etag };
  }
  async list(prefix: string) {
    this.touched.push(prefix);
    return { pathnames: [...this.files.keys()].filter((key) => key.startsWith(prefix)) };
  }
  async del(keys: string[], options?: { ifMatch?: string }) {
    const ifMatch = options?.ifMatch;
    this.dels.push({ keys: [...keys], ifMatch });
    if (this.beforeDel) await this.beforeDel(keys, ifMatch);
    if (ifMatch !== undefined) {
      // Like Blob's conditional del: one key, check and delete with no await between.
      if (keys.length !== 1) throw new Error("ifMatch needs exactly one key");
      if (this.etags.get(keys[0]) !== ifMatch) throw new BlobPreconditionFailedError();
    }
    for (const [i, key] of keys.entries()) {
      if (this.failDelAfter !== null && i >= this.failDelAfter) {
        this.failDelAfter = null;
        throw new Error("simulated del failure");
      }
      this.touched.push(key);
      this.files.delete(key);
      this.etags.delete(key);
    }
  }
  json<T>(key: string): T | null {
    const text = this.files.get(key);
    return text ? (JSON.parse(text) as T) : null;
  }
}

function blobCard(cardId: string, campaign: string): Card {
  return { ...FIXTURE_CARDS[0], cardId, campaign };
}

/**
 * Makes the fake's read() return the weak form (W/"...") of every stored
 * ETag, as Blob get() was observed to do for compressed responses. Writes
 * and the fake's ifMatch checks still use the strong value.
 */
function weakReads(fake: FakeBlob): void {
  const read = fake.read.bind(fake);
  fake.read = async (path: string) => {
    const result = await read(path);
    if (!result?.etag || result.etag.startsWith("W/")) return result;
    return { ...result, etag: "W/" + result.etag };
  };
}

describe("store with a mocked Blob backend", () => {
  const names = ["BLOB_READ_WRITE_TOKEN", "BLOB_PREFIX", "VERCEL_ENV"] as const;
  let saved: Record<string, string | undefined> = {};
  let fake: FakeBlob;

  beforeEach(() => {
    saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
    process.env.BLOB_READ_WRITE_TOKEN = "test-token";
    delete process.env.BLOB_PREFIX;
    delete process.env.VERCEL_ENV;
    fake = new FakeBlob();
    setBlobBackendForTest(fake);
  });

  afterEach(() => {
    setBlobBackendForTest(null);
    for (const name of names) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  });

  it("finds a card through cards/<cardId>.json without reading the lookup", async () => {
    await replaceCampaign("Alpha", "alpha", [blobCard("MC-AAAA-0001", "alpha")]);
    setBlobBackendForTest(fake);
    fake.reads = [];
    const card = await findCard("MC-AAAA-0001");
    assert.equal(card?.campaign, "alpha");
    assert.deepEqual(fake.reads, ["cards/MC-AAAA-0001.json"]);
  });

  it("falls back to campaigns/lookup.json for a legacy card without its own file", async () => {
    const legacy = blobCard("MC-LGCY-0001", "legacy");
    fake.files.set("campaigns/lookup.json", JSON.stringify({ cards: [legacy] }));
    const card = await findCard("MC-LGCY-0001");
    assert.equal(card?.campaign, "legacy");
    assert.deepEqual(fake.reads, ["cards/MC-LGCY-0001.json", "campaigns/lookup.json"]);
  });

  it("re-imports an existing campaign when Blob get() returns a weak ETag", async () => {
    const original = blobCard("MC-AAAA-0001", "alpha");
    await replaceCampaign("Alpha", "alpha", [original]);
    const key = "cards/MC-AAAA-0001.json";
    const strong = fake.etags.get(key);
    assert.ok(strong && !strong.startsWith("W/"));
    weakReads(fake);
    const updated = { ...original, company: "Updated Roofing" };
    await replaceCampaign("Alpha", "alpha", [updated]);
    assert.equal(fake.json<Card>(key)?.company, "Updated Roofing");
    assert.equal((await getCards("alpha"))[0]?.company, "Updated Roofing");
  });

  it("still rejects a weak ETag whose strong value is stale", async () => {
    await replaceCampaign("Alpha", "alpha", [blobCard("MC-AAAA-0001", "alpha")]);
    const key = "cards/MC-AAAA-0001.json";
    const read = fake.read.bind(fake);
    fake.read = async (path: string) => {
      const result = await read(path);
      if (!result?.etag) return result;
      return { ...result, etag: 'W/"stale"' };
    };
    await assert.rejects(
      () => replaceCampaign("Alpha", "alpha", [{ ...blobCard("MC-AAAA-0001", "alpha"), company: "Changed" }]),
      /Card MC-AAAA-0001 is being imported by another campaign\./,
    );
    assert.equal(fake.json<Card>(key)?.company, blobCard("MC-AAAA-0001", "alpha").company);
  });

  it("normalizes only well-formed quoted ETags", () => {
    assert.equal(strongEtag('W/"abc"'), '"abc"');
    assert.equal(strongEtag('"abc"'), '"abc"');
    assert.equal(strongEtag('W/""'), '""');
    assert.equal(strongEtag(undefined), undefined);
    assert.equal(strongEtag(""), undefined);
    // A malformed weak value is unusable, never a bare value or "".
    assert.equal(strongEtag("W/abc"), undefined);
    assert.equal(strongEtag('W/"ab"c"'), undefined);
    assert.equal(strongEtag("W/"), undefined);
    // Anything else is passed through untouched.
    assert.equal(strongEtag("abc"), "abc");
  });

  it("creates new cards with allowOverwrite: false and no ifMatch, even with weak reads", async () => {
    weakReads(fake);
    const own = "MC-AAAA-0001";
    const fresh = "MC-AAAA-0002";
    await replaceCampaign("Alpha", "alpha", [blobCard(own, "alpha")]);
    const strong = fake.etags.get(`cards/${own}.json`);
    fake.writes = [];
    await replaceCampaign("Alpha", "alpha", [{ ...blobCard(own, "alpha"), company: "Changed" }, blobCard(fresh, "alpha")]);
    const cardWrites = fake.writes.filter(({ key }) => key.startsWith("cards/"));
    assert.deepEqual(cardWrites, [
      { key: `cards/${fresh}.json`, options: { allowOverwrite: false } },
      { key: `cards/${own}.json`, options: { allowOverwrite: true, ifMatch: strong } },
    ]);
    assert.ok(!("ifMatch" in cardWrites[0].options));
  });

  it("rejects a re-import when a concurrent write lands between a weak read and the overwrite", async () => {
    weakReads(fake);
    const own = "MC-AAAA-0001";
    const key = `cards/${own}.json`;
    await replaceCampaign("Alpha", "alpha", [{ ...blobCard(own, "alpha"), company: "Original Co" }]);
    const newer: Card = { ...blobCard(own, "alpha"), company: "Newer Co" };
    // Import A has read the card (weak ETag); Import B completes before A's
    // conditional overwrite commits.
    let importB: Promise<void> | null = null;
    fake.beforeWrite = async (path, body) => {
      if (path !== key || (JSON.parse(body) as Card).company !== "A Co" || importB) return;
      importB = replaceCampaign("Alpha", "alpha", [newer]);
      await importB;
    };
    await assert.rejects(
      () => replaceCampaign("Alpha", "alpha", [{ ...blobCard(own, "alpha"), company: "A Co" }]),
      new RegExp(`Card ${own} is being imported by another campaign\\.`),
    );
    fake.beforeWrite = null;
    assert.ok(importB);
    await assert.doesNotReject(importB);
    assert.equal(fake.json<Card>(key)?.company, "Newer Co");
    assert.deepEqual(await getCards("alpha"), [newer]);
  });

  it("restores a compressed (weak ETag) existing card after a manifest failure", async () => {
    weakReads(fake);
    const own = "MC-AAAA-0001";
    const key = `cards/${own}.json`;
    const original: Card = { ...blobCard(own, "alpha"), company: "Original Co" };
    await replaceCampaign("Alpha", "alpha", [original]);
    const originalFile = fake.files.get(key);
    fake.beforeWrite = (path) => {
      if (path === "campaigns/alpha/cards.json") throw new Error("simulated manifest failure");
    };
    await assert.rejects(
      () => replaceCampaign("Alpha", "alpha", [{ ...original, company: "Failed Co" }]),
      /simulated manifest failure/,
    );
    fake.beforeWrite = null;
    assert.equal(fake.files.get(key), originalFile);
    assert.deepEqual(await getCards("alpha"), [original]);
  });

  it("releases a compressed (weak ETag) newly created card with a conditional delete", async () => {
    weakReads(fake);
    const own = "MC-AAAA-0001";
    const fresh = "MC-AAAA-0002";
    await replaceCampaign("Alpha", "alpha", [blobCard(own, "alpha")]);
    let freshEtag: string | undefined;
    fake.beforeWrite = (path) => {
      if (path !== "campaigns/alpha/cards.json") return;
      freshEtag = fake.etags.get(`cards/${fresh}.json`);
      throw new Error("simulated manifest failure");
    };
    await assert.rejects(
      () => replaceCampaign("Alpha", "alpha", [blobCard(own, "alpha"), blobCard(fresh, "alpha")]),
      /simulated manifest failure/,
    );
    fake.beforeWrite = null;
    assert.ok(freshEtag);
    assert.ok(!fake.files.has(`cards/${fresh}.json`));
    assert.deepEqual(fake.dels, [{ keys: [`cards/${fresh}.json`], ifMatch: freshEtag }]);
    assert.equal(fake.json<Card>(`cards/${own}.json`)?.campaign, "alpha");
  });

  it("keeps a newer import's card when it lands between stillOurs() and the rollback delete", async () => {
    weakReads(fake);
    const own = "MC-AAAA-0001";
    const fresh = "MC-AAAA-0002";
    const freshKey = `cards/${fresh}.json`;
    await replaceCampaign("Alpha", "alpha", [blobCard(own, "alpha")]);
    const newer = [
      { ...blobCard(own, "alpha"), company: "Newer Co" },
      { ...blobCard(fresh, "alpha"), company: "Newer Co" },
    ];
    let importB: Promise<void> | null = null;
    let deleteError: unknown;
    fake.beforeWrite = (path, body) => {
      if (path === "campaigns/alpha/cards.json" && body.includes("Failed Co")) {
        throw new Error("simulated manifest failure");
      }
    };
    const del = fake.del.bind(fake);
    fake.del = async (keys, options) => {
      try {
        return await del(keys, options);
      } catch (error) {
        if (keys[0] === freshKey) deleteError = error;
        throw error;
      }
    };
    // Import A's rollback delete: stillOurs() has passed, since the file
    // still holds A's write. Import B re-imports Alpha before the delete runs.
    fake.beforeDel = async (keys, ifMatch) => {
      if (keys[0] !== freshKey || ifMatch === undefined || importB) return;
      assert.equal(fake.json<Card>(freshKey)?.company, "Failed Co");
      assert.equal(fake.etags.get(freshKey), ifMatch);
      importB = replaceCampaign("Alpha", "alpha", newer);
      await importB;
      assert.notEqual(fake.etags.get(freshKey), ifMatch);
    };
    await assert.rejects(
      () =>
        replaceCampaign("Alpha", "alpha", [
          { ...blobCard(own, "alpha"), company: "Failed Co" },
          { ...blobCard(fresh, "alpha"), company: "Failed Co" },
        ]),
      /simulated manifest failure/,
    );
    fake.beforeWrite = null;
    fake.beforeDel = null;
    assert.ok(importB, "Import B ran inside A's rollback delete");
    await assert.doesNotReject(importB);
    // The conditional delete itself rejected A's stale rollback.
    assert.ok(deleteError instanceof BlobPreconditionFailedError);
    assert.equal(fake.json<Card>(freshKey)?.company, "Newer Co");
    assert.equal(fake.json<Card>(`cards/${own}.json`)?.company, "Newer Co");
    assert.deepEqual(await getCards("alpha"), newer);
  });

  it("rejects a stale restore with weak read ETags when a newer import lands after stillOurs()", async () => {
    weakReads(fake);
    const own = "MC-AAAA-0001";
    const key = `cards/${own}.json`;
    const original: Card = { ...blobCard(own, "alpha"), company: "Original Co" };
    await replaceCampaign("Alpha", "alpha", [original]);
    const newer: Card = { ...original, company: "Newer Co" };
    let importB: Promise<void> | null = null;
    let restoreError: unknown;
    const write = fake.write.bind(fake);
    fake.write = async (path, body, options) => {
      try {
        return await write(path, body, options);
      } catch (error) {
        if (path === key && (JSON.parse(body) as Card).company === "Original Co") restoreError = error;
        throw error;
      }
    };
    fake.beforeWrite = async (path, body) => {
      if (path === "campaigns/alpha/cards.json" && body.includes("Failed Co")) {
        throw new Error("simulated manifest failure");
      }
      if (path === key && (JSON.parse(body) as Card).company === "Original Co" && !importB) {
        assert.equal(fake.json<Card>(key)?.company, "Failed Co");
        importB = replaceCampaign("Alpha", "alpha", [newer]);
        await importB;
      }
    };
    await assert.rejects(
      () => replaceCampaign("Alpha", "alpha", [{ ...original, company: "Failed Co" }]),
      /simulated manifest failure/,
    );
    fake.beforeWrite = null;
    assert.ok(importB, "Import B ran inside A's restore write");
    await assert.doesNotReject(importB);
    assert.ok(restoreError instanceof BlobPreconditionFailedError);
    assert.equal(fake.json<Card>(key)?.company, "Newer Co");
    assert.deepEqual(await getCards("alpha"), [newer]);
  });

  for (const [label, etag] of [
    ["no ETag", undefined],
    ["a malformed weak ETag", "W/v1"],
  ] as const) {
    it(`refuses to re-import, writing nothing, when an existing card has ${label}`, async () => {
      const own = "MC-AAAA-0001";
      const fresh = "MC-AAAA-0002";
      const key = `cards/${own}.json`;
      await replaceCampaign("Alpha", "alpha", [blobCard(own, "alpha")]);
      const before = fake.files.get(key);
      const read = fake.read.bind(fake);
      fake.read = async (path: string) => {
        const result = await read(path);
        return result && path === key ? { text: result.text, etag } : result;
      };
      fake.writes = [];
      await assert.rejects(
        () => replaceCampaign("Alpha", "alpha", [{ ...blobCard(own, "alpha"), company: "Changed" }, blobCard(fresh, "alpha")]),
        new RegExp(`Card ${own} has no usable ETag, so it cannot be replaced safely\\.`),
      );
      assert.deepEqual(fake.writes, []);
      assert.deepEqual(fake.dels, []);
      assert.equal(fake.files.get(key), before);
      assert.ok(!fake.files.has(`cards/${fresh}.json`));
    });
  }

  it("never rolls back unconditionally when a card write reported no ETag", async () => {
    const own = "MC-AAAA-0001";
    const fresh = "MC-AAAA-0002";
    await replaceCampaign("Alpha", "alpha", [{ ...blobCard(own, "alpha"), company: "Original Co" }]);
    fake.omitWriteEtag = (key) => key.startsWith("cards/");
    fake.beforeWrite = (path) => {
      if (path === "campaigns/alpha/cards.json") throw new Error("simulated manifest failure");
    };
    fake.writes = [];
    await assert.rejects(
      () =>
        replaceCampaign("Alpha", "alpha", [
          { ...blobCard(own, "alpha"), company: "Failed Co" },
          { ...blobCard(fresh, "alpha"), company: "Failed Co" },
        ]),
      /simulated manifest failure/,
    );
    fake.beforeWrite = null;
    fake.omitWriteEtag = null;
    // Ownership of the written files cannot be proven, so the rollback
    // neither deletes nor restores them; it leaves them as written.
    assert.deepEqual(fake.dels, []);
    assert.deepEqual(
      fake.writes.map(({ key }) => key),
      [`cards/${fresh}.json`, `cards/${own}.json`, "campaigns/alpha/cards.json"],
    );
    assert.equal(fake.json<Card>(`cards/${own}.json`)?.company, "Failed Co");
    assert.equal(fake.json<Card>(`cards/${fresh}.json`)?.company, "Failed Co");
  });

  it("deletes stale card files when a campaign is re-imported", async () => {
    await replaceCampaign("Alpha", "alpha", [blobCard("MC-AAAA-0001", "alpha"), blobCard("MC-AAAA-0002", "alpha")]);
    assert.ok(fake.files.has("cards/MC-AAAA-0002.json"));
    await replaceCampaign("Alpha", "alpha", [blobCard("MC-AAAA-0001", "alpha")]);
    assert.ok(fake.files.has("cards/MC-AAAA-0001.json"));
    assert.ok(!fake.files.has("cards/MC-AAAA-0002.json"));
    assert.equal(await findCard("MC-AAAA-0002"), null);
    const lookup = fake.json<{ cards: Card[] }>("campaigns/lookup.json");
    assert.deepEqual(lookup?.cards.map((card) => card.cardId), ["MC-AAAA-0001"]);
  });

  it("keeps the previous manifest when stale deletion fails, so a retry deletes every stale card", async () => {
    const ids = ["MC-AAAA-0001", "MC-AAAA-0002", "MC-AAAA-0003"];
    await replaceCampaign("Alpha", "alpha", ids.map((cardId) => blobCard(cardId, "alpha")));
    const next = [blobCard("MC-AAAA-0001", "alpha")];
    fake.failDelAfter = 1;
    await assert.rejects(() => replaceCampaign("Alpha", "alpha", next), /simulated del failure/);
    // One stale file went, one is left, and the manifest still lists all three.
    assert.equal(ids.filter((cardId) => fake.files.has(`cards/${cardId}.json`)).length, 2);
    assert.deepEqual(fake.json<Card[]>("campaigns/alpha/cards.json")?.map((card) => card.cardId), ids);
    await replaceCampaign("Alpha", "alpha", next);
    assert.ok(fake.files.has("cards/MC-AAAA-0001.json"));
    assert.ok(!fake.files.has("cards/MC-AAAA-0002.json"));
    assert.ok(!fake.files.has("cards/MC-AAAA-0003.json"));
    assert.deepEqual((await getCards("alpha")).map((card) => card.cardId), ["MC-AAAA-0001"]);
  });

  it("rejects a card id that already belongs to another campaign without touching it", async () => {
    await replaceCampaign("Alpha", "alpha", [blobCard("MC-AAAA-0001", "alpha")]);
    const before = fake.files.get("cards/MC-AAAA-0001.json");
    await assert.rejects(
      () => replaceCampaign("Beta", "beta", [blobCard("MC-BBBB-0001", "beta"), blobCard("MC-AAAA-0001", "beta")]),
      /^Error: Card MC-AAAA-0001 already belongs to campaign alpha\.$/,
    );
    assert.equal(fake.files.get("cards/MC-AAAA-0001.json"), before);
    assert.ok(!fake.files.has("cards/MC-BBBB-0001.json"));
    assert.ok(!fake.files.has("campaigns/beta/cards.json"));
    assert.equal((await findCard("MC-AAAA-0001"))?.campaign, "alpha");
  });

  it("lets only one of two concurrent imports claim a shared card id", async () => {
    fake.yieldBeforeWrite = true;
    const shared = "MC-SHRD-0001";
    const results = await Promise.allSettled([
      replaceCampaign("Alpha", "alpha", [blobCard("MC-AAAA-0001", "alpha"), blobCard(shared, "alpha")]),
      replaceCampaign("Beta", "beta", [blobCard("MC-BBBB-0001", "beta"), blobCard(shared, "beta")]),
    ]);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    const winner = results[0].status === "fulfilled" ? "alpha" : "beta";
    const loser = winner === "alpha" ? "beta" : "alpha";
    const loserOwn = loser === "alpha" ? "MC-AAAA-0001" : "MC-BBBB-0001";
    const winnerOwn = winner === "alpha" ? "MC-AAAA-0001" : "MC-BBBB-0001";
    assert.match(
      String(rejected[0].reason),
      new RegExp(`Card ${shared} (is being imported by another campaign|already belongs to campaign ${winner})\\.`),
    );
    assert.equal(fake.json<Card>(`cards/${shared}.json`)?.campaign, winner);
    assert.ok(fake.files.has(`cards/${winnerOwn}.json`));
    // The loser leaves no orphaned card file and no manifest.
    assert.ok(!fake.files.has(`cards/${loserOwn}.json`));
    assert.ok(!fake.files.has(`campaigns/${loser}/cards.json`));
    for (const key of fake.files.keys()) {
      if (key.startsWith("cards/")) assert.notEqual(fake.json<Card>(key)?.campaign, loser, key);
    }
    assert.equal((await findCard(shared))?.campaign, winner);
  });

  it("leaves an existing card untouched when a concurrent import wins a new shared card", async () => {
    const own = "MC-AAAA-0001";
    const shared = "MC-SHRD-0002";
    const original: Card = { ...blobCard(own, "alpha"), company: "Original Co", findingHeadline: "Original Co wasn't mentioned." };
    await replaceCampaign("Alpha", "alpha", [original]);
    const originalFile = fake.files.get(`cards/${own}.json`);
    const updated: Card = { ...original, company: "Updated Co", findingHeadline: "Updated Co was mentioned first." };
    // Alpha has read the shared card as unclaimed; Beta claims it before Alpha's write commits.
    let beta: Promise<void> | null = null;
    fake.beforeWrite = (key, body) => {
      if (key !== `cards/${shared}.json` || (JSON.parse(body) as Card).campaign !== "alpha") return;
      beta ??= replaceCampaign("Beta", "beta", [blobCard(shared, "beta")]);
      return beta;
    };
    const alpha = replaceCampaign("Alpha", "alpha", [updated, blobCard(shared, "alpha")]);
    const results = await Promise.allSettled([alpha, (async () => { await alpha.catch(() => undefined); await beta; })()]);
    fake.beforeWrite = null;
    assert.equal(results[0].status, "rejected");
    assert.match(String((results[0] as PromiseRejectedResult).reason), new RegExp(`Card ${shared} is being imported by another campaign\\.`));
    assert.equal(results[1].status, "fulfilled");
    assert.equal(fake.json<Card>(`cards/${shared}.json`)?.campaign, "beta");
    // Alpha's manifest and card file both keep the original contents.
    assert.deepEqual(await getCards("alpha"), [original]);
    assert.equal(fake.files.get(`cards/${own}.json`), originalFile);
    setBlobBackendForTest(fake);
    const found = await findCard(own);
    assert.equal(found?.company, "Original Co");
    assert.equal(found?.findingHeadline, "Original Co wasn't mentioned.");
    assert.deepEqual(found, original);
  });

  it("never reverts a newer re-import when a failed import rolls back an overwritten card", async () => {
    const own = "MC-AAAA-0001";
    const original: Card = { ...blobCard(own, "alpha"), company: "Original Co" };
    await replaceCampaign("Alpha", "alpha", [original]);
    const failed: Card = { ...original, company: "Failed Co" };
    const newer: Card = { ...original, company: "Newer Co" };
    // Import A has overwritten the card; Import B re-imports Alpha in full
    // before A's manifest write, which then fails.
    let importB: Promise<void> | null = null;
    fake.beforeWrite = async (key, body) => {
      if (key !== "campaigns/alpha/cards.json" || !body.includes("Failed Co")) return;
      assert.equal(fake.json<Card>(`cards/${own}.json`)?.company, "Failed Co");
      importB ??= replaceCampaign("Alpha", "alpha", [newer]);
      await importB;
      throw new Error("simulated manifest failure");
    };
    const importA = replaceCampaign("Alpha", "alpha", [failed]);
    await assert.rejects(importA, /simulated manifest failure/);
    fake.beforeWrite = null;
    assert.ok(importB);
    await assert.doesNotReject(importB);
    // Neither the manifest nor the card file is reverted to "Original Co".
    assert.deepEqual(await getCards("alpha"), [newer]);
    assert.equal(fake.json<Card>(`cards/${own}.json`)?.company, "Newer Co");
    setBlobBackendForTest(fake);
    const found = await findCard(own);
    assert.equal(found?.company, "Newer Co");
    assert.deepEqual(found, newer);
  });

  it("rejects a stale restore with ifMatch when a newer import lands after stillOurs()", async () => {
    const own = "MC-AAAA-0001";
    const key = `cards/${own}.json`;
    const original: Card = { ...blobCard(own, "alpha"), company: "Original Co" };
    await replaceCampaign("Alpha", "alpha", [original]);
    const failed: Card = { ...original, company: "Failed Co" };
    const newer: Card = { ...original, company: "Newer Co" };
    // Record every restore write's options and outcome, so the test can show
    // the conditional write itself (not stillOurs) rejected the restore.
    const restores: { ifMatch: string | undefined; error: unknown }[] = [];
    const write = fake.write.bind(fake);
    fake.write = async (path, body, options) => {
      const isRestore = path === key && (JSON.parse(body) as Card).company === "Original Co";
      try {
        return await write(path, body, options);
      } catch (error) {
        if (isRestore) restores.push({ ifMatch: options.ifMatch, error });
        throw error;
      }
    };
    let failedEtag: string | undefined;
    let importB: Promise<void> | null = null;
    fake.beforeWrite = async (path, body) => {
      // Import A's manifest write fails, so A rolls back the card it overwrote.
      if (path === "campaigns/alpha/cards.json" && body.includes("Failed Co")) {
        failedEtag = fake.etags.get(key);
        throw new Error("simulated manifest failure");
      }
      // A's restore write: stillOurs() has already passed, since the file
      // still holds A's write. Import B completes before the restore commits.
      if (path === key && (JSON.parse(body) as Card).company === "Original Co" && !importB) {
        assert.equal(fake.json<Card>(key)?.company, "Failed Co");
        assert.equal(fake.etags.get(key), failedEtag);
        importB = replaceCampaign("Alpha", "alpha", [newer]);
        await importB;
        assert.equal(fake.json<Card>(key)?.company, "Newer Co");
        assert.notEqual(fake.etags.get(key), failedEtag);
      }
    };
    const importA = replaceCampaign("Alpha", "alpha", [failed]);
    await assert.rejects(importA, /simulated manifest failure/);
    fake.beforeWrite = null;
    assert.ok(importB, "Import B ran inside A's restore write");
    await assert.doesNotReject(importB);
    // Exactly one restore was attempted, conditional on A's ETag, and the
    // fake's ifMatch check rejected it.
    assert.equal(restores.length, 1);
    assert.ok(failedEtag);
    assert.equal(restores[0].ifMatch, failedEtag);
    assert.ok(restores[0].error instanceof BlobPreconditionFailedError);
    // Import B's "Newer Co" card survives in the card file and the manifest.
    assert.equal(fake.json<Card>(key)?.company, "Newer Co");
    assert.deepEqual(await getCards("alpha"), [newer]);
    setBlobBackendForTest(fake);
    const found = await findCard(own);
    assert.equal(found?.company, "Newer Co");
    assert.deepEqual(found, newer);
  });

  it("prefixes every Blob path on Preview", async () => {
    process.env.VERCEL_ENV = "preview";
    process.env.BLOB_PREFIX = "pr-42";
    const card = blobCard("MC-PREV-0001", "alpha");
    await replaceCampaign("Alpha", "alpha", [card]);
    setBlobBackendForTest(fake);
    assert.equal((await findCard("MC-PREV-0001"))?.cardId, "MC-PREV-0001");
    await recordEvent(card, "visit");
    assert.equal((await listEvents("alpha")).length, 1);
    await toggleStatus("alpha", "MC-PREV-0001", "meetingBooked");
    await setMailing("alpha", true);
    for (const dir of ["cards/", "campaigns/", "events/", "status/"]) {
      assert.ok([...fake.files.keys()].some((key) => key.startsWith(`pr-42/${dir}`)), dir);
    }
    assert.ok(fake.touched.length > 0);
    for (const key of fake.touched) assert.match(key, /^pr-42\//);
  });
});

describe("in-memory store card ownership", () => {
  it("rejects a card id that already belongs to another campaign", async () => {
    const saved = process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    try {
      await replaceCampaign("Mem One", "mem-one", [blobCard("MC-MEM1-0001", "mem-one")]);
      await assert.rejects(
        () => replaceCampaign("Mem Two", "mem-two", [blobCard("MC-MEM1-0001", "mem-two")]),
        /Card MC-MEM1-0001 already belongs to campaign mem-one/,
      );
      assert.equal((await findCard("MC-MEM1-0001"))?.campaign, "mem-one");
      assert.deepEqual(await getCards("mem-two"), []);
    } finally {
      if (saved !== undefined) process.env.BLOB_READ_WRITE_TOKEN = saved;
    }
  });

  it("lets only one of two concurrent imports claim a shared card id", async () => {
    const saved = process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    try {
      const shared = "MC-MEMC-0001";
      const results = await Promise.allSettled([
        replaceCampaign("Mem A", "mem-a", [blobCard(shared, "mem-a")]),
        replaceCampaign("Mem B", "mem-b", [blobCard(shared, "mem-b")]),
      ]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
      assert.equal(rejected.length, 1);
      const winner = results[0].status === "fulfilled" ? "mem-a" : "mem-b";
      const loser = winner === "mem-a" ? "mem-b" : "mem-a";
      assert.equal(String(rejected[0].reason), `Error: Card ${shared} already belongs to campaign ${winner}.`);
      assert.equal((await findCard(shared))?.campaign, winner);
      assert.equal((await getCards(winner)).length, 1);
      assert.deepEqual(await getCards(loser), []);
    } finally {
      if (saved !== undefined) process.env.BLOB_READ_WRITE_TOKEN = saved;
    }
  });
});
