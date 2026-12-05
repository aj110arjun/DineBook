/**
 * Pure countdown rules for promotional campaigns.
 *
 * The backend is the source of truth: every campaign carries absolute UTC
 * `starts_at`/`expires_at` instants and each list response carries
 * `server_time`. The browser only *displays* time left, computed as
 * `target - serverNow`, where `serverNow = Date.now() + clockOffsetMs`.
 * Nothing is accumulated tick by tick, so a throttled or backgrounded tab,
 * a page refresh or a skewed device clock can never make the countdown drift:
 * every render recomputes from absolute instants.
 */
import { parseTimestamp } from "./localDate.js";

/** One second in milliseconds. */
export const SECOND_MS = 1000;
/** One minute in milliseconds. */
export const MINUTE_MS = 60 * SECOND_MS;
/** One hour in milliseconds. */
export const HOUR_MS = 60 * MINUTE_MS;
/** One day in milliseconds. */
export const DAY_MS = 24 * HOUR_MS;

/** Phases of a campaign relative to its start and end times. */
export const CAMPAIGN_PHASES = Object.freeze({
  UPCOMING: "upcoming",
  ACTIVE: "active",
  EXPIRED: "expired",
  UNKNOWN: "unknown",
});

const instant = (value) => parseTimestamp(value).getTime();

/**
 * Offset between the server clock and this device: add it to `Date.now()` to
 * get the server's "now". Half the request round trip is attributed to the
 * response leg (NTP-style), which bounds the error by RTT/2.
 */
export function estimateClockOffset({
  serverTime,
  requestStartedAt,
  responseReceivedAt,
}) {
  const server = instant(serverTime);
  if (
    !Number.isFinite(server) ||
    !Number.isFinite(requestStartedAt) ||
    !Number.isFinite(responseReceivedAt) ||
    responseReceivedAt < requestStartedAt
  )
    return 0;
  const halfRoundTrip = (responseReceivedAt - requestStartedAt) / 2;
  return Math.round(server + halfRoundTrip - responseReceivedAt);
}

/** Upcoming → active → expired, using the same half-open window as the API. */
export function campaignPhase(campaign, serverNowMs) {
  const starts = instant(campaign?.starts_at);
  const expires = instant(campaign?.expires_at);
  if (
    !Number.isFinite(starts) ||
    !Number.isFinite(expires) ||
    !Number.isFinite(serverNowMs) ||
    expires <= starts
  )
    return CAMPAIGN_PHASES.UNKNOWN;
  if (campaign.status === "INACTIVE") return CAMPAIGN_PHASES.EXPIRED;
  if (serverNowMs < starts) return CAMPAIGN_PHASES.UPCOMING;
  if (serverNowMs >= expires) return CAMPAIGN_PHASES.EXPIRED;
  return CAMPAIGN_PHASES.ACTIVE;
}

/** Whole days/hours/minutes/seconds in `ms`, clamped so values are never negative. */
export function splitDuration(ms) {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms)) : 0;
  return {
    totalMs: total,
    days: Math.floor(total / DAY_MS),
    hours: Math.floor((total % DAY_MS) / HOUR_MS),
    minutes: Math.floor((total % HOUR_MS) / MINUTE_MS),
    seconds: Math.floor((total % MINUTE_MS) / SECOND_MS),
  };
}

/** Everything a countdown needs to render for one campaign at one instant. */
export function campaignCountdown(campaign, serverNowMs) {
  const phase = campaignPhase(campaign, serverNowMs);
  const target =
    phase === CAMPAIGN_PHASES.UPCOMING
      ? instant(campaign.starts_at)
      : phase === CAMPAIGN_PHASES.ACTIVE
        ? instant(campaign.expires_at)
        : serverNowMs;
  const parts = splitDuration(target - serverNowMs);
  const label =
    phase === CAMPAIGN_PHASES.UPCOMING
      ? "Starts in"
      : phase === CAMPAIGN_PHASES.ACTIVE
        ? "Offer ends in"
        : phase === CAMPAIGN_PHASES.EXPIRED
          ? "Offer ended"
          : "Offer timing unavailable";
  return { phase, label, parts };
}

/** Pad a number to two digits. */
export const pad2 = (value) => String(value).padStart(2, "0");

const plural = (value, unit) => `${value} ${unit}${value === 1 ? "" : "s"}`;

/**
 * Screen-reader text, deliberately minute-grained: the visual timer changes
 * every second, but announcing seconds would flood assistive technology.
 */
export function countdownSpeech({ phase, label, parts }) {
  if (phase === CAMPAIGN_PHASES.EXPIRED) return "This offer has ended.";
  if (phase === CAMPAIGN_PHASES.UNKNOWN) return label;
  const units = [
    parts.days && plural(parts.days, "day"),
    parts.hours && plural(parts.hours, "hour"),
    plural(parts.minutes, "minute"),
  ].filter(Boolean);
  return `${label} ${units.join(", ")}.`;
}

const rupees = (value) =>
  `₹${Number(value).toLocaleString("en-IN", {
    maximumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2,
  })}`;

/** "20% OFF", "₹100 OFF" or null for promotion-only campaigns. */
export function discountHeadline(campaign) {
  const value = Number(campaign?.discount_value);
  if (!campaign?.discount_type || !Number.isFinite(value) || value <= 0)
    return null;
  return campaign.discount_type === "PERCENTAGE"
    ? `${Number.isInteger(value) ? value : value.toFixed(2)}% OFF`
    : `${rupees(value)} OFF`;
}

/** Short eligibility line under the headline, e.g. "Up to ₹300 · Min booking ₹500". */
export function discountConditions(campaign) {
  const notes = [];
  if (campaign?.discount_type) notes.push("on the reservation fee");
  if (campaign?.max_discount)
    notes.push(`up to ${rupees(campaign.max_discount)}`);
  if (Number(campaign?.minimum_booking_amount) > 0)
    notes.push(`min. booking ${rupees(campaign.minimum_booking_amount)}`);
  return notes.join(" · ");
}

/** One stable sort for display: live first (ending soonest), then upcoming, then ended. */
export function sortCampaignsForDisplay(campaigns, serverNowMs) {
  const rank = { active: 0, upcoming: 1, expired: 2, unknown: 3 };
  return [...(campaigns || [])].sort((left, right) => {
    const leftPhase = campaignPhase(left, serverNowMs);
    const rightPhase = campaignPhase(right, serverNowMs);
    if (leftPhase !== rightPhase) return rank[leftPhase] - rank[rightPhase];
    const key = (campaign, phase) =>
      instant(phase === "upcoming" ? campaign.starts_at : campaign.expires_at);
    return (
      key(left, leftPhase) - key(right, rightPhase) ||
      String(left.id).localeCompare(String(right.id))
    );
  });
}

/** Where "Explore offer" leads: the restaurant's booking page or the restaurant list. */
export function campaignExploreHref(campaign) {
  if (!campaign?.restaurant_id) return "/customer/restaurants";
  const query = new URLSearchParams({ campaign: campaign.id });
  return `/customer/restaurants/${encodeURIComponent(campaign.restaurant_id)}/booking?${query}`;
}
