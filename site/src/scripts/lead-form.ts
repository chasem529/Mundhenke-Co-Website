/**
 * Sends a lead form to FormSubmit's AJAX endpoint.
 * The address or alias is baked into data-endpoint at build time.
 * If that request fails, the page shows a mailto link.
 * It never claims the note was received unless the POST succeeded.
 */

import { brand } from "../data/brand";
import { applyAttribution, type Attribution } from "./attribution";

type Kind = "visibility" | "project";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NO_SITE_RE = /^(none|n\/a|na|no website|no site|i don't have one|i dont have one)$/i;

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function validWebsite(value: string): boolean {
  const v = value.trim();
  if (NO_SITE_RE.test(v)) return true;
  if (/\s/.test(v) || v.length > 200) return false;
  try {
    const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    const url = new URL(withProtocol);
    return url.hostname.includes(".");
  } catch {
    return false;
  }
}

function field(form: HTMLFormElement, name: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null {
  const el = form.elements.namedItem(name);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    return el;
  }
  return null;
}

function value(form: HTMLFormElement, name: string): string {
  return field(form, name)?.value.trim() ?? "";
}

function setFieldError(form: HTMLFormElement, name: string, message: string): void {
  const wrap = form.querySelector(`[data-field="${name}"]`);
  const error = wrap?.querySelector(".field-error");
  const input = field(form, name);
  if (error instanceof HTMLElement && !error.id) error.id = `${name}-error`;
  if (message) {
    wrap?.classList.add("is-invalid");
    if (error) {
      error.textContent = message;
      error.removeAttribute("hidden");
    }
    input?.setAttribute("aria-invalid", "true");
    if (error?.id) input?.setAttribute("aria-describedby", error.id);
  } else {
    wrap?.classList.remove("is-invalid");
    if (error) {
      error.textContent = "";
      error.setAttribute("hidden", "");
    }
    input?.removeAttribute("aria-invalid");
  }
}

function validate(form: HTMLFormElement, kind: Kind): string | null {
  const errors: { name: string; message: string }[] = [];
  const requireText = (name: string, label: string, min: number, max: number) => {
    const v = value(form, name);
    if (v.length < min) errors.push({ name, message: `Enter ${label}.` });
    else if (v.length > max) errors.push({ name, message: `${label} is too long.` });
  };

  if (kind === "visibility") {
    requireText("business", "the business name", 2, 120);
    const website = value(form, "website");
    if (!website) errors.push({ name: "website", message: "Enter a website, or type “no website”." });
    else if (!validWebsite(website)) errors.push({ name: "website", message: "Enter a full website, like yourcompany.com, or “no website”." });
    requireText("city", "the city", 2, 80);
    if (!value(form, "businessType")) errors.push({ name: "businessType", message: "Choose a trade." });
    const optionalName = value(form, "name");
    if (optionalName && (optionalName.length < 2 || optionalName.length > 120)) {
      errors.push({ name: "name", message: optionalName.length < 2 ? "Enter your name, or leave it blank." : "Your name is too long." });
    }
    const phoneRaw = value(form, "phone");
    const phoneDigits = digits(phoneRaw);
    if (phoneRaw && (phoneDigits.length < 10 || phoneDigits.length > 15)) {
      errors.push({ name: "phone", message: "Enter a phone number with at least 10 digits, or leave it blank." });
    }
  } else {
    requireText("business", "the business name", 2, 120);
    if (!value(form, "businessType")) errors.push({ name: "businessType", message: "Choose what you need." });
    const message = value(form, "details");
    if (message.length < 10) errors.push({ name: "details", message: "Add a sentence or two about the project (at least 10 characters)." });
    else if (message.length > 4000) errors.push({ name: "details", message: "That note is too long." });
    requireText("name", "your name", 2, 120);
    const phoneDigits = digits(value(form, "phone"));
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      errors.push({ name: "phone", message: "Enter a phone number with at least 10 digits." });
    }
  }

  const email = value(form, "email");
  if (!EMAIL_RE.test(email) || email.length > 200) errors.push({ name: "email", message: "Enter a valid email address." });

  const names = new Set<string>();
  form.querySelectorAll("[data-field]").forEach((node) => {
    const name = node.getAttribute("data-field");
    if (name) names.add(name);
  });
  let first: string | null = null;
  names.forEach((name) => {
    const hit = errors.find((item) => item.name === name);
    setFieldError(form, name, hit?.message ?? "");
    if (hit && !first) first = name;
  });
  return first;
}

