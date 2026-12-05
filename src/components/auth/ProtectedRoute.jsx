/** Route guard for customer pages: checks the session and stores the customer in Redux. */

import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { demoCustomer } from "../../data/demoCustomer.js";
import { isAuthError, requestJson } from "../../lib/authApi.js";
import { isDemoCustomerSession } from "../../lib/demoSession.js";
import SessionCheckScreen from "./SessionCheckScreen.jsx";
import { useDispatch } from "react-redux";
import {
  setCustomerSession,
  clearCustomerSession,
} from "../../state/customerSession.js";

let pendingSession;
function loadSession() {
  pendingSession ??= requestJson("/api/customer/me").finally(() => {
    pendingSession = null;
  });
  return pendingSession;
}

/**
 * Render customer pages only for a signed-in customer; otherwise redirect to sign-in with a return
 * path.
 */
export default function ProtectedRoute({ children }) {
  const location = useLocation();
  const dispatch = useDispatch();
  const [signedIn, setSignedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const demo = isDemoCustomerSession();

    // Check authenticated customer
    (demo ? Promise.resolve(demoCustomer) : loadSession())
      .then((user) => {
        if (active) {
          dispatch(setCustomerSession(user));
          setSignedIn(true);
        }
      })
      .catch((reason) => {
        if (active) {
          if (isAuthError(reason)) {
            dispatch(clearCustomerSession());
            setSignedIn(false);
          } else {
            setError(reason.message || "Unable to load your account.");
          }
        }
      })
      .finally(() => {
        if (active) {
          setChecking(false);
        }
      });

    return () => {
      active = false;
    };
  }, [dispatch, attempt]);

  if (checking) return <SessionCheckScreen message="Checking your account…" />;

  if (error) {
    return (
      <SessionCheckScreen
        error={error}
        onRetry={() => {
          setChecking(true);
          setError("");
          setAttempt((value) => value + 1);
        }}
      />
    );
  }

  if (!signedIn) {
    return <Navigate to="/customer/login" replace state={{ from: location }} />;
  }

  return children;
}
