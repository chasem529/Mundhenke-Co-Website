/**
 * Checks a lead form, then posts JSON to /api/lead on this site.
 * /thanks opens only after that route confirms the send. A refusal or a
 * network error stays on this page with the answers, the button turned back
 * on, and an email link. The button stays off while the request is open so
 * the note is not sent twice. With JavaScript off, the browser posts the
 * form to the same route.
 */

import { FREE_CHECK_TOOLS_AND } from "../data/assistants";
import { applyAttribution } from "./attribution";

type Kind = "visibility" | "project";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NO_SITE_RE =
  /^(none|n\/a|na|no website|no site|i don't have one|i dont have one)$/i;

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

function field(
  form: HTMLFormElement,
  name: string,
): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null {
  const el = form.elements.namedItem(name);
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    return el;
  }
  return null;
}

function value(form: HTMLFormElement, name: string): string {
  return field(form, name)?.value.trim() ?? "";
}

function setFieldError(
  form: HTMLFormElement,
  name: string,
  message: string,
): void {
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
  const requireText = (
    name: string,
    label: string,
    min: number,
    max: number,
  ) => {
    const v = value(form, name);
    if (v.length < min) errors.push({ name, message: `Enter ${label}.` });
    else if (v.length > max)
      errors.push({ name, message: `${label} is too long.` });
  };

  if (kind === "visibility") {
    requireText("business", "the business name", 2, 120);
    const website = value(form, "website");
    if (!website)
      errors.push({
        name: "website",
        message: "Enter a website, or type “no website”.",
      });
    else if (!validWebsite(website))
      errors.push({
        name: "website",
        message: "Enter a full website, like yourcompany.com, or “no website”.",
      });
    requireText("city", "the city", 2, 80);
    if (!value(form, "businessType")) {
      const select = form.querySelector<HTMLSelectElement>('[name="businessType"]');
      errors.push({
        name: "businessType",
        message: select?.dataset.requiredMessage || "Choose a trade.",
      });
    }
    const optionalName = value(form, "name");
    if (
      optionalName &&
      (optionalName.length < 2 || optionalName.length > 120)
    ) {
      errors.push({
        name: "name",
        message:
          optionalName.length < 2
            ? "Enter your name, or leave it blank."
            : "Your name is too long.",
      });
    }
    const phoneRaw = value(form, "phone");
    const phoneDigits = digits(phoneRaw);
    if (phoneRaw && (phoneDigits.length < 10 || phoneDigits.length > 15)) {
      errors.push({
        name: "phone",
        message:
          "Enter a phone number with at least 10 digits, or leave it blank.",
      });
    }
  } else {
    requireText("business", "the business name", 2, 120);
    if (!value(form, "businessType"))
      errors.push({ name: "businessType", message: "Choose what you need." });
    const message = value(form, "details");
    if (message.length < 10)
      errors.push({
        name: "details",
        message:
          "Add a sentence or two about the project (at least 10 characters).",
      });
    else if (message.length > 4000)
      errors.push({ name: "details", message: "That note is too long." });
    requireText("name", "your name", 2, 120);
    const phoneDigits = digits(value(form, "phone"));
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      errors.push({
        name: "phone",
        message: "Enter a phone number with at least 10 digits.",
      });
    }
  }

  const email = value(form, "email");
  if (!EMAIL_RE.test(email) || email.length > 200)
    errors.push({ name: "email", message: "Enter a valid email address." });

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
  return lines
    .filter(([, fieldValue]) => fieldValue)
    .map(([label, fieldValue]) => `${label}: ${fieldValue}`);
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

/** After this long with no answer, say so. The button stays off. */
const STILL_WAITING_MS = 8000;
/** Give up and let the visitor try again. The server stops sooner than this. */
const GIVE_UP_MS = 20000;

function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function statusBox(form: HTMLFormElement): HTMLElement | null {
  const status = form.querySelector(".form-status");
  return status instanceof HTMLElement ? status : null;
}

function hideStatus(form: HTMLFormElement): void {
  const status = statusBox(form);
  if (!status) return;
  clear(status);
  status.hidden = true;
  delete status.dataset.state;
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
}

function payload(form: HTMLFormElement, kind: Kind): Record<string, string> {
  const body: Record<string, string> = {};
  const data = new FormData(form);
  for (const [key, item] of data.entries()) {
    if (typeof item !== "string") continue;
    body[key] = item;
  }
  body.kind = kind;
  body.page = location.pathname;
  return body;
}

function serverMessage(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const message = (data as { error?: unknown }).error;
  if (typeof message !== "string") return "";
  const text = message.replace(/\s+/g, " ").trim();
  if (!text || text.length > 300 || text.includes("<")) return "";
  return text;
}