function trackingLines(form: HTMLFormElement): string[] {
  const lines = [
    ["Postcard code", value(form, "postcard_code")],
    ["Landing page", value(form, "landing_path")],
    ["UTM source", value(form, "utm_source")],
    ["UTM medium", value(form, "utm_medium")],
    ["UTM campaign", value(form, "utm_campaign")],
    ["UTM term", value(form, "utm_term")],
    ["UTM content", value(form, "utm_content")],
    ["How they heard", value(form, "howHeard")],
  ];
  return lines.filter(([, fieldValue]) => fieldValue).map(([label, fieldValue]) => `${label}: ${fieldValue}`);
}

function composedMessage(form: HTMLFormElement, kind: Kind): string {
  const tracking = trackingLines(form);
  if (kind === "visibility") {
    return [
      "Free AI visibility check request.",
      `Business: ${value(form, "business")}`,
      `Website: ${value(form, "website")}`,
      `City: ${value(form, "city")}`,
      `Trade: ${value(form, "businessType")}`,
      `Phone: ${value(form, "phone")}`,
      `Page: ${location.pathname}`,
      ...tracking,
      "",
      "Please run the 5-question check on ChatGPT, Gemini, and Perplexity, and email the one-page snapshot. Label it with the date. It is a snapshot, not a ranking.",
    ].join("\n");
  }
  return [
    "Website or dashboard inquiry.",
    `Business: ${value(form, "business")}`,
    `Looking for: ${value(form, "businessType")}`,
    `Phone: ${value(form, "phone")}`,
    `Page: ${location.pathname}`,
    ...tracking,
    "",
    value(form, "details"),
  ].join("\n");
}

function subjectLine(kind: Kind, code: string): string {
  if (kind === "visibility") return `New /check request (code: ${code || "none"})`;
  return `New ${brand.publicName} inquiry`;
}

function payload(form: HTMLFormElement, kind: Kind, attribution: Attribution): Record<string, string> {
  const message = composedMessage(form, kind);
  const projectType = kind === "visibility" ? "ai-visibility-check" : "website-inquiry";
  const code = attribution.postcard_code || value(form, "postcard_code") || "none";
  const subject = subjectLine(kind, code);
  const subjectField = field(form, "_subject");
  if (subjectField) subjectField.value = subject;
  return {
    form: projectType,
    name: value(form, "name"),
    email: value(form, "email"),
    business: value(form, "business"),
    businessType: value(form, "businessType"),
    projectType,
    phone: value(form, "phone"),
    website: value(form, "website"),
    city: value(form, "city"),
    trade: kind === "visibility" ? value(form, "businessType") : "",
    postcard_code: code,
    utm_source: attribution.utm_source,
    utm_medium: attribution.utm_medium,
    utm_campaign: attribution.utm_campaign,
    utm_term: attribution.utm_term,
    utm_content: attribution.utm_content,
    landing_path: attribution.landing_path,
    how_heard: value(form, "howHeard"),
    message,
    _subject: subject,
    _template: "table",
    _captcha: "false",
    _honey: "",
    _next: value(form, "_next"),
  };
}

