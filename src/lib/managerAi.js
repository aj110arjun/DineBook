/** Manager AI assistant helpers: requests, errors, safe links and summaries. */

import { requestJson } from "./authApi.js";
import { supportErrorMessage, supportSummary } from "./customerAi.js";

// Backslashes and control characters are never valid in an in-app link.
// eslint-disable-next-line no-control-regex -- matching them is the purpose
const UNSAFE_PATH_CHARACTERS = /[\\\x00-\x1f]/;

/** Send a JSON request to a manager AI endpoint. */
export const managerAiJson = (path, options = {}) =>
  requestJson(`/api/manager/ai${path}`, {
    timeout: 10000,
    fallbackMessage: "Manager support is unavailable. Please try again.",
    ...options,
  });

/** Return a user-facing message for a failed manager AI request. */
export function managerAiError(reason) {
  if (reason.status === 403)
    return "Manager access is unavailable. Check your account and restaurant approval, then sign in again.";
  return supportErrorMessage(reason);
}

/** Return a safe in-app manager link, or an empty string otherwise. */
export function safeManagerHref(value) {
  if (
    typeof value !== "string" ||
    !/^\/manager(?:\/[a-zA-Z0-9/?#=&%._~-]*)?$/.test(value)
  )
    return null;
  try {
    const path = decodeURIComponent(value.split(/[?#]/)[0]);
    if (
      path.split("/").some((part) => [".", ".."].includes(part)) ||
      UNSAFE_PATH_CHARACTERS.test(path)
    )
      return null;
    return value;
  } catch {
    return null;
  }
}

/** Build a plain-text summary of a manager AI conversation. */
export function managerAiSummary(messages) {
  return supportSummary(messages).replace(
    "DineBook customer support summary",
    "DineBook manager support summary",
  );
}
