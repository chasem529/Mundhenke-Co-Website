import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, describe, it } from "node:test";
import { getViteConfig } from "astro/config";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { BUSINESS_TYPES, TRADES } from "../src/data/site.ts";
import { CARD_TRADES, checkForm, formTrade, type Card } from "../src/lib/cards.ts";
import { FIXTURE_CARDS } from "../src/data/fixture-cards.ts";

/*
 * Renders the real /check page and VisibilityForm with the Astro Container API.
 * Vite is Astro's own dependency (not a direct one of this package), so it is
 * resolved from Astro's install.
 */

const ROOFING = FIXTURE_CARDS.find((card) => card.trade === "roofing")!;
const TEST_CAMPAIGN = "check-form-test";

function testCard(cardId: string, trade: string): Card {
  return { ...ROOFING, cardId, campaign: TEST_CAMPAIGN, company: `Test ${trade} Co`, trade };
}

const CARDS = {
  dentist: testCard("MC-TEST-D001", "dentist"),
  medSpa: testCard("MC-TEST-D002", "med spa"),
  septic: testCard("MC-TEST-D003", "septic"),
  flooring: testCard("MC-TEST-D004", "flooring"),
  unknownTrade: testCard("MC-TEST-D005", "blacksmith"),
};

type ViteServer = { ssrLoadModule(id: string): Promise<Record<string, any>>; close(): Promise<void> };
let vite: ViteServer;
let container: Awaited<ReturnType<typeof AstroContainer.create>>;
let checkPage: unknown;
let visibilityForm: unknown;

before(async () => {
  delete process.env.BLOB_READ_WRITE_TOKEN;
  const astroRequire = createRequire(createRequire(import.meta.url).resolve("astro/package.json"));
  const { createServer } = await import(pathToFileURL(astroRequire.resolve("vite")).href);
  const config = await (getViteConfig({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    logLevel: "silent",
    cacheDir: join(tmpdir(), "mundhenke-check-form-test-vite"),
  }) as (env: { command: string; mode: string }) => Promise<Record<string, unknown>>)({ command: "serve", mode: "test" });
  vite = await createServer({ ...config, configFile: false });
  // Same module instance check.astro uses, so the cards are visible to findCard().
  const store = await vite.ssrLoadModule("/src/lib/store.ts");
  await store.replaceCampaign("Check form test", TEST_CAMPAIGN, Object.values(CARDS));
  checkPage = (await vite.ssrLoadModule("/src/pages/check.astro")).default;
  visibilityForm = (await vite.ssrLoadModule("/src/components/VisibilityForm.astro")).default;
  container = await AstroContainer.create({ astroConfig: { site: "https://mundhenke.co", trailingSlash: "never" } });
});

after(async () => {
  await vite?.close();
});

async function renderCheck(search = ""): Promise<string> {
  return container.renderToString(checkPage as never, {
    request: new Request(`https://mundhenke.co/check${search}`),
  });
}

type ParsedForm = { label: string; placeholder: string; options: string[]; selected: string[]; requiredMessage: boolean };

