import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { requestJson } from "../../lib/authApi.js";
import NotificationSession from "../notifications/NotificationSession.jsx";
import { useAccountPreferences } from "../preferences/AccountPreferences.jsx";

export default function ManagerProtectedRoute() {
  const location = useLocation();
  const verifiedManagerRef = useRef(location.state?.verifiedManager);
  const preferences = useAccountPreferences();
  const [checking, setChecking] = useState(() => !verifiedManagerRef.current);
  const [authenticated, setAuthenticated] = useState(() => Boolean(verifiedManagerRef.current));
  const [managerId, setManagerId] = useState(() => verifiedManagerRef.current?.id ?? null);
  const [suspended, setSuspended] = useState(false);
  const hadSession = useRef(Boolean(verifiedManagerRef.current));

  useEffect(() => {
    let active = true;

    async function checkManager(initial = false) {
      try {
        const manager = await requestJson("/api/auth/manager/me", {
          method: "GET",
          timeout: 5000,
          fallbackMessage: "Manager authentication required.",
        });

        if (active) {
          preferences?.setManagerId(manager.id);
          setManagerId(manager.id);
          setAuthenticated(true);
          hadSession.current = true;
          if (initial) setChecking(false);
        }
      } catch (error) {
        if (active) {
          setAuthenticated(false);
          setSuspended(/suspend/i.test(error.message));
          // A direct visit to a protected URL with no cookie is simply a sign-in
          // redirect, not an expired session. `hadSession` distinguishes that
          // from a cookie expiring after this guard confirmed authentication.
          setChecking(false);
        }
      }
    }

    if (verifiedManagerRef.current) {
      preferences?.setManagerId(verifiedManagerRef.current.id);
    } else {
      checkManager(true);
    }
    const timer = window.setInterval(() => checkManager(false), 50000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  if (checking) {
    return (
      <main className="landing-loading" aria-live="polite">
        <span className="loading-mark">D</span>
        <p>Checking manager account…</p>
      </main>
    );
  }

  if (!authenticated) {
    const notice = suspended
      ? "Your restaurant has been suspended. You have been signed out."
      : hadSession.current
        ? "Your session has ended. Please sign in again."
        : undefined;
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
