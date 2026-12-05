/** Development-only demo customer session helpers. */

import { demoSessionKey } from "../data/demoCustomer.js";

/**
 * True when the local-only demo customer preview is active. Always false in
 * production builds: Vite replaces `import.meta.env.DEV` with `false`, so the
 * storage read is removed from the bundle.
 */
export function isDemoCustomerSession() {
  if (!import.meta.env?.DEV) return false;
  try {
    return sessionStorage.getItem(demoSessionKey) === "active";
  } catch {
    return false;
  }
}

/** End the local demo customer session (development builds only). */
export function endDemoCustomerSession() {
  if (!import.meta.env?.DEV) return;
  try {
    sessionStorage.removeItem(demoSessionKey);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}
