/** Google sign-in button for customers (opens the OAuth flow in a popup). */

import { useEffect, useRef } from "react";
import { API_BASE } from "../../lib/authApi.js";

/** Start Google sign-in in a popup and report the outcome through `onSuccess` or `onError`. */
export default function GoogleSignInButton({
  onSuccess,
  onError,
  className = "",
  endpoint = "/api/auth/customer/google/login",
  messageType = "dinebook-google-auth",
  label = "Continue with Google",
}) {
  const popup = useRef(null);
  const finishTimer = useRef(null);
  const callbacks = useRef({ onSuccess, onError });
  callbacks.current = { onSuccess, onError };

  useEffect(() => {
    // The callback document is served by the API, not this Vercel origin.
    // Restrict messages to the exact origin that opened the OAuth popup.
    const callbackOrigin = new URL(
      `${API_BASE}${endpoint}`,
      window.location.origin,
    ).origin;

    function receiveResult(event) {
      if (
        event.origin !== callbackOrigin ||
        event.source !== popup.current ||
        event.data?.type !== messageType
      )
        return;
      if (finishTimer.current) window.clearTimeout(finishTimer.current);
      finishTimer.current = null;
      popup.current = null;
      if (event.data.status === "success") callbacks.current.onSuccess?.();
      else if (event.data.status === "cancelled")
        callbacks.current.onError?.("Google sign-in was cancelled.");
      else if (event.data.status === "unavailable")
        callbacks.current.onError?.(
          "This Google account cannot sign in as a customer.",
        );
      else
        callbacks.current.onError?.(
          "Google sign-in could not be completed. Please try again.",
        );
    }
    window.addEventListener("message", receiveResult);
    return () => {
      window.removeEventListener("message", receiveResult);
      if (finishTimer.current) window.clearTimeout(finishTimer.current);
    };
  }, [endpoint, messageType]);

  function openGoogleSignIn() {
    callbacks.current.onError?.("");
    const width = 520;
    const height = 680;
    const left = Math.max(
      0,
      Math.round(window.screenX + (window.outerWidth - width) / 2),
    );
    const top = Math.max(
      0,
      Math.round(window.screenY + (window.outerHeight - height) / 2),
    );
    const authPopup = window.open(
      `${API_BASE}${endpoint}`,
      "dinebook-google-sign-in",
      `popup=yes,width=${width},height=${height},left=${left},top=${top}`,
    );
    if (!authPopup) {
      callbacks.current.onError?.(
        "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.",
      );
      return;
    }
    popup.current = authPopup;
    authPopup.focus();
    if (finishTimer.current) window.clearTimeout(finishTimer.current);
    // Do not poll popup.closed. Google documents can be cross-origin isolated,
    // which makes that access noisy and unreliable (COOP warnings). Google
    // cancellation is reported by the callback; this covers a manually closed
    // popup or another flow that never reaches it.
    finishTimer.current = window.setTimeout(() => {
      popup.current = null;
      finishTimer.current = null;
      callbacks.current.onError?.(
        "Google sign-in did not finish. If you closed the Google window, please try again.",
      );
    }, 120000);
  }

  return (
    <button
      className={
        className ||
        "flex h-12 w-full items-center justify-center gap-3 rounded-lg border border-stone-200 bg-white text-sm font-semibold text-ink shadow-sm transition hover:bg-stone-50 focus:outline-none focus:ring-4 focus:ring-wine/10"
      }
      type="button"
      onClick={openGoogleSignIn}
    >
      <span className="font-bold text-base" aria-hidden="true">
        G
      </span>
      {label}
    </button>
  );
}
