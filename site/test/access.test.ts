import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { POST } from "../src/pages/api/access.ts";
import { looksLikeCredential } from "../src/lib/credentials.ts";

const RESEND = "https://api.resend.com/emails";

type Sent = { url: string; init: RequestInit | undefined };

let sent: Sent[] = [];
const originalFetch = globalThis.fetch;
let ipCounter = 120;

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

function access(extra: Record<string, string> = {}): Record<string, string> {
  return {
    business: "Acme Roofing",
    name: "Pat Example",
    email: "pat@example.com",
    gscStatus: "invited",
    ga4Status: "invited",
    gbpStatus: "invited",
    bingStatus: "none",
    appleStatus: "help",
    cmsStatus: "invited",
    cmsChoice: "WordPress",
    dnsStatus: "help",
    dnsChoice: "GoDaddy",
    gtmStatus: "none",
    page: "/access",
    ...extra,
  };
}

function call(request: Request): Promise<Response> {
  return POST({ request } as Parameters<typeof POST>[0]);
}

function postJson(
  body: unknown,
  headers: Record<string, string> = {},
  url = "https://mundhenke.co/api/access",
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

async function errorOf(response: Response): Promise<string> {
  return ((await response.json()) as { error: string }).error;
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

describe("POST /api/access", { concurrency: false }, () => {
  it("emails one internal summary covering all 8 tools and no client email", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      access({
        business: "A & B <script>",
        gbpNote: "Invite sent from <owner> account",
        dnsNote: "Line one\nLine two",
        password: "should-never-be-collected",
      }),
    );
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.deepEqual(payload, { ok: true });
    assert.equal(sent.length, 1);
    const mail = resendBody();
    assert.equal(mail.from, "MundhenkeCo <leads@mundhenke.co>");
    assert.deepEqual(mail.to, ["chase@mundhenke.co"]);
    assert.equal(mail.reply_to, "pat@example.com");
    assert.equal(mail.subject, "Technical access (Step 2): A & B <script>");
    assert.match(mail.text, /Business: A & B <script>/);
    assert.match(mail.text, /Contact: Pat Example/);
    assert.match(mail.text, /Email: pat@example.com/);
    assert.match(mail.text, /Summary: 4 invited, 2 need help, 2 not set up yet/);
    for (const name of [
      "Google Search Console",
      "Google Analytics 4",
      "Google Business Profile",
      "Bing Webmaster Tools",
      "Apple Business Connect",
      "Website CMS",
      "Domain & DNS provider",
      "Google Tag Manager",
    ]) {
      assert.ok(mail.text.includes(name), `text names ${name}`);
      assert.ok(
        mail.html.includes(name.replace(/&/g, "&amp;")),
        `html names ${name}`,
      );
    }
    assert.match(mail.text, /Status: Already invited/);
    assert.match(mail.text, /Status: Don't have this yet/);
    assert.match(mail.text, /Status: Need help setting it up/);
    assert.match(mail.text, /Platform: WordPress/);
    assert.match(mail.text, /Registrar: GoDaddy/);
    assert.match(mail.text, /Note: Invite sent from <owner> account/);
    assert.equal(mail.text.includes("should-never-be-collected"), false);
    assert.equal(mail.html.includes("should-never-be-collected"), false);
    assert.match(mail.html, /A &amp; B &lt;script&gt;/);
    assert.match(mail.html, /from &lt;owner&gt; account/);
    assert.match(mail.html, /Line one<br>Line two/);
    assert.equal(mail.html.includes("<script>"), false);
    assert.equal(mail.html.includes("<owner>"), false);
    assert.equal(JSON.stringify(payload).includes("test-resend-key"), false);
  });

  it("marks an unchosen platform or registrar as not chosen", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ cmsChoice: "", dnsChoice: "" }));
    assert.equal(response.status, 200);
    const mail = resendBody();
    assert.match(mail.text, /Platform: Not chosen/);
    assert.match(mail.text, /Registrar: Not chosen/);
  });

  it("strips newlines and control characters from the subject", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      access({ business: "Acme\r\nBcc: evil@example.com\u0007 Roofing" }),
    );
    assert.equal(response.status, 200);
    const mail = resendBody();
    assert.equal(mail.subject.includes("\n"), false);
    assert.equal(mail.subject.includes("\r"), false);
    assert.equal(mail.subject.includes("\u0007"), false);
    assert.match(mail.subject, /^Technical access \(Step 2\): Acme/);
    assert.match(mail.subject, /Roofing$/);
  });

  it("uses LEAD_FROM_EMAIL but always sends to chase@mundhenke.co", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.LEAD_FROM_EMAIL = "Desk <hello@mundhenke.co>";
    process.env.LEAD_TO_EMAIL = "inbox@example.com";
    const response = await postJson(access());
    assert.equal(response.status, 200);
    const mail = resendBody();
    assert.equal(mail.from, "Desk <hello@mundhenke.co>");
    assert.deepEqual(mail.to, ["chase@mundhenke.co"]);
    assert.equal(mail.reply_to, "pat@example.com");
  });

  it("refuses a note that discloses a password and does not email it", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ cmsNote: "Password: example123" }));
    assert.equal(response.status, 400);
    const error = await errorOf(response);
    assert.match(error, /Website CMS note/);
    assert.match(error, /password/i);
    assert.match(error, /Need help setting it up/);
    assert.equal(error.includes("example123"), false);
    assert.equal(sent.length, 0);
  });

  it("does not run the credential check on business or contact names", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      access({ business: "Pin & Needle", name: "Pat Example" }),
    );
    assert.equal(response.status, 200);
    assert.equal(sent.length, 1);
    assert.match(resendBody().subject, /Pin & Needle$/);
  });

  it("refuses dash-separated and short-label disclosures in notes", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    for (const note of ["Password - example123", "pass: example123", "pwd=abc", "login: pat"]) {
      const response = await postJson(access({ gscNote: note }));
      assert.equal(response.status, 400, note);
      assert.match(await errorOf(response), /Google Search Console note/);
    }
    assert.equal(sent.length, 0);
  });

  it("accepts a note where prose follows a password label", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      access({ gscNote: "Reset password: email never arrived" }),
    );
    assert.equal(response.status, 200);
    assert.equal(sent.length, 1);
  });

  it("refuses a credential in a normal form post with an HTML page", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/access", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams(access({ dnsNote: "username: pat / pass is Secret99" })),
      }),
    );
    assert.equal(response.status, 400);
    const html = await response.text();
    assert.match(html, /Domain &amp; DNS provider note/);
    assert.equal(html.includes("Secret99"), false);
    assert.equal(sent.length, 0);
  });

  it("accepts notes that only mention passwords without giving one", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(
      access({
        cmsNote: "I don't have the password, my web person does",
        dnsNote: "forgot password, need a reset",
        gbpNote: "Password is with our office manager",
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(sent.length, 1);
    assert.match(resendBody().text, /my web person does/);
  });

  it("returns 503 and does not email when RESEND_API_KEY is missing", async () => {
    const response = await postJson(access());
    assert.equal(response.status, 503);
    const error = await errorOf(response);
    assert.match(error, /not set up/i);
    assert.match(error, /chase@mundhenke\.co/);
    assert.equal(sent.length, 0);
  });

  it("ignores an invalid LEAD_TO_EMAIL and still sends to chase@mundhenke.co", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.LEAD_TO_EMAIL = "not an email";
    const response = await postJson(access());
    assert.equal(response.status, 200);
    assert.deepEqual(resendBody().to, ["chase@mundhenke.co"]);
  });

  it("returns 503 and does not email when LEAD_FROM_EMAIL is invalid", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.LEAD_FROM_EMAIL = "not an email";
    const response = await postJson(access());
    assert.equal(response.status, 503);
    assert.match(await errorOf(response), /settings are not valid/);
    assert.equal(sent.length, 0);
  });

  it("returns 500 when Resend rejects the note", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    installFetch(422, { message: "Invalid from field" });
    const response = await postJson(access());
    assert.equal(response.status, 500);
    const body = (await response.json()) as { error?: string; ok?: boolean };
    assert.equal(body.ok, undefined);
    assert.match(body.error ?? "", /could not be sent/i);
    assert.equal(JSON.stringify(body).includes("test-resend-key"), false);
  });

  it("does not email when the honeypot is filled", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson({
      ...access(),
      _honey: "bot",
      email: "not-an-email",
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(sent.length, 0);
  });

  it("returns a noindex confirmation page for a normal form post", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/access", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams(access()),
      }),
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    const html = await response.text();
    assert.match(html, /noindex, nofollow/);
    assert.match(html, /access update was received/i);
    assert.match(html, /never need a password/i);
    assert.equal(sent.length, 1);
    assert.equal(resendBody().reply_to, "pat@example.com");
  });

  it("returns an HTML error page for a bad normal form post", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await call(
      new Request("https://mundhenke.co/api/access", {
        method: "POST",
        headers: {
          Origin: "https://mundhenke.co",
          "x-forwarded-for": nextIp(),
        },
        body: new URLSearchParams(access({ gscStatus: "" })),
      }),
    );
    assert.equal(response.status, 400);
    const html = await response.text();
    assert.match(html, /Google Search Console/);
    assert.match(html, /href="\/access"/);
    assert.equal(sent.length, 0);
  });

  it("rejects a bad email before sending", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ email: "pat@localhost" }));
    assert.equal(response.status, 400);
    assert.match(await errorOf(response), /valid email/i);
    assert.equal(sent.length, 0);
  });

  it("rejects a missing business name", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ business: " " }));
    assert.equal(response.status, 400);
    assert.match(await errorOf(response), /business name/i);
    assert.equal(sent.length, 0);
  });

  it("rejects a missing contact name", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ name: "" }));
    assert.equal(response.status, 400);
    assert.match(await errorOf(response), /contact name/i);
    assert.equal(sent.length, 0);
  });

  it("rejects a missing tool status", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const fields = access();
    delete fields.gtmStatus;
    const response = await postJson(fields);
    assert.equal(response.status, 400);
    assert.match(await errorOf(response), /Google Tag Manager/);
    assert.equal(sent.length, 0);
  });

  it("rejects an unknown status value", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ gbpStatus: "owner" }));
    assert.equal(response.status, 400);
    assert.match(await errorOf(response), /Google Business Profile/);
    assert.equal(sent.length, 0);
  });

  it("rejects an unknown platform or registrar", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const cms = await postJson(access({ cmsChoice: "Joomla" }));
    assert.equal(cms.status, 400);
    assert.match(await errorOf(cms), /platform/i);
    const dns = await postJson(access({ dnsChoice: "<b>Evil</b>" }));
    assert.equal(dns.status, 400);
    assert.match(await errorOf(dns), /registrar/i);
    assert.equal(sent.length, 0);
  });

  it("rejects a note that is too long", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ appleNote: "x".repeat(501) }));
    assert.equal(response.status, 400);
    assert.match(await errorOf(response), /Apple Business Connect note is too long/);
    assert.equal(sent.length, 0);
  });

  it("rejects a non-object JSON body", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson("[1,2,3]");
    assert.equal(response.status, 400);
    assert.equal(sent.length, 0);
  });

  it("rejects a note from another site", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access(), {
      Origin: "https://evil.example",
    });
    assert.equal(response.status, 403);
    assert.equal(sent.length, 0);
  });

  it("rejects a body that is too large", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const response = await postJson(access({ gscNote: "x".repeat(40_000) }));
    assert.equal(response.status, 413);
    assert.equal(sent.length, 0);
  });

  it("pauses a network after 5 notes", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    const forwarded = "198.51.100.60";
    for (let i = 0; i < 5; i += 1) {
      const response = await postJson(access(), {
        "x-forwarded-for": forwarded,
      });
      assert.equal(response.status, 200);
    }
    const blocked = await postJson(access(), {
      "x-forwarded-for": forwarded,
    });
    assert.equal(blocked.status, 429);
    assert.match(await errorOf(blocked), /Too many notes/);
    assert.equal(sent.length, 5);
  });
});

