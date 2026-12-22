/**
 * Spots free text that looks like it discloses a credential, such as
 * "Password: example123", "Password - example123" or "login: pat". Shared by
 * the /access route and its browser script, so it has no imports.
 *
 * Every credential label is checked on its own. A labeled value counts as a
 * disclosure unless it is clearly a placeholder ("none", "2FA") or a sentence
 * about the problem ("Reset password: email never arrived"). Mentions without
 * a value ("forgot password", "I don't have the password, my web person
 * does") pass.
 */

/** Labels that only ever mean a secret. Bare "pass" is too common a word here. */
const SECRET = String.raw`(?:pass(?:word|wd|code|phrase)|pwd|pw|pin)`;
/** Any secret label, including the whole word "pass" ("pass: x"). */
const SECRET_ANY = String.raw`(?:${SECRET}|pass)`;
const LABEL = String.raw`(?:${SECRET_ANY}|log[\s-]?in|user[\s_-]?(?:name|id)|userid)`;

/**
 * Separators between a label and its value: ":", "=", "->", "=>", "→", an en
 * or em dash, or a hyphen with a space on at least one side (so "log-in" and
 * "password-protected" are not read as separators).
 */
const SEP = String.raw`(?:\s*(?:->|=>|[:=→–—])\s*|\s+-\s*|\s*-\s+)`;

/**
 * "password: x", "Password - x", "pwd=x", "login: x", "pass: x". Captures the
 * first token after the separator. Only that token is consumed, so every
 * label on a line is checked ("Login: pat Password: Summer2026!").
 */
const LABELED = new RegExp(String.raw`\b${LABEL}${SEP}(\S+)`, "gi");

/** "pwd example123", "password is hunter2", "pass is Secret99", "pin 4821". */
const BARE = new RegExp(
  String.raw`\b(?:${SECRET}\s+(?:(?:is|was)\s+)?|pass\s+(?:is|was)\s+)["'‘“]?([^\s"'’”]*[0-9!@#$%^&*~]\S*)`,
  "gi",
);

/** Trailing punctuation that is not part of a value: "none." or "N/A)". */
const TRAILING = /[.,;:!?)\]]+$/;

function bareWord(token: string): string {
  return token.replace(TRAILING, "").toLowerCase();
}

/**
 * A whole token that names a security feature, not a value: "2FA" or "mfa."
 * but not "2FA!secret".
 */
function isFeature(token: string): boolean {
  return /^(?:2fa|2-?step|2sv|mfa)$/.test(bareWord(token));
}

/** "password is 'hunter'": a quoted value. */
const QUOTED = new RegExp(
  String.raw`\b${SECRET_ANY}\s+(?:is|was)\s+["'‘“][^\s"'’”]`,
  "i",
);

/** Words after "password is" that describe the password rather than give it. */
const NOT_A_VALUE = new Set([
  "a", "an", "the", "my", "our", "his", "her", "their", "your", "its",
  "with", "on", "in", "at", "by", "for", "from", "to", "under", "through",
  "via", "inside", "somewhere", "here", "there", "not", "no", "unknown",
  "lost", "forgotten", "expired", "changed", "reset", "locked", "held",
  "kept", "managed", "saved", "stored", "shared", "owned", "controlled",
  "handled", "set", "required", "needed", "available", "missing", "wrong",
  "incorrect", "correct", "different", "same", "still", "also", "already",
  "probably", "maybe", "being", "been", "known", "only", "just", "too",
  "very", "really", "long", "old", "new", "case", "and", "or", "but",
  "what", "who", "whoever", "somebody", "someone",
  // Descriptions: "Password is hard to reset", "Password is unavailable".
  "hard", "easy", "difficult", "complicated", "complex", "confusing",
  "tricky", "impossible", "unavailable", "unclear", "invalid", "outdated",
  "weak", "strong", "simple", "short", "secure", "insecure", "compromised",
  "broken", "blocked", "disabled", "enabled", "inaccessible", "unusable",
  "unreadable", "temporary", "stale", "fine", "ok", "okay", "good", "bad",
  "nowhere", "written", "posted", "taped", "listed", "linked",
  "tied", "connected", "attached", "synced", "protected", "encrypted",
  "pending", "necessary",
]);

/** Answers after "password:" that are not a value: "password: none". */
const PLACEHOLDER = new Set([
  "none", "n/a", "na", "not", "no", "unknown", "2fa", "mfa", "2sv",
  "2-step", "2step", "tbd", "pending", "sent", "invited", "help", "yes",
  "ok", "?", "-", "--", "—", "...",
]);

