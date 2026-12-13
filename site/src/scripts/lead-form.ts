/**
 * Checks a lead form, then lets the browser post it to FormSubmit.
 * FormSubmit's captcha only runs on a normal form post, not on a fetch()
 * to the AJAX URL, so this script does not send the form itself.
 * If the form is not configured, nothing is posted and the page offers a mailto link.
 * It never claims the note was received.
 */

import { FREE_CHECK_TOOLS_AND } from "../data/assistants";
import { brand } from "../data/brand";
import { applyAttribution } from "./attribution";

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
      `Please run the 5-question check on ${FREE_CHECK_TOOLS_AND}, and email the one-page snapshot. Label it with the date. It is a snapshot, not a ranking.`,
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

function showUnconfigured(form: HTMLFormElement, kind: Kind, fallbackEmail: string): void {
  const status = form.querySelector(".form-status");
  if (!(status instanceof HTMLElement)) return;
  clear(status);
  status.hidden = false;
  status.dataset.state = "fallback";
  addParagraph(status, "This form is not connected to an inbox yet. Nothing was sent.");
  if (fallbackEmail) {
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

  const fallbackEmail = form.dataset.email || "";
  applyAttribution(form);
  syncSubject(form, kind);
  const messageField = field(form, "message");
  if (messageField) messageField.value = composedMessage(form, kind);

  if (form.dataset.configured !== "true") {
    showUnconfigured(form, kind, fallbackEmail);
    return;
  }

  const cardId = value(form, "card_id");
  if (kind === "visibility" && cardId) {
    fetch("/api/check-event", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ cardId }),
    }).catch(() => undefined);
  }

  form.submit();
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
