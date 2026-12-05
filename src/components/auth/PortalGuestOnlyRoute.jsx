/** Shared guest-only route for staff portals: redirects when a session already exists. */

import { cloneElement, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { requestJson } from "../../lib/authApi.js";
import {
  resolveGuestSessionFailure,
  SESSION_CHECK_TIMEOUT_MS,
} from "../../lib/sessionGuard.js";
import SessionCheckScreen from "./SessionCheckScreen.jsx";

/**
 * Wraps a staff portal sign-in page. A visitor who is already signed in is sent
 * to the portal with the verified account in `location.state[stateKey]`, so the
 * protected route can skip an identical `/me` request. When the check fails
 * for a reason other than 401 the page still renders, receiving `sessionError`
 * and `retrySessionCheck` props.
 */
export default function PortalGuestOnlyRoute({
  children,
  sessionPath,
  redirectTo,
  stateKey,
  checkingMessage,
  fallbackMessage,
  errorMessage,
}) {
  const [authState, setAuthState] = useState("loading");
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setAuthState("loading");
    setError("");

    requestJson(sessionPath, {
      method: "GET",
      signal: controller.signal,
      timeout: SESSION_CHECK_TIMEOUT_MS,
      fallbackMessage,
    })
      .then((verified) => {
        if (controller.signal.aborted) return;
        setAccount(verified);
        setAuthState("authenticated");
      })
      .catch((reason) => {
        // An aborted request belongs to an unmounted or superseded check.
        if (controller.signal.aborted) return;
        const outcome = resolveGuestSessionFailure(reason);
        setAccount(null);
        setError(
          outcome === "error"
            ? errorMessage || reason.message || fallbackMessage
            : "",
        );
        setAuthState(outcome);
      });

    return () => controller.abort();
  }, [attempt, sessionPath, fallbackMessage, errorMessage]);

  if (authState === "loading")
    return <SessionCheckScreen message={checkingMessage} />;

  if (authState === "authenticated") {
    return <Navigate to={redirectTo} replace state={{ [stateKey]: account }} />;
  }

  if (authState === "error") {
    return cloneElement(children, {
      sessionError: error,
      retrySessionCheck: () => setAttempt((value) => value + 1),
    });
  }

  return children;
}
