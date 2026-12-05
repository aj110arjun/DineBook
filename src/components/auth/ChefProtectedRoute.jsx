/** Route guard for the chef portal, including the forced first-login password change. */

import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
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

/**
 * Render chef pages only for a signed-in chef; send chefs who must change their password to that
 * page first.
 */
export default function ChefProtectedRoute() {
  const preferences = useAccountPreferences();
  const setPreferredChefId = preferences?.setChefId;
  const location = useLocation();
  const { pathname } = location;
  const verifiedChef = location.state?.verifiedChef;
  // undefined = checking; null = signed out; object = authenticated.
  const [chef, setChef] = useState(() => verifiedChef ?? undefined);
  const [suspended, setSuspended] = useState(false);
  const [error, setError] = useState("");
  const [sessionVersion, setSessionVersion] = useState(0);
  const pendingCheck = useRef(null);
  const hasVerifiedChefHandoff = useRef(Boolean(verifiedChef));
  // Mirrors `chef` for the async check, which must not re-run when it changes.
  const hasSession = useRef(Boolean(verifiedChef));

  useEffect(() => {
    if (hasVerifiedChefHandoff.current) {
      hasVerifiedChefHandoff.current = false;
      // The login page has just verified this cookie. Preserve the existing
      // periodic protection by scheduling the next verification rather than
      // immediately repeating the same request on the dashboard.
      const timer = window.setTimeout(
        () => setSessionVersion((version) => version + 1),
        SESSION_CHECK_INTERVAL_MS,
      );
      return () => window.clearTimeout(timer);
    }

    let active = true;
    let timer;

    async function checkChef() {
      // Share a pending check when React replays the effect in development.
      // A password change starts a fresh check with the new session cookie.
      if (pendingCheck.current?.version !== sessionVersion) {
        pendingCheck.current = {
          version: sessionVersion,
          request: requestJson("/api/chef/me", {
            timeout: SESSION_CHECK_TIMEOUT_MS,
            fallbackMessage:
              "Unable to check your chef account. Please try again.",
          }),
        };
      }
      const check = pendingCheck.current;
      try {
        const profile = await check.request;
        if (active) {
          hasSession.current = true;
          setError("");
          setChef(profile);
          timer = window.setTimeout(checkChef, SESSION_CHECK_INTERVAL_MS);
        }
      } catch (reason) {
        if (!active) return;
        const failure = resolveSessionCheckFailure(reason, {
          hasSession: hasSession.current,
        });
        if (failure.outcome === "signed-out") {
          hasSession.current = false;
          setSuspended(failure.suspended);
          setChef(null);
        } else if (failure.outcome === "keep") {
          // Transient failure while signed in: keep the session, retry later.
          timer = window.setTimeout(checkChef, SESSION_CHECK_INTERVAL_MS);
        } else {
          setError(failure.message);
        }
      } finally {
        if (pendingCheck.current === check) pendingCheck.current = null;
      }
    }
    checkChef();

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [sessionVersion]);

  const chefId = chef?.id;
  const mustChangePassword = chef?.must_change_password;
  useEffect(() => {
    setPreferredChefId?.(
      chefId && !mustChangePassword && pathname !== "/chef/change-password"
        ? chefId
        : null,
    );
  }, [chefId, mustChangePassword, pathname, setPreferredChefId]);

  const refreshChef = useCallback(() => {
    hasSession.current = false;
    setError("");
    setChef(undefined);
    setSessionVersion((version) => version + 1);
  }, []);

  const updateChefProfile = useCallback((profile) => {
    setChef((current) =>
      current?.id === profile.id
        ? {
            ...current,
            name: profile.name,
            phone: profile.phone,
            avatar_url: profile.avatar_url,
          }
        : current,
    );
  }, []);

  if (chef === undefined && error) {
    return <SessionCheckScreen error={error} onRetry={refreshChef} />;
  }
  if (chef === undefined)
    return <SessionCheckScreen message="Checking chef account…" />;
  if (!chef)
    return (
      <Navigate
        to="/chef/login"
        replace
        state={{ notice: sessionEndNotice({ suspended, hadSession: true }) }}
      />
    );
  if (chef.must_change_password && pathname !== "/chef/change-password") {
    return <Navigate to="/chef/change-password" replace />;
  }
  if (!chef.must_change_password && pathname === "/chef/change-password") {
    return <Navigate to="/chef/dashboard" replace />;
  }
  const outlet = <Outlet context={{ chef, refreshChef, updateChefProfile }} />;
  return chef.must_change_password ? (
    outlet
  ) : (
    <NotificationSession key={chef.id}>{outlet}</NotificationSession>
  );
}
