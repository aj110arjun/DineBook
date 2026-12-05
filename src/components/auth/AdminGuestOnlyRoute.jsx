/** Route wrapper that keeps signed-in administrators away from the admin sign-in page. */

import PortalGuestOnlyRoute from "./PortalGuestOnlyRoute.jsx";

// The admin sign-in page distinguishes an expected unauthenticated response
// from a connection failure, so a slow API cannot strand it on a loading state.
export default function AdminGuestOnlyRoute({ children }) {
  return (
    <PortalGuestOnlyRoute
      sessionPath="/api/auth/admin/me"
      redirectTo="/admin/dashboard"
      stateKey="verifiedAdmin"
      checkingMessage="Checking administrator session…"
      fallbackMessage="Unable to check administrator session."
    >
      {children}
    </PortalGuestOnlyRoute>
  );
}
