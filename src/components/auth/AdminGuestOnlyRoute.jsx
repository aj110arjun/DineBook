import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { requestJson } from "../../lib/authApi.js";

const SESSION_TIMEOUT_MS = 5000;

// The admin sign-in page must distinguish an expected unauthenticated response
// from a connection failure. Treating both as a generic failed request used to
// leave the page waiting for the browser's much longer default request timeout.
export default function AdminGuestOnlyRoute({ children }) {
  const [authState, setAuthState] = useState("loading");
  const [admin, setAdmin] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function checkSession() {
      let nextState = "error";
      let nextError = "";
      let nextAdmin = null;

      setAuthState("loading");
      setError("");

      try {
        const account = await requestJson("/api/auth/admin/me", {
          method: "GET",
          signal: controller.signal,
          timeout: SESSION_TIMEOUT_MS,
          fallbackMessage: "Unable to check administrator session.",
        });
        nextAdmin = account;
        nextState = "authenticated";
      } catch (reason) {
        if (controller.signal.aborted) return;

        if (reason.status === 401) {
          nextState = "unauthenticated";
        } else {
          nextError = reason.message || "Unable to check administrator session.";
        }
      } finally {
        // A request must always leave the loading state unless this component
        // was unmounted and its request deliberately aborted.
        if (active && !controller.signal.aborted) {
          setAdmin(nextAdmin);
          setError(nextError);
          setAuthState(nextState);
        }
      }
    }

    checkSession();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  if (authState === "loading") {
    return (
      <main className="landing-loading" aria-live="polite">
        <span className="loading-mark">D</span>
        <p>Checking administrator session…</p>
      </main>
    );
  }

  if (authState === "authenticated") {
    // The protected route consumes this just-verified account on arrival, so
    // a successful visit to /admin/login does not immediately make a second
    // identical /me request before rendering the dashboard.
    return (
      <Navigate
        to="/admin/dashboard"
        replace
        state={{ verifiedAdmin: admin }}
      />
    );
  }

  if (authState === "error") {
    return (
      <main className="landing-loading" aria-live="polite">
        <p role="alert">{error}</p>
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      </main>
    );
  }

  return children;
}