/**
 * First words after "label:" that start a sentence rather than give a value:
 * articles, pronouns, auxiliaries and verbs, prepositions, and words that
 * describe the password. "Login: through our Google account", "Password: can't
 * find it", "Password: the same as the old site".
 */
const PROSE_START = new Set([
  "a", "an", "the", "my", "our", "his", "her", "their", "your", "its",
  "i", "we", "they", "he", "she", "it", "you", "someone", "somebody",
  "nobody", "whoever", "who", "what",
  "with", "on", "in", "at", "by", "for", "from", "to", "under", "through",
  "via", "inside", "somewhere", "here", "there",
  "is", "was", "are", "were", "be", "being", "been", "has", "have", "had",
  "do", "does", "did", "don't", "doesn't", "didn't", "can", "can't",
  "cannot", "could", "couldn't", "will", "won't", "would", "should",
  "need", "needs", "needed", "must", "may", "might", "isn't", "wasn't",
  "aren't", "haven't", "hasn't", "ask", "see", "check", "contact", "call",
  "please", "never", "forgot", "unsure", "still", "also", "already",
  "probably", "maybe", "same", "lost", "forgotten", "expired", "changed",
  "reset", "locked", "held", "kept", "managed", "saved", "stored",
  "shared", "owned", "controlled", "handled", "missing", "unavailable",
]);

/**
 * Words that mark the text after a label as a sentence describing a problem:
 * "Reset password: email never arrived".
 */
const PROSE_MARKER = new Set([
  "never", "not", "no", "arrived", "reset", "forgot", "forgotten",
  "working", "work", "works", "through", "via", "with", "sure", "know",
  "is", "was", "are", "has", "have", "isn't", "wasn't", "doesn't",
  "don't", "didn't", "can't", "won't", "cannot", "couldn't", "expired",
  "locked", "broken", "received", "missing", "lost", "needs", "need",
]);

/** A token with a letter or digit and also a digit or symbol: "hunter2", "pat@x.co", "1234". */
function valueLike(token: string): boolean {
  return /[A-Za-z0-9]/.test(token) && /[0-9!@#$%^&*~]/.test(token);
}

/**
 * Whether the text after "label:" gives a credential. It does unless it is
 * clearly innocent: a placeholder ("none", "N/A", "2FA") or a sentence about
 * the problem ("email never arrived", "through our Google account"). Lone
 * words ("pat") and passphrases ("correct horse battery staple") count as
 * values.
 */
function labeledValue(first: string, rest: string): boolean {
  const word = bareWord(first);
  if (PLACEHOLDER.has(word) || PLACEHOLDER.has(first.toLowerCase())) return false;
  if (PROSE_START.has(word)) return false;
  if (/[0-9!@#$%^&*~'"‘’“”]/.test(first)) return true;
  // A comma or semicolon right after the token closes the value: "Login: pat, ...".
  if (/[,;]$/.test(first)) return true;
  // Read the rest of the clause, up to punctuation that ends it.
  const clause = `${first}${rest}`.split(/[,;.()/\n]|\s[-–—]\s/)[0];
  const words = clause
    .split(/\s+/)
    .slice(0, 8)
    .map((item) => bareWord(item));
  return !words.some((item) => PROSE_MARKER.has(item));
}

// Plain "pass is <word>" is left out: "the pass is valid" is ordinary English.
const IS_WORD = new RegExp(
  String.raw`\b${SECRET}\s+(?:is|was)\s+([A-Za-z]+)\b`,
  "gi",
);

export function looksLikeCredential(text: string): boolean {
  if (!text) return false;
  if (QUOTED.test(text)) return true;
  for (const match of text.matchAll(LABELED)) {
    const after = (match.index ?? 0) + match[0].length;
    const lineEnd = text.indexOf("\n", after);
    const rest = text.slice(after, lineEnd === -1 ? undefined : lineEnd);
    if (labeledValue(match[1], rest)) return true;
  }
  for (const match of text.matchAll(BARE)) {
    if (valueLike(match[1]) && !isFeature(match[1])) return true;
  }
  for (const match of text.matchAll(IS_WORD)) {
    if (!NOT_A_VALUE.has(match[1].toLowerCase())) return true;
  }
  return false;
}

/** Friendly refusal naming the field, e.g. "The Website CMS note". */
export function credentialError(where: string): string {
  return `${where} looks like it includes a password or login. Please remove it. We never need a password. Choose “Need help setting it up” instead and we will sort out access with you.`;
}
