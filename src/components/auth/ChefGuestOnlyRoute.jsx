/** Route wrapper that keeps signed-in chefs away from the chef sign-in page. */

import PortalGuestOnlyRoute from "./PortalGuestOnlyRoute.jsx";

/** Redirect signed-in chefs to their dashboard; otherwise render the sign-in page. */
export default function ChefGuestOnlyRoute({ children }) {
  return (
    <PortalGuestOnlyRoute
      sessionPath="/api/chef/me"
      redirectTo="/chef/dashboard"
      stateKey="verifiedChef"
      checkingMessage="Checking chef session…"
      fallbackMessage="Unable to check chef session."
    >
      {children}
    </PortalGuestOnlyRoute>
  );
}