function parseForm(html: string): ParsedForm {
  const label = html.match(/<label for="check-trade">([^<]*)<\/label>/)?.[1];
  const select = html.match(/<select id="check-trade"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(label !== undefined && select, "the page renders the check form's type select");
  const options = [...select[1]!.matchAll(/<option value="([^"]*)"([^>]*)>([^<]*)<\/option>/g)];
  assert.equal(options[0]![1], "", "first option is the placeholder");
  return {
    label,
    placeholder: options[0]![3]!,
    options: options.slice(1).map((option) => option[1]!),
    selected: options.filter((option) => /\bselected\b/.test(option[2]!)).map((option) => option[1]!),
    requiredMessage: /data-required-message/.test(select[0]!.split(">")[0]!),
  };
}

function assertStandard(form: ParsedForm, selected: string[]): void {
  assert.equal(form.label, "Trade");
  assert.equal(form.placeholder, "Choose a trade");
  assert.deepEqual(form.options, [...TRADES]);
  assert.equal(form.options.length, 12);
  assert.equal(form.requiredMessage, false);
  assert.deepEqual(form.selected, selected);
}

function assertExpanded(form: ParsedForm, selected: string): void {
  assert.equal(form.label, "Type of Business");
  assert.equal(form.placeholder, "Choose a type of business");
  assert.deepEqual(form.options, [...BUSINESS_TYPES]);
  assert.equal(form.options.length, 23);
  assert.equal(form.requiredMessage, true);
  assert.deepEqual(form.selected, [selected]);
}

describe("checkForm()", () => {
  it("keeps the standard form without a card", () => {
    assert.deepEqual(checkForm(null), { trade: "", expanded: false });
    assert.deepEqual(checkForm(undefined), { trade: "", expanded: false });
  });

  it("keeps the standard form for an unrecognized card trade", () => {
    assert.deepEqual(checkForm({ trade: "blacksmith" }), { trade: "", expanded: false });
  });

  it("keeps the standard form for septic and flooring (Other home service)", () => {
    assert.deepEqual(checkForm({ trade: "septic" }), { trade: "Other home service", expanded: false });
    assert.deepEqual(checkForm({ trade: "flooring" }), { trade: "Other home service", expanded: false });
  });

  it("expands only when the mapped trade is outside TRADES", () => {
    for (const trade of CARD_TRADES) {
      const mapped = formTrade(trade);
      const inTrades = (TRADES as readonly string[]).includes(mapped);
      assert.deepEqual(checkForm({ trade }), { trade: mapped, expanded: !inTrades }, trade);
      const list: readonly string[] = inTrades ? TRADES : BUSINESS_TYPES;
      assert.ok(list.includes(mapped), `${trade} pre-fills from the list it renders`);
    }
    assert.deepEqual(checkForm({ trade: "Dentist" }), { trade: "Dentist", expanded: true });
  });
});

describe("/check form (rendered)", () => {
  it("(a) plain /check renders main's standard Trade form", async () => {
    const html = await renderCheck();
    assertStandard(parseForm(html), []);
    assert.doesNotMatch(html, /Type of Business|Choose a type of business/);
  });

  for (const code of ["INVALID", "MC-ZZZZ-9999", "mc-0015", ""]) {
    it(`(a) unknown code ${JSON.stringify(code)} renders the standard Trade form`, async () => {
      const html = await renderCheck(`?c=${encodeURIComponent(code)}`);
      assertStandard(parseForm(html), []);
      assert.doesNotMatch(html, /Type of Business|postcard-reference/);
    });
  }

  it("(b) a card with a trade in TRADES renders the standard form, pre-filled", async () => {
    const html = await renderCheck(`?c=${ROOFING.cardId}`);
    assert.match(html, /From Your Card/);
    assertStandard(parseForm(html), ["Roofing"]);
    assert.doesNotMatch(html, /Type of Business/);
  });

  for (const card of [CARDS.septic, CARDS.flooring]) {
    it(`(b) a ${card.trade} card renders the standard form with Other home service`, async () => {
      const html = await renderCheck(`?c=${card.cardId}`);
      assert.match(html, /From Your Card/);
      assertStandard(parseForm(html), ["Other home service"]);
    });
  }

  it("(b) a card with an unrecognized trade keeps the standard form, unselected", async () => {
    const html = await renderCheck(`?c=${CARDS.unknownTrade.cardId}`);
    assert.match(html, /From Your Card/);
    assertStandard(parseForm(html), []);
  });

  it("(c) a dentist card renders the expanded form with Dentist pre-filled", async () => {
    const html = await renderCheck(`?c=${CARDS.dentist.cardId}`);
    assert.match(html, /From Your Card/);
    assertExpanded(parseForm(html), "Dentist");
  });

  it("(c) a med spa card renders the expanded form with Med spa pre-filled", async () => {
    const html = await renderCheck(`?c=${CARDS.medSpa.cardId.toLowerCase()}`);
    assertExpanded(parseForm(html), "Med spa");
  });

  it("shows the postcard reference only on a known card", async () => {
    assert.match(
      await renderCheck(`?c=${ROOFING.cardId}`),
      new RegExp(`<p class="source postcard-reference">Postcard Reference: ${ROOFING.cardId}</p>`),
    );
    assert.doesNotMatch(await renderCheck("?c=MC-ZZZZ-9999"), /Postcard Reference/);
  });
});

describe("VisibilityForm (rendered)", () => {
  it("defaults to the standard Trade form", async () => {
    assertStandard(parseForm(await container.renderToString(visibilityForm as never, { props: {} })), []);
  });

  it("expanded pre-fills a BUSINESS_TYPES value", async () => {
    const html = await container.renderToString(visibilityForm as never, { props: { expanded: true, trade: "Dentist" } });
    assertExpanded(parseForm(html), "Dentist");
  });
});
