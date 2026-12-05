/** Countdown to the expiry of a held table, using server-corrected time. */

import { useEffect } from "react";
import { Clock } from "lucide-react";
import "../assets/css/HoldCountdown.css";
import useServerNow from "../hooks/useServerNow.js";
import {
  formatHoldRemaining,
  holdPhase,
  holdRemainingMs,
  holdRemainingSpeech,
} from "../lib/reservationHold.js";

// Holds whose expiry was already reported. Module-level on purpose: a parent
// that reloads data on expiry may unmount and remount this component, and the
// same hold must not trigger onExpire (and another reload) again.
const reportedExpiries = new Set();

/**
 * Countdown for a temporary table hold. The end instant comes from the server
 * (`hold_expires_at`) and "now" is the device clock corrected by
 * `clockOffsetMs`, so a refresh or tab switch shows the true remaining time.
 * Shares the page's single one-second clock (`campaignClock`), which pauses
 * while the tab is hidden and catches up immediately when it is shown again.
 */
export default function HoldCountdown({
  holdExpiresAt,
  clockOffsetMs = 0,
  onExpire,
  label = "Tables held for you",
}) {
  const serverNow = useServerNow(clockOffsetMs);
  const remaining = holdRemainingMs(holdExpiresAt, serverNow);
  const phase = holdPhase(remaining);

  useEffect(() => {
    if (phase !== "expired" || !holdExpiresAt) return;
    if (reportedExpiries.has(holdExpiresAt)) return; // once per hold, ever
    reportedExpiries.add(holdExpiresAt);
    onExpire?.();
  }, [phase, holdExpiresAt, onExpire]);

  if (!holdExpiresAt) return null;
  const whole = Math.ceil(remaining / 1000);
  // Announce at most every 30 s (and each of the last 10 s) instead of every tick.
  const announce = whole <= 10 || whole % 30 === 0;

  return (
    <div
      className={`hold-countdown hold-countdown--${phase}`}
      role="timer"
      aria-label={
        phase === "expired"
          ? "Your table hold has expired"
          : `${label}: ${holdRemainingSpeech(remaining)} left`
      }
    >
      <Clock aria-hidden="true" size={18} />
      <span className="hold-countdown__label">
        {phase === "expired" ? "Hold expired" : label}
      </span>
      <strong className="hold-countdown__time" aria-hidden="true">
        {formatHoldRemaining(remaining)}
      </strong>
      <span className="hold-countdown__sr" aria-live="polite">
        {announce && phase !== "expired"
          ? `${holdRemainingSpeech(remaining)} left`
          : ""}
        {phase === "expired" ? "Your table hold has expired." : ""}
      </span>
    </div>
  );
}
