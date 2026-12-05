/** Session checks for the staff portals: polling interval, timeout and suspension detection. */

import { isAuthError } from "./authApi.js";

/** How often signed-in staff portals re-check their session cookie. */
export const SESSION_CHECK_INTERVAL_MS = 50_000;
/** Session checks fail fast so a slow API never strands a loading screen. */
export const SESSION_CHECK_TIMEOUT_MS = 5000;

/** Return true when the error means the restaurant account is suspended. */
export function isSuspendedError(error) {
  return error?.status === 403 && /suspend/i.test(error?.message || "");
}

/**
 * Decides what a protected-route guard does when a session check fails.
 *
 * - 401/403: the backend rejected the cookie, so the user is signed out.
 * - Anything else (offline, timeout, 5xx) is transient: keep an established
 *   session and retry on the next interval, or, on the first check, show an
 *   error with a retry button instead of pretending the user signed out.
 */
export function resolveSessionCheckFailure(error, { hasSession }) {
  if (isAuthError(error)) {
    return { outcome: "signed-out", suspended: isSuspendedError(error) };
  }
  if (hasSession) return { outcome: "keep" };
  return {
    outcome: "error",
    message:
      error?.message || "Unable to check your account. Please try again.",
  };
}

/** The notice shown on a portal sign-in page after a forced sign-out. */
export function sessionEndNotice({ suspended, hadSession }) {
  if (suspended)
    return "Your restaurant has been suspended. You have been signed out.";
  if (hadSession) return "Your session has ended. Please sign in again.";
  return undefined;
}

/**
 * Outcome of a guest-only (sign-in page) session check. Only 401 means
 * "nobody is signed in"; any other failure lets the page render with an error.
 */
export function resolveGuestSessionFailure(error) {
  return error?.status === 401 ? "unauthenticated" : "error";
}
