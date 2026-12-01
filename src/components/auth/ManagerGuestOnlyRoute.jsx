import PortalGuestOnlyRoute from "./PortalGuestOnlyRoute.jsx";

export default function ManagerGuestOnlyRoute({ children }) {
  return (
    <PortalGuestOnlyRoute
      sessionPath="/api/auth/manager/me"
      redirectTo="/manager/dashboard"
      stateKey="verifiedManager"
      checkingMessage="Checking manager session…"
      fallbackMessage="Unable to check manager session."
      errorMessage="We could not verify an existing manager session. You can still sign in."
    >
      {children}
    </PortalGuestOnlyRoute>
  );
}
