/**
 * HTTP client for the DineBook API: JSON and blob requests, cookie auth and error normalization.
 */

import axios from "axios";
import { queryClient } from "../app/queryClient.js";

// In development, use Vite's same-origin /api proxy so localhost and ngrok
// visitors both reach the backend. Set VITE_API_URL for separate deployments.
// `?.` keeps this module importable from Node tests, where import.meta.env is
// undefined; Vite still replaces it at build time.
export const API_BASE = (import.meta.env?.VITE_API_URL || "").replace(
  /\/$/,
  "",
);

/** Message shown when the API cannot be reached. */
export const NETWORK_ERROR_MESSAGE =
  "Can’t reach DineBook right now. Check that the service is running and try again.";

/**
 * Turns a FastAPI `detail` (a string, a validation-error list, or a
 * `{ code, message }` object) into a sentence that is safe to show users.
 * Without a detail or fallback the message is "", so callers' own
 * `error.message || "…"` wording still applies.
 */
export function apiErrorMessage(detail, fallbackMessage = "") {
  const fallback = fallbackMessage || "";
  if (typeof detail === "string") return detail || fallback;
  if (detail && !Array.isArray(detail) && typeof detail === "object") {
    return typeof detail.message === "string" && detail.message
      ? detail.message
      : fallback;
  }
  if (!Array.isArray(detail) || detail.length === 0) return fallback;

  const validationError = detail[0];
  const field = validationError?.loc?.at(-1);
  if (field === "email") return "Enter a valid email address.";
  if (
    field === "name" &&
    /letters and spaces/i.test(validationError?.msg || "")
  ) {
    return "Full name must contain letters and spaces only.";
  }
  if (field === "password" || field === "confirm_password") {
    return (
      (validationError?.msg || "")
        .replace(/^Value error,\s*/i, "")
        .replace(
          /^String should have at least \d+ characters$/i,
          "Use at least 8 characters for your password.",
        ) || fallback
    );
  }

  return (
    (validationError?.msg || "").replace(/^Value error,\s*/i, "") || fallback
  );
}

/** Builds the Error thrown for a non-2xx API response. */
export function apiError(status, data, fallbackMessage) {
  const detail = data && typeof data === "object" ? data.detail : undefined;
  const error = new Error(apiErrorMessage(detail, fallbackMessage));
  error.status = status;
  // Callers that branch on structured details (for example
  // `{ code: "email_verification_required" }`) read them from here.
  if (detail !== undefined) error.detail = detail;
  return error;
}

/** True when the backend rejected the session (signed out, expired or wrong role). */
export function isAuthError(error) {
  return error?.status === 401 || error?.status === 403;
}

/** True for a request the caller cancelled (AbortController or unmount). */
export function isAbortError(error) {
  return error?.name === "AbortError" || axios.isCancel(error);
}

function isFormData(body) {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

async function send(path, { body, ...options }) {
  try {
    return await axios.request({
      url: `${API_BASE}${path}`,
      ...options,
      withCredentials: true,
      validateStatus: () => true,
      data: body,
      headers: {
        ...(body && !isFormData(body)
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    });
  } catch (reason) {
    if (axios.isCancel(reason)) {
      reason.name = "AbortError";
      throw reason;
    }
    throw new Error(NETWORK_ERROR_MESSAGE, { cause: reason });
  }
}

/**
 * The single entry point for JSON API calls. Sends the session cookie, encodes
 * JSON bodies (FormData is passed through), and throws an Error whose
 * `message` is user-facing and whose `status`/`detail` mirror the response.
 */
export async function requestJson(
  path,
  { fallbackMessage, body, ...options } = {},
) {
  const response = await send(path, { body, ...options });
  const data = response.data || {};
  if (response.status < 200 || response.status >= 300) {
    throw apiError(response.status, data, fallbackMessage);
  }
  if (/\/api\/auth(?:\/[a-z-]+)?\/logout$/.test(path)) queryClient.clear();
  return data;
}

/**
 * Downloads a binary API response (documents, exports). Error bodies arrive as
 * Blobs too, so their JSON `detail` is decoded before building the Error.
 */
export async function requestBlob(path, { fallbackMessage, ...options } = {}) {
  const response = await send(path, { ...options, responseType: "blob" });
  if (response.status < 200 || response.status >= 300) {
    let data = {};
    try {
      data = JSON.parse(await response.data.text());
    } catch {
      // Non-JSON error body: use the fallback message.
    }
    throw apiError(response.status, data, fallbackMessage);
  }
  return response.data;
}
