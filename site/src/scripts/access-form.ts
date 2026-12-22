/**
 * Checks the Step 2 technical access form, then posts JSON to /api/access.
 * A confirmed send replaces the form with a thank-you. A refusal keeps the
 * answers. The button stays off while the request is open. There is no
 * password field, and nothing here ever asks for one. Text that looks like
 * a password or login is refused before sending (the server checks too).
 */

import { credentialError, looksLikeCredential } from "../lib/credentials";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOTE_MAX = 500;

function field(
  form: HTMLFormElement,
  name: string,
): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null {
  const el = form.elements.namedItem(name);
  if (el instanceof RadioNodeList) {
    const first = el.item(0);
    if (first instanceof HTMLInputElement) return first;
    return null;
  }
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
  const el = form.elements.namedItem(name);
  if (el instanceof RadioNodeList) return el.value.trim();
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

type ToolSection = {
  status: string;
  note: string;
  choice: string;
  choiceLabel: string;
  name: string;
};

function toolSections(form: HTMLFormElement): ToolSection[] {
  const tools: ToolSection[] = [];
  form.querySelectorAll("fieldset[data-field$='Status']").forEach((node) => {
    const status = node.getAttribute("data-field") ?? "";
    const legend = node.querySelector("legend")?.textContent ?? "";
    const name = legend.replace(/\s*status\s*$/i, "").trim();
    const choice = status.replace(/Status$/, "Choice");
    const label = form.querySelector(`[data-field="${choice}"] label`);
    const choiceLabel = label
      ? (label.textContent ?? "").replace(/\(optional\)/i, "").trim()
      : "";
    tools.push({
      status,
      note: status.replace(/Status$/, "Note"),
      choice: choiceLabel ? choice : "",
      choiceLabel,
      name,
    });
  });
  return tools;
}

function validate(form: HTMLFormElement): string | null {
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

  requireText("business", "the business name", 2, 120);
  requireText("name", "the contact name", 2, 120);
  const email = value(form, "email");
  if (!EMAIL_RE.test(email) || email.length > 200)
    errors.push({ name: "email", message: "Enter a valid email address." });

  for (const tool of toolSections(form)) {
    if (!value(form, tool.status))
      errors.push({
        name: tool.status,
        message: `Choose a status for ${tool.name}.`,
      });
    const note = value(form, tool.note);
    if (note.length > NOTE_MAX)
      errors.push({ name: tool.note, message: "That note is too long." });
    else if (looksLikeCredential(note))
      errors.push({ name: tool.note, message: credentialError("This note") });
  }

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

const STATUS_TEXT: Record<string, string> = {
  invited: "Already invited",
  none: "Don't have this yet",
  help: "Need help setting it up",
};

type Snapshot = Record<string, string>;

/**
 * Builds the fallback email draft from the given values: the snapshot that
 * was sent when a send fails, then the live form after any later edit (see
 * refreshFallback). Notes are checked again, and one that looks like a
 * credential is left out.
 */
function mailtoHref(
  form: HTMLFormElement,
  sentValues: Snapshot,
  email: string,
): string {
  const get = (name: string) => (sentValues[name] ?? "").trim();
  const business = get("business");
  const subject = `Technical access (Step 2): ${business}`;
  const lines = [
    `Business: ${business}`,
    `Contact: ${get("name")}`,
    `Email: ${get("email")}`,
    "",
  ];
  for (const tool of toolSections(form)) {
    const status = STATUS_TEXT[get(tool.status)] ?? "Not chosen";
    lines.push(`${tool.name}: ${status}`);
    if (tool.choice)
      lines.push(`  ${tool.choiceLabel}: ${get(tool.choice) || "Not chosen"}`);
    const note = get(tool.note).replace(/\s+/g, " ");
    if (note && looksLikeCredential(note))
      lines.push("  Note: (left out: it looked like a password or login)");
    else if (note) lines.push(`  Note: ${note}`);
  }
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
}

const STILL_WAITING_MS = 8000;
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

function payload(form: HTMLFormElement): Record<string, string> {
  const body: Record<string, string> = {};
  const data = new FormData(form);
  for (const [key, item] of data.entries()) {
    if (typeof item !== "string") continue;
    body[key] = item;
  }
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

function addParagraph(parent: HTMLElement, text: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.textContent = text;
  parent.appendChild(p);
  return p;
}

function showSending(form: HTMLFormElement): void {
  const status = statusBox(form);
  if (!status) return;
  clear(status);
  status.hidden = false;
  status.dataset.state = "sending";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  addParagraph(status, "Sending your access update...");
}

function showSendError(
  form: HTMLFormElement,
  sentValues: Snapshot,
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
    "The form was not sent. Your answers are still here. Try again, or email the details.",
  );
  if (detail) addParagraph(status, detail);
  const fallbackEmail = form.dataset.email || "";
  if (fallbackEmail) {
    const or = document.createElement("p");
    or.append("Or ");
    const link = document.createElement("a");
    link.dataset.fallback = fallbackEmail;
    link.href = mailtoHref(form, sentValues, fallbackEmail);
    link.textContent = `email ${fallbackEmail}`;
    or.append(link);
    or.append(" instead.");
    status.appendChild(or);
  }
  status.focus();
}

function showStillWaiting(form: HTMLFormElement): void {
  const status = statusBox(form);
  if (!status || status.dataset.state === "waiting") return;
  clear(status);
  status.hidden = false;
  status.dataset.state = "waiting";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  addParagraph(
    status,
    "This is still sending. Your answers are here. The button stays off so the form is not sent twice.",
  );
}

function showConfirmation(form: HTMLFormElement): void {
  const card = form.closest(".onboard-shell") ?? form.parentElement;
  const confirm = document.createElement("div");
  confirm.className = "onboard-confirm";
  confirm.setAttribute("role", "status");
  confirm.tabIndex = -1;
  const kicker = document.createElement("p");
  kicker.className = "kicker";
  kicker.textContent = "Received";
  const heading = document.createElement("h2");
  heading.textContent = "Thanks. Your access update is in.";
  const next = document.createElement("p");
  next.className = "lede";
  next.textContent =
    "We will accept the invites you sent and follow up by email on anything marked as needing help.";
  const note = document.createElement("p");
  note.className = "fine";
  note.textContent =
    "You can send any remaining invites whenever you are ready. We never need a password.";
  confirm.append(kicker, heading, next, note);
  form.hidden = true;
  card?.appendChild(confirm);
  confirm.focus();
}

async function onSubmit(event: Event): Promise<void> {
  const form = event.currentTarget;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();

  if (value(form, "_honey")) {
    showConfirmation(form);
    return;
  }

  const alert = form.querySelector(".form-alert");
  const firstInvalid = validate(form);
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

  if (form.dataset.sending === "true") return;
  form.dataset.sending = "true";
  setBusy(form, true);
  showSending(form);

  const notice = window.setTimeout(() => {
    showStillWaiting(form);
  }, STILL_WAITING_MS);
  // Capture what was validated now. The request body and any fallback
  // email draft both use this, not whatever the form holds later.
  const snapshot = payload(form);
  const controller = new AbortController();
  const giveUp = window.setTimeout(() => controller.abort(), GIVE_UP_MS);
  let sent = false;
  try {
    const response = await fetch("/api/access", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(snapshot),
      signal: controller.signal,
    });
    const result = await readResult(response);
    if (result.ok) {
      sent = true;
      showConfirmation(form);
      return;
    }
    showSendError(form, snapshot, result.message || "The form could not be sent.");
  } catch (error) {
    const slow = error instanceof DOMException && error.name === "AbortError";
    showSendError(
      form,
      snapshot,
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

function clearEditedError(form: HTMLFormElement, event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const wrap = target.closest("[data-field]");
  const name = wrap?.getAttribute("data-field");
  if (name) setFieldError(form, name, "");
}

/**
 * After a failed send, keeps the fallback email draft in step with the form:
 * any edit rebuilds it from the current answers, so it never offers a stale
 * snapshot. The same credential check applies.
 */
function refreshFallback(form: HTMLFormElement): void {
  const link = statusBox(form)?.querySelector("a[data-fallback]");
  if (!(link instanceof HTMLAnchorElement)) return;
  const fallbackEmail = link.dataset.fallback ?? "";
  if (fallbackEmail) link.href = mailtoHref(form, payload(form), fallbackEmail);
}

function onEdit(form: HTMLFormElement, event: Event): void {
  clearEditedError(form, event);
  refreshFallback(form);
}

function bind(form: HTMLFormElement): void {
  if (form.dataset.bound === "true") return;
  form.dataset.bound = "true";
  // The markup keeps native validation for visitors without JavaScript.
  // With JavaScript, this script validates and shows inline errors instead.
  form.noValidate = true;
  form.addEventListener("submit", onSubmit);
  form.addEventListener("change", (event) => onEdit(form, event));
  form.addEventListener("input", (event) => onEdit(form, event));
}

document.querySelectorAll("form[data-access-form]").forEach((node) => {
  if (node instanceof HTMLFormElement) bind(node);
});

export {};
