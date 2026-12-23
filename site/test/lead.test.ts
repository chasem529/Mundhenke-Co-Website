import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { POST } from "../src/pages/api/lead.ts";

const RESEND = "https://api.resend.com/emails";

type Sent = { url: string; init: RequestInit | undefined };

let sent: Sent[] = [];
const originalFetch = globalThis.fetch;
let ipCounter = 20;

function installFetch(
  status = 200,
  body: unknown = { id: "email_test" },
): void {
  sent = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (url !== RESEND) throw new Error(`Refusing unexpected fetch ${url}`);
    sent.push({ url, init });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

function nextIp(): string {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

function visibility(
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    kind: "visibility",
    business: "Acme Roofing",
    website: "acme.example",
    city: "Springfield",
    businessType: "Roofing",
    email: "pat@example.com",
    name: "Pat",
    phone: "217-555-0100",
    postcard_code: "SPR-ROOF-01",
    card_id: "MC-AB12-CD34",
    landing_path: "/check?c=SPR-ROOF-01",
    utm_source: "postcard",
    page: "/check",
    ...extra,
  };
}

function project(extra: Record<string, string> = {}): Record<string, string> {
  return {
    kind: "project",
    business: "Acme Co",
    businessType: "A new website",
    name: "Pat Example",
    email: "pat@example.com",
    phone: "(217) 555-0100",
    details: "We need a site for the shop and a simple job list.",
    howHeard: "Postcard",
    page: "/websites",
    ...extra,
  };
}

function call(request: Request): Promise<Response> {
  return POST({ request } as Parameters<typeof POST>[0]);
}

function postJson(
  body: unknown,
  headers: Record<string, string> = {},
  url = "https://mundhenke.co/api/lead",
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

describe("POST /api/lead", { concurrency: false }, () => {
  it("emails a visibility check through Resend and does not call another host", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      visibility({ business: "A & B <script>", name: "Pat" }),
    );
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.deepEqual(payload, { ok: true });
    assert.equal(sent.length, 1);
    const mail = resendBody();
    assert.equal(mail.from, "MundhenkeCo <leads@mundhenke.co>");
    assert.deepEqual(mail.to, ["chase@mundhenke.co"]);
    assert.equal(mail.reply_to, "pat@example.com");
    assert.equal(
      mail.subject,
      "New /check request (code: SPR-ROOF-01): A & B <script>",
    );
    assert.match(mail.text, /Form: AI visibility check/);
    assert.match(mail.text, /Business: A & B <script>/);
    assert.match(mail.text, /Website: acme\.example/);
    assert.match(mail.text, /City: Springfield/);
    assert.match(mail.text, /Trade: Roofing/);
    assert.match(mail.text, /Postcard code: SPR-ROOF-01/);
    assert.match(mail.text, /Card: MC-AB12-CD34/);
    assert.match(mail.text, /UTM source: postcard/);
    assert.match(mail.html, /A &amp; B &lt;script&gt;/);
    assert.equal(mail.html.includes("<script>"), false);
    assert.equal(JSON.stringify(payload).includes("test-resend-key"), false);
  });

  it("uses LEAD_FROM_EMAIL and LEAD_TO_EMAIL when they are set", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.LEAD_FROM_EMAIL = "Desk <hello@mundhenke.co>";
    process.env.LEAD_TO_EMAIL = "inbox@example.com";
    const response = await postJson(project());
    assert.equal(response.status, 200);
    const mail = resendBody();
    assert.equal(mail.from, "Desk <hello@mundhenke.co>");
    assert.deepEqual(mail.to, ["inbox@example.com"]);
    assert.equal(mail.reply_to, "pat@example.com");
    assert.equal(mail.subject, "New MundhenkeCo inquiry: Acme Co");
    assert.match(mail.text, /Looking for: A new website/);
    assert.match(mail.text, /Note: We need a site/);
    assert.match(mail.text, /How they heard: Postcard/);
  });

  it("accepts a website field that says there is no website", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(visibility({ website: "no website" }));
    assert.equal(response.status, 200);
    assert.match(resendBody().text, /Website: no website/);
  });

  it("returns 503 and does not email when RESEND_API_KEY is missing", async () => {
    const response = await postJson(visibility());
    assert.equal(response.status, 503);
    const body = (await response.json()) as { error: string };
    assert.match(body.error, /not set up/i);
    assert.match(body.error, /chase@mundhenke\.co/);
    assert.equal(sent.length, 0);
  });

  it("returns 503 when the sender setting is not an email", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.LEAD_FROM_EMAIL = "not an email";
    const response = await postJson(visibility());
    assert.equal(response.status, 503);
    assert.match(
      ((await response.json()) as { error: string }).error,
      /not valid/i,
    );
    assert.equal(sent.length, 0);
  });

  it("returns 500 when Resend rejects the note", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    installFetch(422, { message: "Invalid from field" });
    const response = await postJson(visibility());
    assert.equal(response.status, 500);
    const body = (await response.json()) as { error?: string; ok?: boolean };
    assert.equal(body.ok, undefined);
    assert.match(body.error ?? "", /could not be sent/i);
    assert.equal(JSON.stringify(body).includes("test-resend-key"), false);
    assert.equal(sent.length, 1);
  });

  it("returns 500 when Resend answers with a redirect", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    installFetch(302, {});
    const response = await postJson(visibility());
    assert.equal(response.status, 500);
    assert.equal(sent.length, 1);
  });

  it("returns 500 when the email request cannot be made", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    const response = await postJson(visibility());
    assert.equal(response.status, 500);
  });

  it("does not email when the honeypot is filled", async () => {
    const response = await postJson({
      ...visibility(),
      _honey: "bot",
      email: "not-an-email",
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(sent.length, 0);
  });

  it("redirects a normal form post to /thanks", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/lead", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams(visibility()),
      }),
    );
    assert.equal(response.status, 303);
    assert.equal(
      new URL(response.headers.get("location") ?? "http://invalid").pathname,
      "/thanks",
    );
    assert.equal(sent.length, 1);
    assert.equal(resendBody().reply_to, "pat@example.com");
  });

  it("redirects a honeypot form post without emailing", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/lead", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams({ ...visibility(), _honey: "filled" }),
      }),
    );
    assert.equal(response.status, 303);
    assert.equal(sent.length, 0);
  });

  it("accepts multipart form posts", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const form = new FormData();
    for (const [key, value] of Object.entries(project())) form.set(key, value);
    const response = await call(
      new Request("https://mundhenke.co/api/lead", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: form,
      }),
    );
    assert.equal(response.status, 303);
    assert.equal(sent.length, 1);
    assert.match(resendBody().text, /Website or dashboard inquiry/);
  });

  it("returns an HTML error for a form post that fails validation", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/lead", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams(visibility({ email: "not-an-email" })),
      }),
    );
    assert.equal(response.status, 400);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    const html = await response.text();
    assert.match(html, /valid email/i);
    assert.match(html, /mailto:chase@mundhenke\.co/);
    assert.equal(html.includes("<script>"), false);
    assert.equal(sent.length, 0);
  });

  it("rejects a bad email before sending", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(visibility({ email: "pat@localhost" }));
    assert.equal(response.status, 400);
    assert.equal(sent.length, 0);
  });

  it("rejects a missing trade", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(visibility({ businessType: "" }));
    assert.equal(response.status, 400);
    assert.match(
      ((await response.json()) as { error: string }).error,
      /trade/i,
    );
    assert.equal(sent.length, 0);
  });

  it("accepts every postcard trade and every wider business type", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const { BUSINESS_TYPES, TRADES } = await import("../src/data/site.ts");
    for (const trade of TRADES) {
      assert.ok(
        (BUSINESS_TYPES as readonly string[]).includes(trade),
        `${trade} is missing from BUSINESS_TYPES`,
      );
    }
    for (const businessType of BUSINESS_TYPES) {
      installFetch();
      const response = await postJson(
        visibility({ businessType, page: "/healthcare/dentists" }),
      );
      assert.equal(response.status, 200, businessType);
      assert.equal(sent.length, 1, businessType);
      assert.match(resendBody().text, new RegExp(`Trade: ${businessType}`));
    }
  });

  it("rejects a business type that is not on either list", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    for (const businessType of ["Astrologer", "dentist", "Other", "Roofer"]) {
      const response = await postJson(visibility({ businessType }));
      assert.equal(response.status, 400, businessType);
      assert.match(
        ((await response.json()) as { error: string }).error,
        /Choose a trade/,
      );
    }
    assert.equal(sent.length, 0);
  });

  it("rejects a note from another site", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(visibility(), {
      Origin: "https://evil.example",
    });
    assert.equal(response.status, 403);
    assert.equal(sent.length, 0);
  });

  it("rejects a cross-site fetch even when the origin header matches", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(visibility(), {
      "sec-fetch-site": "cross-site",
    });
    assert.equal(response.status, 403);
    assert.equal(sent.length, 0);
  });

  it("accepts the www host and a local origin", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const www = await postJson(visibility(), {
      Origin: "https://www.mundhenke.co",
    });
    assert.equal(www.status, 200);
    const local = await postJson(
      visibility(),
      {},
      "http://127.0.0.1:4321/api/lead",
    );
    assert.equal(local.status, 200);
    assert.equal(sent.length, 2);
  });

  it("accepts a form post that sends a referer and no origin", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/lead", {
        method: "POST",
        headers: {
          Referer: "https://mundhenke.co/check",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams(visibility({ page: "" })),
      }),
    );
    assert.equal(response.status, 303);
    assert.match(resendBody().text, /Page: \/check/);
  });

  it("rejects a post with no origin and no referer", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/lead", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": nextIp(),
        },
        body: JSON.stringify(visibility()),
      }),
    );
    assert.equal(response.status, 403);
    assert.equal(sent.length, 0);
  });

  it("rejects a body that is too large", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      visibility({ details: "x".repeat(50_000) }),
    );
    assert.equal(response.status, 413);
    assert.equal(sent.length, 0);
  });

  it("pauses a network after 5 notes", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const forwarded = "198.51.100.20";
    for (let i = 0; i < 5; i += 1) {
      const response = await postJson(visibility(), {
        "x-forwarded-for": forwarded,
      });
      assert.equal(response.status, 200);
    }
    const blocked = await postJson(visibility(), {
      "x-forwarded-for": forwarded,
    });
    assert.equal(blocked.status, 429);
    assert.match(
      ((await blocked.json()) as { error: string }).error,
      /Too many notes/,
    );
    assert.equal(sent.length, 5);
  });
});
