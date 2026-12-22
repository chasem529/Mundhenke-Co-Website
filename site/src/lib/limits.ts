/** Shared durations. The privacy page reads these so the copy cannot drift. */

/** Failed dashboard sign-ins before a lockout. */
export const LOGIN_FAILURE_LIMIT = 8;

/** How long a locked sign-in stays locked. */
export const LOGIN_LOCK_MS = 10 * 60 * 1000;

/** How long a card scan from the same network is not logged again. */
export const SCAN_COOLDOWN_MS = 15 * 60 * 1000;

/** Dashboard sign-in cookie lifetime. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;

/** How long a warm server keeps the card lookup in memory. */
export const CARD_LOOKUP_TTL_MS = 60 * 1000;

/** Lead notes from one network before the form pauses. */
export const LEAD_RATE_LIMIT = 5;

/** Window those lead notes are counted in. */
export const LEAD_RATE_WINDOW_MS = 10 * 60 * 1000;

/** Onboarding notes from one network before the form pauses. */
export const ONBOARDING_RATE_LIMIT = 5;

/** Window those onboarding notes are counted in. */
export const ONBOARDING_RATE_WINDOW_MS = 10 * 60 * 1000;

/** Technical access notes from one network before the form pauses. */
export const ACCESS_RATE_LIMIT = 5;

/** Window those technical access notes are counted in. */
export const ACCESS_RATE_WINDOW_MS = 10 * 60 * 1000;