describe("looksLikeCredential", () => {
  const disclosures = [
    "Password: example123",
    "password=abc",
    "PASSWORD : hunter2",
    "pwd example123",
    "pwd: x",
    "passwd hunter2",
    "passcode 4821",
    "PIN: 1234",
    "pin 4821",
    "pw: abc",
    "login: pat@example.com",
    "Log-in: pat",
    "Username: pat",
    "user name = pat",
    "The password is hunter2",
    "the password is hunter",
    "password is 'hunter'",
    "my password was Sunshine",
    "site\npassword:\nabc",
    // Dash and arrow separators.
    "Password - example123",
    "Password -example123",
    "password – example123",
    "password — example123",
    "password -> example123",
    "Password→hunter2",
    "login - pat",
    // "pass" as a whole-word label.
    "pass: example123",
    "pass - example123",
    "Pass: hunter",
    "pass is Secret99",
    // Value then more text on the same line, or a lone word.
    "password: hunter2",
    "password: hunter2 for the admin",
    "login: pat",
    "login: pat / password to follow",
    "pwd=abc",
    "password: 'sunshine' (lowercase)",
    // Every label is checked, a passphrase is a value, and "2FA" only
    // counts as a placeholder when it is the whole token.
    "Login: pat Password: Summer2026!",
    "Login: through our Google account\nPassword: Summer2026!",
    "Password: correct horse battery staple",
    "Password: 2FA!secret",
    "password is 2FA!secret",
    "Login: pat, password never sent",
    "Login: Admin",
  ];
  for (const text of disclosures) {
    it(`flags ${JSON.stringify(text)}`, () => {
      assert.equal(looksLikeCredential(text), true);
    });
  }

  const innocent = [
    "",
    "I don't have the password, my web person does",
    "forgot password",
    "Password is with my web person",
    "the password is managed by our IT company",
    "password reset needed",
    "We use a password manager",
    "password 2FA is on",
    "Need help with login",
    "login via Google",
    "I can log in fine",
    "Not sure who has the login.",
    "Pinned post is out of date",
    "Invite sent from the owner account",
    // Prose after a label is not a value.
    "Reset password: email never arrived",
    "Password: not sure who has it",
    "password: none",
    "Password: N/A",
    "Login: through our Google account",
    "I can't log in - the account is locked",
    "password-protected staging site",
    "Log-in page is broken",
    // "pass" as an ordinary word.
    "Please pass this on to the owner",
    "pass 2 notes along",
    "The hall pass is valid",
    "Pin & Needle",
    "Pin & needle shop account",
    "password: 2FA is on",
    "Password: unknown",
    "Password: MFA",
    "Password: na",
    "Login: we use Google sign-in",
    "Password: can't find it",
    "Password: hasn't been working",
    // Descriptions after "password is".
    "Password is hard to reset",
    "Password is unavailable",
    "The password is difficult to remember",
    "Our password is complicated",
  ];
  for (const text of innocent) {
    it(`allows ${JSON.stringify(text)}`, () => {
      assert.equal(looksLikeCredential(text), false);
    });
  }
});