async function readResult(
  response: Response,
): Promise<{ ok: boolean; message: string }> {
  const text = await response.text();
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  const ok =
    response.ok &&
    Boolean(data) &&
    typeof data === "object" &&
    (data as { ok?: unknown }).ok === true;
  return { ok, message: serverMessage(data) };
}

function setBusy(form: HTMLFormElement, busy: boolean): void {
  const button = form.querySelector('button[type="submit"]');
  if (button instanceof HTMLButtonElement) {
    button.disabled = busy;
    if (busy) {
      if (!button.dataset.label)
        button.dataset.label = button.textContent ?? "";
      button.textContent = "Sending...";
    } else if (button.dataset.label) {
      button.textContent = button.dataset.label;
    }
  }
  if (busy) form.setAttribute("aria-busy", "true");
  else form.removeAttribute("aria-busy");
}

function showSending(form: HTMLFormElement): void {
  const status = statusBox(form);
  if (!status) return;
  clear(status);
  status.hidden = false;
  status.dataset.state = "sending";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  addParagraph(status, "Sending your note...");
}

function showSendError(
  form: HTMLFormElement,
  kind: Kind,
  detail: string,
): void {
  const status = statusBox(form);
  if (!status) return;
  clear(status);
  status.hidden = false;
  status.dataset.state = "error";
  status.setAttribute("role", "alert");
  status.setAttribute("aria-live", "assertive");
  addParagraph(
    status,
    "The note was not sent. Your answers are still in the form. Try again, or email the note.",
  );
  if (detail) addParagraph(status, detail);
  const fallbackEmail = form.dataset.email || "";
  if (fallbackEmail) {
    const or = document.createElement("p");
    or.append("Or ");
    const link = document.createElement("a");
    link.href = mailtoHref(form, kind, fallbackEmail);
    link.textContent = `email ${fallbackEmail}`;
    or.append(link);
    or.append(" instead.");
    status.appendChild(or);
  }
  status.focus();
}

function showStillWaiting(form: HTMLFormElement, kind: Kind): void {
  const status = statusBox(form);
  if (!status || status.dataset.state === "waiting") return;
  clear(status);
  status.hidden = false;
  status.dataset.state = "waiting";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  addParagraph(
    status,
    "This is still sending. Your answers are here. The button stays off so the note is not sent twice.",
  );
  const fallbackEmail = form.dataset.email || "";
  if (fallbackEmail) {
    const or = document.createElement("p");
    or.append("Or ");
    const link = document.createElement("a");
    link.href = mailtoHref(form, kind, fallbackEmail);
    link.textContent = `email ${fallbackEmail}`;
    or.append(link);
    or.append(
      " if you would rather not wait. That can arrive as a second copy if this send also goes through.",
    );
    status.appendChild(or);
  }
}

function addParagraph(parent: HTMLElement, text: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.textContent = text;
  parent.appendChild(p);
  return p;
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
      status.textContent =
        "Thanks. If you meant to send this, email the address in the footer.";
    }
    return;
  }

  const alert = form.querySelector(".form-alert");
  const firstInvalid = validate(form, kind);
  if (firstInvalid) {
    hideStatus(form);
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

  applyAttribution(form);
  if (form.dataset.sending === "true") return;
  form.dataset.sending = "true";
  setBusy(form, true);
  showSending(form);

  const cardId = value(form, "card_id");
  if (kind === "visibility" && cardId) {
    fetch("/api/check-event", {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ cardId }),
    }).catch(() => undefined);
  }

  const notice = window.setTimeout(() => {
    showStillWaiting(form, kind);
  }, STILL_WAITING_MS);
  const controller = new AbortController();
  const giveUp = window.setTimeout(() => controller.abort(), GIVE_UP_MS);
  let sent = false;
  try {
    const response = await fetch("/api/lead", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload(form, kind)),
      signal: controller.signal,
    });
    const result = await readResult(response);
    if (result.ok) {
      sent = true;
      window.location.assign("/thanks");
      return;
    }
    showSendError(form, kind, result.message || "The note could not be sent.");
  } catch (error) {
    const slow = error instanceof DOMException && error.name === "AbortError";
    showSendError(
      form,
      kind,
      slow
        ? "The form took too long to answer. Your answers are still here."
        : "The form could not be reached. Try again.",
    );
  } finally {
    window.clearTimeout(notice);
    window.clearTimeout(giveUp);
    if (!sent) {
      form.dataset.sending = "false";
      setBusy(form, false);
    }
  }
}

function bind(form: HTMLFormElement): void {
  if (form.dataset.bound === "true") return;
  form.dataset.bound = "true";
  applyAttribution(form);
  form.addEventListener("submit", onSubmit);
}

document.querySelectorAll("form[data-lead-form]").forEach((node) => {
  if (node instanceof HTMLFormElement) bind(node);
});
