/** React context holding the signed-in administrator. */

import { createContext, useContext } from "react";

/** Context holding the signed-in administrator and a setter. */
export const AdminSessionContext = createContext(null);

/** Return the admin session; throws if used outside `AdminProtectedRoute`. */
export function useAdminSession() {
  const session = useContext(AdminSessionContext);

  if (!session) {
    throw new Error("useAdminSession must be used inside AdminProtectedRoute");
  }

  return session;
}
