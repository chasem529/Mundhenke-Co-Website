import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import { applyAttribution, captureAttribution } from "../src/scripts/attribution.ts";
import { normalizeCardId, postcardReference } from "../src/lib/cards.ts";
import { findCard } from "../src/lib/store.ts";
import { FIXTURE_CARDS } from "../src/data/fixture-cards.ts";

const STORAGE_KEY = "mundhenke.attribution";
const KNOWN = FIXTURE_CARDS[0]!.cardId;
const PREVIOUS = FIXTURE_CARDS[1]!.cardId;
const checkPage = readFileSync(new URL("../src/pages/check.astro", import.meta.url), "utf8");

/** Same lookup check.astro does before it renders the reference line. */
async function referenceFor(raw: string | null): Promise<string | null> {
  const cardId = normalizeCardId(raw);
  const card = cardId ? await findCard(cardId) : null;
  return postcardReference(card);
}

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
}

class FakeInput {
  value = "";
}

/** A note element that would be revealed if any script still wrote to it. */
const note = { hidden: true, textContent: "" };
const GLOBALS = ["window", "document", "localStorage", "sessionStorage", "HTMLInputElement", "HTMLElement"] as const;
let saved: Record<string, PropertyDescriptor | undefined> = {};

function setGlobal(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

function visit(search: string, pathname = "/check"): void {
  setGlobal("window", { location: { search, pathname } });
}

function stored(): Record<string, string> {
  return JSON.parse((globalThis as unknown as { localStorage: MemoryStorage }).localStorage.getItem(STORAGE_KEY) ?? "{}");
}

beforeEach(() => {
  saved = {};
  for (const name of GLOBALS) saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  delete process.env.BLOB_READ_WRITE_TOKEN;
  note.hidden = true;
  note.textContent = "";
  setGlobal("localStorage", new MemoryStorage());
  setGlobal("sessionStorage", new MemoryStorage());
  setGlobal("HTMLInputElement", FakeInput);
  setGlobal("HTMLElement", Object);
  setGlobal("document", { getElementById: (id: string) => (id === "postcard-note" ? note : null) });
});

afterEach(() => {
  for (const name of GLOBALS) {
    const descriptor = saved[name];
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete (globalThis as Record<string, unknown>)[name];
  }
});

describe("postcard reference display", () => {
  it("shows the verified card id on a known-card page", async () => {
    assert.equal(await referenceFor(KNOWN), `Postcard Reference: ${KNOWN}`);
    assert.equal(await referenceFor(KNOWN.toLowerCase()), `Postcard Reference: ${KNOWN}`);
  });

  it("hides the line for unknown, malformed, and missing codes", async () => {
    assert.equal(await referenceFor("INVALID"), null);
    assert.equal(await referenceFor("MC-ZZZZ-9999"), null, "well-formed but nonexistent");
    assert.equal(await referenceFor("mc-0015"), null);
    assert.equal(await referenceFor(null), null);
    assert.equal(await referenceFor(""), null);
    assert.equal(postcardReference(null), null);
    assert.equal(postcardReference({ cardId: "  " }), null);
  });

  it("renders the line only in the known-card branch of /check", () => {
    const [known, generic] = checkPage.split(/\)\s*:\s*\(/, 2);
    assert.ok(known && generic, "check.astro still has a known-card / generic split");
    assert.match(
      known,
      /\{reference \? <p class="source postcard-reference">\{reference\}<\/p> : null\}/,
      "the known-card section renders {reference} itself, not just the helper import",
    );
    assert.doesNotMatch(generic.split("{card &&")[0]!, /Postcard Reference|reference|postcard-note/);
    assert.doesNotMatch(checkPage, /postcard-note/);
  });

  it("a stored previous code does not reveal a reference on an unknown page", async () => {
    visit(`?c=${PREVIOUS}`);
    captureAttribution();
    visit("?c=INVALID");
    const attribution = captureAttribution();
    assert.equal(attribution.postcard_code, PREVIOUS, "first touch is kept");
    assert.equal(note.hidden, true);
    assert.equal(note.textContent, "");
    assert.equal(await referenceFor("INVALID"), null);
  });

  it("a known page shows its own code, not the stored first-touch code", async () => {
    visit(`?c=${PREVIOUS}`);
    captureAttribution();
    visit(`?c=${KNOWN}`);
    captureAttribution();
    assert.equal(note.textContent, "");
    assert.equal(await referenceFor(KNOWN), `Postcard Reference: ${KNOWN}`);
  });
});

describe("attribution still captures unknown codes", () => {
  it("stores an unknown code first-touch and fills the lead form", () => {
    visit("?c=invalid&utm_source=postcard");
    const attribution = captureAttribution();
    assert.equal(attribution.postcard_code, "INVALID");
    assert.equal(stored().postcard_code, "INVALID");
    assert.equal(stored().utm_source, "postcard");
    assert.equal(stored().landing_path, "/check?c=invalid&utm_source=postcard");

    visit("?c=MC-ZZZZ-9999");
    assert.equal(captureAttribution().postcard_code, "INVALID", "later code does not replace first touch");

    const inputs: Record<string, FakeInput> = {
      postcard_code: new FakeInput(),
      utm_source: new FakeInput(),
      landing_path: new FakeInput(),
    };
    const form = { elements: { namedItem: (name: string) => inputs[name] ?? null } };
    applyAttribution(form as unknown as HTMLFormElement);
    assert.equal(inputs.postcard_code!.value, "INVALID");
    assert.equal(inputs.utm_source!.value, "postcard");
    assert.equal(inputs.landing_path!.value, "/check?c=invalid&utm_source=postcard");
    assert.equal(note.hidden, true);
  });

  it("stores a well-formed nonexistent code when nothing was saved before", () => {
    visit("?c=MC-ZZZZ-9999");
    assert.equal(captureAttribution().postcard_code, "MC-ZZZZ-9999");
    assert.equal(stored().postcard_code, "MC-ZZZZ-9999");
  });
});
