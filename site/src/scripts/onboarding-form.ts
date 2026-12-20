/**
 * Checks the onboarding form, then posts JSON to /api/onboarding.
 * A confirmed send replaces the form with next steps. A refusal keeps the
 * answers. The button stays off while the request is open.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NO_SITE_RE =
  /^(none|n\/a|na|no website|no site|i don't have one|i dont have one)$/i;

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function validHttpUrl(value: string, max = 300): boolean {
  const v = value.trim();
  if (!v || /\s/.test(v) || v.length > max) return false;
  if (/^(javascript|data|vbscript):/i.test(v)) return false;
  try {
    const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    return url.hostname.includes(".");
  } catch {
    return false;
  }
}

function validWebsite(value: string): boolean {
  const v = value.trim();
  if (NO_SITE_RE.test(v)) return true;
  return validHttpUrl(v, 200);
}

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
  requireText("name", "the primary contact name", 2, 120);
  const email = value(form, "email");
  if (!EMAIL_RE.test(email) || email.length > 200)
    errors.push({ name: "email", message: "Enter a valid email address." });
  const phoneDigits = digits(value(form, "phone"));
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    errors.push({
      name: "phone",
      message: "Enter a phone number with at least 10 digits.",
    });
  }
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
  requireText("address", "the street address", 5, 200);
  requireText("hours", "the hours of operation", 2, 500);
  requireText("serviceArea", "the cities or counties served", 2, 400);
  requireText("services", "the top services", 10, 2000);
  requireText("idealCustomer", "the ideal customer or highest-margin jobs", 8, 1500);
  requireText("competitors", "the top local competitors", 3, 800);
  requireText(
    "differentiators",
    "key differentiators, years in business, licenses, or awards",
    8,
    1500,
  );
  if (!value(form, "platform"))
    errors.push({ name: "platform", message: "Choose the website platform." });
  if (!value(form, "accessPreference"))
    errors.push({
      name: "accessPreference",
      message: "Choose how we should get website access.",
    });
  const webName = value(form, "webContactName");
  if (webName && (webName.length < 2 || webName.length > 120)) {
    errors.push({
      name: "webContactName",
      message:
        webName.length < 2
          ? "Enter the web contact name, or leave it blank."
          : "The web contact name is too long.",
    });
  }
  const webEmail = value(form, "webContactEmail");
  if (webEmail && (!EMAIL_RE.test(webEmail) || webEmail.length > 200)) {
    errors.push({
      name: "webContactEmail",
      message: "Enter a valid web contact email, or leave it blank.",
    });
  }
  if (!value(form, "gbpStatus"))
    errors.push({
      name: "gbpStatus",
      message: "Choose the Google Business Profile status.",
    });
  for (const [name, label] of [
    ["socialFacebook", "Facebook"],
    ["socialInstagram", "Instagram"],
    ["socialLinkedin", "LinkedIn"],
    ["socialOther", "social"],
    ["assetsUrl", "logo or photos folder"],
  ] as const) {
    const link = value(form, name);
    if (link && !validHttpUrl(link)) {
      errors.push({
        name,
        message: `Enter a full ${label} link, or leave it blank.`,
      });
    }
  }
  if (value(form, "notes").length > 4000)
    errors.push({ name: "notes", message: "That note is too long." });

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

function mailtoHref(form: HTMLFormElement, email: string): string {
  const business = value(form, "business");
  const subject = `Client onboarding: ${business}`;
  const body = [
    `Business: ${value(form, "business")}`,
    `Contact: ${value(form, "name")}`,
    `Email: ${value(form, "email")}`,
    `Phone: ${value(form, "phone")}`,
  ].join("\n");
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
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
  addParagraph(status, "Sending your onboarding notes...");
}

function showSendError(form: HTMLFormElement, detail: string): void {
  const status = statusBox(form);
  if (!status) return;
  clear(status);
  status.hidden = false;
  status.dataset.state = "error";
  status.setAttribute("role", "alert");
  status.setAttribute("aria-live", "assertive");
  addParagraph(
    status,
    "The form was not sent. Your answers are still here. Try again, or email the notes.",
  );
  if (detail) addParagraph(status, detail);
  const fallbackEmail = form.dataset.email || "";
  if (fallbackEmail) {
    const or = document.createElement("p");
    or.append("Or ");
    const link = document.createElement("a");
    link.href = mailtoHref(form, fallbackEmail);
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
  heading.textContent = "Onboarding received.";
  const next = document.createElement("p");
  next.className = "lede";
  next.textContent =
    "We will run a baseline AI visibility audit within 48 hours, then follow up to schedule a kickoff.";
  const note = document.createElement("p");
  note.className = "fine";
  note.textContent =
    "If you chose to invite us on Google Business Profile or the website, you can send that invite whenever you are ready. We never need a password.";
  confirm.append(kicker, heading, next, note);
  form.hidden = true;
  card?.appendChild(confirm);
  confirm.focus();
}

function syncWebPerson(form: HTMLFormElement): void {
  const box = form.querySelector("[data-web-person]");
  if (!(box instanceof HTMLElement)) return;
  box.hidden = value(form, "accessPreference") !== "web-person";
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
  const controller = new AbortController();
  const giveUp = window.setTimeout(() => controller.abort(), GIVE_UP_MS);
  let sent = false;
  try {
    const response = await fetch("/api/onboarding", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload(form)),
      signal: controller.signal,
    });
    const result = await readResult(response);
    if (result.ok) {
      sent = true;
      showConfirmation(form);
      return;
    }
    showSendError(form, result.message || "The form could not be sent.");
  } catch (error) {
    const slow = error instanceof DOMException && error.name === "AbortError";
    showSendError(
      form,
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

function bind(form: HTMLFormElement): void {
  if (form.dataset.bound === "true") return;
  form.dataset.bound = "true";
  form.addEventListener("submit", onSubmit);
  form.addEventListener("change", (event) => {
    syncWebPerson(form);
    clearEditedError(form, event);
  });
  form.addEventListener("input", (event) => clearEditedError(form, event));
  syncWebPerson(form);
}

document.querySelectorAll("form[data-onboarding-form]").forEach((node) => {
  if (node instanceof HTMLFormElement) bind(node);
});
