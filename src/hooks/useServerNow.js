/** Hook that returns the server-corrected current time, ticking once per second. */

import { useSyncExternalStore } from "react";
import { campaignClock } from "../lib/campaignClock.js";

/**
 * Current *server* time in ms, re-rendering once per second through the
 * shared clock (one timer for the whole page). `clockOffsetMs` comes from the
 * campaign response (see `estimateClockOffset`).
 */
export default function useServerNow(clockOffsetMs = 0) {
  const deviceNow = useSyncExternalStore(
    campaignClock.subscribe,
    campaignClock.getSnapshot,
    campaignClock.getSnapshot,
  );
  return deviceNow + (Number(clockOffsetMs) || 0);
}