function mailtoHref(form: HTMLFormElement, kind: Kind, email: string): string {
  const business = value(form, "business");
  const code = value(form, "postcard_code");
  const tag = code ? ` [${code}]` : "";
  const subject =
    kind === "visibility"
      ? `Free AI visibility check: ${business}${tag}`
      : `Website inquiry: ${business}${tag}`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(composedMessage(form, kind))}`;
}

function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function addParagraph(parent: HTMLElement, text: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.textContent = text;
  parent.appendChild(p);
  return p;
}

function showStatus(
  form: HTMLFormElement,
  kind: Kind,
  mode: "sent" | "unconfigured" | "failed",
  fallbackEmail: string,
): void {
  const status = form.querySelector(".form-status");
  if (!(status instanceof HTMLElement)) return;
  clear(status);
  status.hidden = false;
  status.dataset.state = mode === "sent" ? "ok" : "fallback";
  const ok = mode === "sent";

  if (ok && kind === "visibility") {
    const heading = document.createElement("h3");
    heading.textContent = "Request sent.";
    status.appendChild(heading);
    addParagraph(
      status,
      "We will email the report within 2 business days. It will show the date it was run, because AI answers change from day to day. It is a snapshot, not a ranking, and it is not a promise that you will be named.",
    );
  } else if (ok) {
    const heading = document.createElement("h3");
    heading.textContent = "Request sent.";
    status.appendChild(heading);
    addParagraph(status, "We will reply by email about the website or dashboard. This note is not a contract and not a quote.");
  } else {
    addParagraph(
      status,
      mode === "unconfigured"
        ? "This form is not connected to an inbox yet. Nothing was sent."
        : "That did not reach our inbox. Nothing was saved on our side.",
    );
    const link = document.createElement("a");
    link.className = "btn btn-primary";
    link.href = mailtoHref(form, kind, fallbackEmail);
    link.textContent = "Email this to us";
    const row = document.createElement("p");
    row.appendChild(link);
    status.appendChild(row);
    const or = document.createElement("p");
    or.append("Or write ");
    const mail = document.createElement("a");
    mail.href = `mailto:${fallbackEmail}`;
    mail.textContent = fallbackEmail;
    or.append(mail);
    or.append(" and include the same details.");
    status.appendChild(or);
  }

  if (ok) {
    form.querySelectorAll<HTMLElement>(".fields, .submit-row, .form-alert").forEach((el) => {
      el.hidden = true;
    });
  }
  status.focus();
}

async function onSubmit(event: Event): Promise<void> {
  const form = event.currentTarget;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();

  const kind = form.dataset.kind === "project" ? "project" : "visibility";
  const honeypot = value(form, "_honey");
  if (honeypot) {
    const status = form.querySelector(".form-status");
    if (status instanceof HTMLElement) {
      status.hidden = false;
      status.textContent = "Thanks. If you meant to send this, email the address in the footer.";
    }
    return;
  }

  const alert = form.querySelector(".form-alert");
  const firstInvalid = validate(form, kind);
  if (firstInvalid) {
    if (alert instanceof HTMLElement) {
      alert.hidden = false;
      alert.textContent = "A few fields need another look.";
    }
    field(form, firstInvalid)?.focus();
    return;
  }
  if (alert instanceof HTMLElement) {
    alert.hidden = true;
    alert.textContent = "";
  }

  const button = form.querySelector('button[type="submit"]');
  if (button instanceof HTMLButtonElement) {
    button.disabled = true;
    button.dataset.label = button.dataset.label || button.textContent || "";
    button.textContent = "Sending…";
  }

  const endpoint = form.dataset.endpoint || "";
  const fallbackEmail = form.dataset.email || "chase@mundhenke.co";
  const attribution = applyAttribution(form);

  if (!endpoint.startsWith("https://")) {
    if (button instanceof HTMLButtonElement) {
      button.disabled = false;
      button.textContent = button.dataset.label || "Try again";
    }
    showStatus(form, kind, "unconfigured", fallbackEmail);
    return;
  }

  const cardId = value(form, "card_id");
  if (kind === "visibility" && cardId) {
    fetch("/api/check-event", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ cardId }),
    }).catch(() => undefined);
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload(form, kind, attribution)),
    });
    let body: { success?: string | boolean } | null = null;
    try {
      body = (await response.json()) as { success?: string | boolean };
    } catch {
      body = null;
    }
    if (!response.ok || body?.success === false || body?.success === "false") {
      throw new Error(String(response.status));
    }
    showStatus(form, kind, "sent", fallbackEmail);
  } catch {
    if (button instanceof HTMLButtonElement) {
      button.disabled = false;
      button.textContent = button.dataset.label || "Try again";
    }
    showStatus(form, kind, "failed", fallbackEmail);
  }
}

function syncSubject(form: HTMLFormElement, kind: Kind): void {
  if (kind !== "visibility") return;
  const code = value(form, "postcard_code") || "none";
  const subjectField = field(form, "_subject");
  if (subjectField) subjectField.value = subjectLine(kind, code);
}

function bind(form: HTMLFormElement): void {
  if (form.dataset.bound === "true") return;
  form.dataset.bound = "true";
  applyAttribution(form);
  const kind = form.dataset.kind === "project" ? "project" : "visibility";
  syncSubject(form, kind);
  form.addEventListener("submit", onSubmit);
}

document.querySelectorAll("form[data-lead-form]").forEach((node) => {
  if (node instanceof HTMLFormElement) bind(node);
});
