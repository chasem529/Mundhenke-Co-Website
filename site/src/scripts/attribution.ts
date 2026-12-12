/**
 * First-touch postcard code (?c=) and UTM parameters.
 * Stored in localStorage and sessionStorage. A later visit does not replace a code already saved.
 */

export const POSTCARD_CODE_PATTERN = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const STORAGE_KEY = "mundhenke.attribution";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;

export type Attribution = {
  postcard_code: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_term: string;
  utm_content: string;
  landing_path: string;
  first_seen: string;
};

export function sanitizePostcardCode(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32)
    .replace(/-$/g, "");
  if (!POSTCARD_CODE_PATTERN.test(cleaned)) return "";
  if (cleaned.length < 2 || cleaned.length > 32) return "";
  return cleaned;
}

function sanitizeUtm(raw: string | null): string {
  if (!raw) return "";
  return raw.replace(/[\r\n\t]/g, " ").trim().slice(0, 100);
}

function emptyAttribution(): Attribution {
  return {
    postcard_code: "",
    utm_source: "",
    utm_medium: "",
    utm_campaign: "",
    utm_term: "",
    utm_content: "",
    landing_path: "",
    first_seen: "",
  };
}

function readRaw(storage: Storage): Attribution | null {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Attribution>;
    const next = emptyAttribution();
    next.postcard_code = sanitizePostcardCode(parsed.postcard_code ?? "");
    for (const key of UTM_KEYS) next[key] = sanitizeUtm(parsed[key] ?? "");
    next.landing_path = sanitizeUtm(parsed.landing_path ?? "").slice(0, 200);
    next.first_seen = sanitizeUtm(parsed.first_seen ?? "").slice(0, 40);
    return next;
  } catch {
    return null;
  }
}

function readStored(): Attribution | null {
  try {
    const local = readRaw(localStorage);
    if (local) return local;
  } catch {
    /* private mode */
  }
  try {
    return readRaw(sessionStorage);
  } catch {
    return null;
  }
}

function writeStored(value: Attribution): void {
  const json = JSON.stringify(value);
  try {
    localStorage.setItem(STORAGE_KEY, json);
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, json);
  } catch {
    /* ignore */
  }
}

export function captureAttribution(): Attribution {
  const params = new URLSearchParams(window.location.search);
  const incomingCode = sanitizePostcardCode(params.get("c"));
  const incomingUtms = {
    utm_source: sanitizeUtm(params.get("utm_source")),
    utm_medium: sanitizeUtm(params.get("utm_medium")),
    utm_campaign: sanitizeUtm(params.get("utm_campaign")),
    utm_term: sanitizeUtm(params.get("utm_term")),
    utm_content: sanitizeUtm(params.get("utm_content")),
  };
  const stored = readStored();
  const now = new Date().toISOString();

  if (!stored) {
    const created: Attribution = {
      ...emptyAttribution(),
      postcard_code: incomingCode,
      ...incomingUtms,
      landing_path: `${window.location.pathname}${window.location.search}`.slice(0, 200),
      first_seen: now,
    };
    writeStored(created);
    showPostcardNote(created.postcard_code);
    return created;
  }

  let changed = false;
  if (!stored.postcard_code && incomingCode) {
    stored.postcard_code = incomingCode;
    changed = true;
  }
  for (const key of UTM_KEYS) {
    if (!stored[key] && incomingUtms[key]) {
      stored[key] = incomingUtms[key];
      changed = true;
    }
  }
  if (changed) writeStored(stored);
  showPostcardNote(stored.postcard_code);
  return stored;
}

function showPostcardNote(code: string): void {
  const note = document.getElementById("postcard-note");
  if (!(note instanceof HTMLElement) || !code) return;
  note.hidden = false;
  note.textContent = `Postcard reference: ${code}`;
}

export function applyAttribution(form: HTMLFormElement): Attribution {
  const attribution = captureAttribution();
  const fields: Record<string, string> = {
    postcard_code: attribution.postcard_code,
    utm_source: attribution.utm_source,
    utm_medium: attribution.utm_medium,
    utm_campaign: attribution.utm_campaign,
    utm_term: attribution.utm_term,
    utm_content: attribution.utm_content,
    landing_path: attribution.landing_path,
  };
  for (const [name, fieldValue] of Object.entries(fields)) {
    const el = form.elements.namedItem(name);
    if (el instanceof HTMLInputElement) el.value = fieldValue;
  }
  return attribution;
}
