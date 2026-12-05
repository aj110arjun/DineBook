/**
 * Route wrapper that keeps signed-in customers away from the customer sign-in and registration
 * pages.
 */

import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { requestJson } from "../../lib/authApi.js";
import { isDemoCustomerSession } from "../../lib/demoSession.js";
import SessionCheckScreen from "./SessionCheckScreen.jsx";

/** Redirect signed-in customers to their home page; otherwise render the guest page. */
export default function GuestOnlyRoute({ children }) {
  const [signedIn, setSignedIn] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    if (isDemoCustomerSession()) {
      setSignedIn(true);
      setChecking(false);
      return () => {
        active = false;
      };
    }

    requestJson("/api/customer/me")
      .then(() => {
        if (active) setSignedIn(true);
      })
      .catch(() => {
        if (active) setSignedIn(false);
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (checking) return <SessionCheckScreen message="Checking your account…" />;
  if (signedIn) return <Navigate to="/customer" replace />;
  return children;
}
