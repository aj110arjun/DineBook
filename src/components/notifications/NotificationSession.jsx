/** Notification context for the signed-in portal session. */

import { createContext, useContext, useId } from "react";
import NotificationToasts from "./NotificationToasts.jsx";

const NotificationScope = createContext(null);

/** Return the notification scope (portal and user) of the current session. */
export function useNotificationScope() {
  return useContext(NotificationScope);
}

/** Provide the notification scope to the portal and show realtime toasts. */
export default function NotificationSession({ children }) {
  // Query keys follow the authenticated portal instance, even though requests
  // use the same cookie and endpoint across portals.
  const scope = useId();
  return (
    <NotificationScope.Provider value={scope}>
      <NotificationToasts scope={scope} />
      {children}
    </NotificationScope.Provider>
  );
}
