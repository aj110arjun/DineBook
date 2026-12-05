/** Route guard for the admin portal: checks the session and provides it to child pages. */

import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { isAuthError, requestJson } from "../../lib/authApi.js";
import { SESSION_CHECK_TIMEOUT_MS } from "../../lib/sessionGuard.js";
import { AdminSessionContext } from "../admin/AdminSessionContext.jsx";
import SessionCheckScreen from "./SessionCheckScreen.jsx";
import NotificationSession from "../notifications/NotificationSession.jsx";
import { useAccountPreferences } from "../preferences/AccountPreferences.jsx";

/** Render admin pages only for a signed-in administrator; otherwise redirect to sign-in. */
export default function AdminProtectedRoute({ children }) {
  const location = useLocation();
  const { pathname } = location;
  const { setAdminId } = useAccountPreferences();
  // undefined = checking; null = signed out; object = authenticated.
  const [admin, setAdmin] = useState(
    () => location.state?.verifiedAdmin ?? undefined,
  );
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const hasVerifiedAdminHandoff = useRef(
    Boolean(location.state?.verifiedAdmin),
  );

  useEffect(() => {
    if (hasVerifiedAdminHandoff.current) {
      hasVerifiedAdminHandoff.current = false;
      return;
    }

    const controller = new AbortController();

    // Keep the verified shell while repeating the existing check on navigation.
    setAdmin((current) => current || undefined);
    setError("");

    requestJson("/api/auth/admin/me", {
      signal: controller.signal,
      timeout: SESSION_CHECK_TIMEOUT_MS,
      fallbackMessage: "Unable to check administrator access.",
    })
      .then((account) => {
        if (!controller.signal.aborted) {
          setAdmin(account);
        }
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;

        if (isAuthError(reason)) {
          setAdmin(null);
        } else {
          setError(reason.message);
        }
      });

    return () => controller.abort();
  }, [attempt, pathname]);

  const updateAdminProfile = useCallback((profile) => {
    setAdmin((current) =>
      current?.id === profile.id ? { ...current, ...profile } : current,
    );
  }, []);

  const clearAdmin = useCallback(() => {
    setAdmin(null);
  }, []);

  useEffect(() => {
    setAdminId(admin?.id ?? null);
    return () => setAdminId(null);
  }, [admin?.id, setAdminId]);

  if (error) {
    return (
      <SessionCheckScreen
        error={error}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    );
  }

  if (admin === undefined) {
    return <SessionCheckScreen message="Checking administrator access…" />;
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }

  return (
    <AdminSessionContext.Provider
      value={{ admin, updateAdminProfile, clearAdmin }}
    >
      <NotificationSession key={admin.id}>
        {children || <Outlet />}
      </NotificationSession>
    </AdminSessionContext.Provider>
  );
}
