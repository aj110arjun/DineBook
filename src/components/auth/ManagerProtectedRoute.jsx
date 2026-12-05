/** Route guard for the manager portal: checks the session and the account's approval status. */

import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { requestJson } from "../../lib/authApi.js";
import {
  resolveSessionCheckFailure,
  SESSION_CHECK_INTERVAL_MS,
  SESSION_CHECK_TIMEOUT_MS,
  sessionEndNotice,
} from "../../lib/sessionGuard.js";
import NotificationSession from "../notifications/NotificationSession.jsx";
import { useAccountPreferences } from "../preferences/AccountPreferences.jsx";
import SessionCheckScreen from "./SessionCheckScreen.jsx";

/** Render manager pages only for a signed-in, approved manager; otherwise redirect. */
export default function ManagerProtectedRoute() {
  const location = useLocation();
  // The sign-in page hands over the account it just verified, so the first
  // render can skip an identical /me request.
  const verifiedManagerRef = useRef(location.state?.verifiedManager);
  const preferences = useAccountPreferences();
  const setPreferredManagerId = preferences?.setManagerId;
  const [checking, setChecking] = useState(() => !verifiedManagerRef.current);
  const [authenticated, setAuthenticated] = useState(() =>
    Boolean(verifiedManagerRef.current),
  );
  const [managerId, setManagerId] = useState(
    () => verifiedManagerRef.current?.id ?? null,
  );
  const [suspended, setSuspended] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // `hadSession` distinguishes a direct visit without a cookie (plain sign-in
  // redirect) from a cookie that expired after this guard confirmed it.
  const hadSession = useRef(Boolean(verifiedManagerRef.current));

  useEffect(() => {
    let active = true;

    async function checkManager() {
      try {
        const manager = await requestJson("/api/auth/manager/me", {
          method: "GET",
          timeout: SESSION_CHECK_TIMEOUT_MS,
          fallbackMessage:
            "Unable to check your manager account. Please try again.",
        });
        if (!active) return;
        setPreferredManagerId?.(manager.id);
        setManagerId(manager.id);
        setAuthenticated(true);
        setError("");
        hadSession.current = true;
        setChecking(false);
      } catch (reason) {
        if (!active) return;
        const failure = resolveSessionCheckFailure(reason, {
          hasSession: hadSession.current,
        });
        if (failure.outcome === "signed-out") {
          setAuthenticated(false);
          setSuspended(failure.suspended);
          setChecking(false);
        } else if (failure.outcome === "error") {
          setError(failure.message);
          setChecking(false);
        }
        // "keep": a transient failure while signed in; the next interval retries.
      }
    }

    if (verifiedManagerRef.current && attempt === 0) {
      setPreferredManagerId?.(verifiedManagerRef.current.id);
    } else {
      checkManager();
    }
    const timer = window.setInterval(checkManager, SESSION_CHECK_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [attempt, setPreferredManagerId]);

  if (checking)
    return <SessionCheckScreen message="Checking manager account…" />;

  if (error && !authenticated) {
    return (
      <SessionCheckScreen
        error={error}
        onRetry={() => {
          setError("");
          setChecking(true);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }

  if (!authenticated) {
    const notice = sessionEndNotice({
      suspended,
      hadSession: hadSession.current,
    });
    return (
      <Navigate
        to="/manager/login"
        replace
        state={notice ? { notice } : null}
      />
    );
  }

  return (
    <NotificationSession>
      <Outlet context={{ managerId }} />
    </NotificationSession>
  );
}
