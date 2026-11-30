import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { requestJson } from "../../lib/authApi.js";

const SESSION_TIMEOUT_MS = 5000;

export default function ManagerGuestOnlyRoute({ children }) {
  const [authState, setAuthState] = useState("loading");
  const [manager, setManager] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function checkSession() {
      let nextState = "error";
      let nextError = "";
      let nextManager = null;

      setAuthState("loading");
      setError("");

      try {
        const account = await requestJson("/api/auth/manager/me", {
          method: "GET",
          signal: controller.signal,
          timeout: SESSION_TIMEOUT_MS,
          fallbackMessage: "Unable to check manager session.",
        });
        nextManager = account;
        nextState = "authenticated";
      } catch (reason) {
        if (controller.signal.aborted) return;

        if (reason.status === 401) {
          nextState = "unauthenticated";
        } else {
          nextError = reason.message || "Unable to check manager session.";
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setManager(nextManager);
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
        <p>Checking manager session…</p>
      </main>
    );
  }

  if (authState === "authenticated") {
    return (
      <Navigate
        to="/manager/dashboard"
        replace
        state={{ verifiedManager: manager }}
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
