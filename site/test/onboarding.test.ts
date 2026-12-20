import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { POST } from "../src/pages/api/onboarding.ts";

const RESEND = "https://api.resend.com/emails";

type Sent = { url: string; init: RequestInit | undefined };

let sent: Sent[] = [];
const originalFetch = globalThis.fetch;
let ipCounter = 40;

function installFetch(
  status = 200,
  body: unknown = { id: "email_test" },
  laterStatuses: number[] = [],
): void {
  sent = [];
  const statuses = [status, ...laterStatuses];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (url !== RESEND) throw new Error(`Refusing unexpected fetch ${url}`);
    sent.push({ url, init });
    const next = statuses[Math.min(sent.length - 1, statuses.length - 1)] ?? 200;
    return new Response(JSON.stringify(body), {
      status: next,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

function nextIp(): string {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

function intake(
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    business: "Acme Roofing",
    name: "Pat Example",
    email: "pat@example.com",
    phone: "217-555-0100",
    website: "acme.example",
    address: "100 Main Street, Springfield, IL",
    hours: "Mon-Fri 8-5",
    serviceArea: "Springfield and Sangamon County",
    services: "Roof replacement, storm repair, gutter install",
    idealCustomer: "Homeowners who need a full roof replacement",
    competitors: "Northside Roofing, Capital City Exteriors, Oak Ridge Roofing",
    differentiators: "Family owned for 18 years. Licensed and insured.",
    platform: "WordPress",
    accessPreference: "invite",
    gbpStatus: "have",
    page: "/onboarding",
    ...extra,
  };
}

function call(request: Request): Promise<Response> {
  return POST({ request } as Parameters<typeof POST>[0]);
}

function postJson(
  body: unknown,
  headers: Record<string, string> = {},
  url = "https://mundhenke.co/api/onboarding",
): Promise<Response> {
  const forwarded = headers["x-forwarded-for"] ?? nextIp();
  return call(
    new Request(url, {
      method: "POST",
      headers: {
        Origin: new URL(url).origin,
        "Content-Type": "application/json",
        "x-forwarded-for": forwarded,
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function resendBody(index = 0): {
  from: string;
  to: string[];
  reply_to: string;
  subject: string;
  text: string;
  html: string;
} {
  const init = sent[index]?.init;
  const header = new Headers(init?.headers);
  assert.equal(header.get("authorization"), "Bearer test-resend-key");
  assert.equal(sent[index]?.url, RESEND);
  return JSON.parse(String(init?.body));
}

beforeEach(() => {
  installFetch();
  delete process.env.RESEND_API_KEY;
  delete process.env.LEAD_FROM_EMAIL;
  delete process.env.LEAD_TO_EMAIL;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("POST /api/onboarding", { concurrency: false }, () => {
  it("emails a structured onboarding note through Resend and does not call another host", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      intake({
        business: "A & B <script>",
        socialFacebook: "facebook.com/acmeroof",
        assetsUrl: "https://drive.example/folder",
        notes: "Cite the 24-hour tarp service.",
        password: "should-never-be-collected",
      }),
    );
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.deepEqual(payload, { ok: true });
    assert.equal(sent.length, 2);
    const mail = resendBody();
    assert.equal(mail.from, "MundhenkeCo <leads@mundhenke.co>");
    assert.deepEqual(mail.to, ["chase@mundhenke.co"]);
    assert.equal(mail.reply_to, "pat@example.com");
    assert.equal(mail.subject, "New Client Onboarding: A & B <script>");
    assert.match(mail.text, /Business basics/);
    assert.match(mail.text, /Business: A & B <script>/);
    assert.match(mail.text, /Primary contact: Pat Example/);
    assert.match(mail.text, /Email: pat@example.com/);
    assert.match(mail.text, /Phone: 217-555-0100/);
    assert.match(mail.text, /Website: acme.example/);
    assert.match(mail.text, /Street address: 100 Main Street, Springfield, IL/);
    assert.match(mail.text, /Hours: Mon-Fri 8-5/);
    assert.match(mail.text, /Cities \/ counties served: Springfield and Sangamon County/);
    assert.match(mail.text, /Services and positioning/);
    assert.match(mail.text, /High-value services: Roof replacement/);
    assert.match(mail.text, /Access and profiles/);
    assert.match(mail.text, /Website platform: WordPress/);
    assert.match(mail.text, /I'll invite chase@mundhenke.co as editor\/admin/);
    assert.match(mail.text, /Google Business Profile: I have a Google Business Profile/);
    assert.match(mail.text, /Facebook: facebook.com\/acmeroof/);
    assert.match(mail.text, /Notes and assets/);
    assert.match(mail.text, /Logo and photos: https:\/\/drive.example\/folder/);
    assert.match(mail.text, /Notes: Cite the 24-hour tarp service./);
    assert.equal(mail.text.includes("should-never-be-collected"), false);
    assert.match(mail.html, /A &amp; B &lt;script&gt;/);
    assert.equal(mail.html.includes("<script>"), false);
    assert.equal(JSON.stringify(payload).includes("test-resend-key"), false);
    const welcome = resendBody(1);
    assert.equal(welcome.from, "mundhenke co <chase@mundhenke.co>");
    assert.deepEqual(welcome.to, ["pat@example.com"]);
    assert.equal(welcome.reply_to, "chase@mundhenke.co");
    assert.equal(
      welcome.subject,
      "Welcome to mundhenke co — we received your onboarding info",
    );
    assert.match(welcome.text, /A & B <script>/);
    assert.match(welcome.html, /A &amp; B &lt;script&gt;/);
    assert.equal(welcome.html.includes("<script>"), false);
  });

  it("sends the client welcome email after the internal summary", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ business: "A & B <script>" }));
    assert.equal(response.status, 200);
    assert.equal(sent.length, 2);
    const internal = resendBody(0);
    const welcome = resendBody(1);
    assert.deepEqual(internal.to, ["chase@mundhenke.co"]);
    assert.equal(internal.subject, "New Client Onboarding: A & B <script>");
    assert.equal(welcome.from, "mundhenke co <chase@mundhenke.co>");
    assert.deepEqual(welcome.to, ["pat@example.com"]);
    assert.equal(welcome.reply_to, "chase@mundhenke.co");
    assert.equal(
      welcome.subject,
      "Welcome to mundhenke co — we received your onboarding info",
    );
    assert.match(welcome.text, /Hi Pat Example/);
    assert.match(welcome.text, /onboarding details for A & B <script>/);
    assert.match(welcome.text, /baseline AI visibility audit within 48 hours/);
    assert.match(welcome.text, /kickoff plan and start the first optimizations/);
    assert.match(welcome.text, /first monthly AI visibility report/);
    assert.match(welcome.text, /People and access/);
    assert.match(welcome.text, /chase@mundhenke\.co/);
    assert.match(welcome.html, /A &amp; B &lt;script&gt;/);
    assert.equal(welcome.html.includes("A & B <script>"), false);
    assert.match(welcome.html, /baseline AI visibility audit within 48 hours/);
    assert.match(welcome.html, /People and access/);
  });

  it("still succeeds when the welcome email fails after the internal summary", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    installFetch(200, { id: "email_test" }, [422]);
    const errors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args.map(String).join(" "));
    };
    try {
      const response = await postJson(intake());
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true });
      assert.equal(sent.length, 2);
      assert.deepEqual(resendBody(0).to, ["chase@mundhenke.co"]);
      assert.deepEqual(resendBody(1).to, ["pat@example.com"]);
      assert.match(errors.join("\n"), /welcome email was not sent/i);
      assert.equal(errors.join("\n").includes("test-resend-key"), false);
    } finally {
      console.error = originalError;
    }
  });

  it("strips newlines and control characters from the subject", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      intake({ business: "Acme\r\nBcc: evil@example.com\u0007 Roofing" }),
    );
    assert.equal(response.status, 200);
    const mail = resendBody();
    assert.equal(mail.subject.includes("\n"), false);
    assert.equal(mail.subject.includes("\r"), false);
    assert.equal(mail.subject.includes("\u0007"), false);
    assert.match(mail.subject, /^New Client Onboarding: /);
    assert.match(mail.subject, /Acme/);
    assert.match(mail.subject, /Roofing/);
  });

  it("includes web contact fields only when coordinating with a web person", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      intake({
        accessPreference: "web-person",
        webContactName: "Alex Webmaster",
        webContactEmail: "alex@example.com",
      }),
    );
    assert.equal(response.status, 200);
    const mail = resendBody();
    assert.match(mail.text, /Coordinate with my web person/);
    assert.match(mail.text, /Web contact name: Alex Webmaster/);
    assert.match(mail.text, /Web contact email: alex@example.com/);
    assert.equal(mail.reply_to, "pat@example.com");
  });

  it("uses LEAD_FROM_EMAIL and LEAD_TO_EMAIL when they are set", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.LEAD_FROM_EMAIL = "Desk <hello@mundhenke.co>";
    process.env.LEAD_TO_EMAIL = "inbox@example.com";
    const response = await postJson(intake());
    assert.equal(response.status, 200);
    const mail = resendBody();
    assert.equal(mail.from, "Desk <hello@mundhenke.co>");
    assert.deepEqual(mail.to, ["inbox@example.com"]);
    assert.equal(mail.reply_to, "pat@example.com");
    assert.equal(mail.subject, "New Client Onboarding: Acme Roofing");
    assert.equal(sent.length, 2);
    assert.equal(resendBody(1).from, "mundhenke co <chase@mundhenke.co>");
    assert.deepEqual(resendBody(1).to, ["pat@example.com"]);
  });

  it("accepts a website field that says there is no website", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ website: "no website" }));
    assert.equal(response.status, 200);
    assert.equal(sent.length, 2);
    assert.match(resendBody().text, /Website: no website/);
  });

  it("returns 503 and does not email when RESEND_API_KEY is missing", async () => {
    const response = await postJson(intake());
    assert.equal(response.status, 503);
    const body = (await response.json()) as { error: string };
    assert.match(body.error, /not set up/i);
    assert.match(body.error, /chase@mundhenke\.co/);
    assert.equal(sent.length, 0);
  });

  it("returns 500 when Resend rejects the note", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    installFetch(422, { message: "Invalid from field" });
    const response = await postJson(intake());
    assert.equal(response.status, 500);
    const body = (await response.json()) as { error?: string; ok?: boolean };
    assert.equal(body.ok, undefined);
    assert.match(body.error ?? "", /could not be sent/i);
    assert.equal(JSON.stringify(body).includes("test-resend-key"), false);
    assert.equal(sent.length, 1);
  });

  it("does not email when the honeypot is filled", async () => {
    const response = await postJson({
      ...intake(),
      _honey: "bot",
      email: "not-an-email",
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(sent.length, 0);
  });

  it("returns a confirmation page for a normal form post", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/onboarding", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams(intake()),
      }),
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    const html = await response.text();
    assert.match(html, /baseline AI visibility audit within 48 hours/i);
    assert.match(html, /kickoff/i);
    assert.equal(sent.length, 2);
    assert.equal(resendBody().reply_to, "pat@example.com");
    assert.deepEqual(resendBody(1).to, ["pat@example.com"]);
  });

  it("returns a confirmation page for a honeypot form post without emailing", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/onboarding", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams({ ...intake(), _honey: "filled" }),
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(sent.length, 0);
  });

  it("rejects a bad email before sending", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ email: "pat@localhost" }));
    assert.equal(response.status, 400);
    assert.match(
      ((await response.json()) as { error: string }).error,
      /valid email/i,
    );
    assert.equal(sent.length, 0);
  });

  it("rejects a missing business name", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ business: "" }));
    assert.equal(response.status, 400);
    assert.match(
      ((await response.json()) as { error: string }).error,
      /business name/i,
    );
    assert.equal(sent.length, 0);
  });

  it("rejects an unsafe website URL", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ website: "javascript:alert(1)" }));
    assert.equal(response.status, 400);
    assert.equal(sent.length, 0);
  });

  it("rejects an invalid optional social URL", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ socialInstagram: "not a url" }));
    assert.equal(response.status, 400);
    assert.match(
      ((await response.json()) as { error: string }).error,
      /Instagram/i,
    );
    assert.equal(sent.length, 0);
  });

  it("rejects a missing platform", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ platform: "" }));
    assert.equal(response.status, 400);
    assert.match(
      ((await response.json()) as { error: string }).error,
      /platform/i,
    );
    assert.equal(sent.length, 0);
  });

  it("rejects a note from another site", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake(), {
      Origin: "https://evil.example",
    });
    assert.equal(response.status, 403);
    assert.equal(sent.length, 0);
  });

  it("rejects a body that is too large", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(intake({ notes: "x".repeat(70_000) }));
    assert.equal(response.status, 413);
    assert.equal(sent.length, 0);
  });

  it("pauses a network after 5 notes", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const forwarded = "198.51.100.40";
    for (let i = 0; i < 5; i += 1) {
      const response = await postJson(intake(), {
        "x-forwarded-for": forwarded,
      });
      assert.equal(response.status, 200);
    }
    const blocked = await postJson(intake(), {
      "x-forwarded-for": forwarded,
    });
    assert.equal(blocked.status, 429);
    assert.match(
      ((await blocked.json()) as { error: string }).error,
      /Too many notes/,
    );
    assert.equal(sent.length, 10);
  });
});
