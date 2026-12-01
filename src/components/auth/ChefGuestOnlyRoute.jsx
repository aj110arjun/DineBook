import PortalGuestOnlyRoute from "./PortalGuestOnlyRoute.jsx";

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
