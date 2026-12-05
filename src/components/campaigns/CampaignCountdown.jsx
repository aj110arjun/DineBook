/** Accessible countdown for a campaign's start or end. */

import {
  campaignCountdown,
  countdownSpeech,
  pad2,
} from "../../lib/campaignCountdown.js";

const UNITS = [
  ["days", "Days", "D"],
  ["hours", "Hours", "H"],
  ["minutes", "Minutes", "M"],
  ["seconds", "Seconds", "S"],
];

/**
 * Presentational countdown. `serverNow` comes from `useServerNow` (shared
 * one-second clock + server offset); this component owns no timers.
 */
export default function CampaignCountdown({
  campaign,
  serverNow,
  compact = false,
}) {
  const countdown = campaignCountdown(campaign, serverNow);
  const { phase, label, parts } = countdown;
  const ended = phase === "expired" || phase === "unknown";
  return (
    <div
      className={`campaign-countdown${compact ? " is-compact" : ""}`}
      data-phase={phase}
      role="timer"
      aria-label={countdownSpeech(countdown)}
    >
      <span className="campaign-countdown-label" aria-hidden="true">
        {label}
      </span>
      {!ended && (
        <ol className="campaign-countdown-units" aria-hidden="true">
          {UNITS.map(([key, longLabel, shortLabel]) => (
            <li key={key}>
              <strong>{pad2(parts[key])}</strong>
              <span>{compact ? shortLabel : longLabel}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
