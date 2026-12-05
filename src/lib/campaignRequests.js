/**
 * Request builders and form conversion for the campaign endpoints in
 * DineBookBackend/app/routers/{customer,manager,admin}/*_campaigns.py.
 * Pure, so the contract (paths, query names, body fields, limits) is unit-tested.
 */

export const CAMPAIGN_TIMEZONE = "Asia/Kolkata"; // RESTAURANT_TIMEZONE on the backend
/** Time zone label shown next to campaign times. */
export const CAMPAIGN_TIMEZONE_LABEL = "India Standard Time (IST)";
/** Campaign types and their display labels. */
export const CAMPAIGN_TYPES = [
  ["FESTIVAL", "Festival"],
  ["SEASONAL", "Seasonal"],
  ["WEEKEND", "Weekend special"],
  ["FLASH_SALE", "Flash sale"],
  ["RESTAURANT", "Restaurant promotion"],
  ["CUSTOM", "Custom"],
];
/** Campaign statuses accepted by the management list filter. */
export const CAMPAIGN_STATUSES = ["SCHEDULED", "ACTIVE", "EXPIRED", "INACTIVE"];
/** Allowed coupon code format (3–40 letters, digits, `_` or `-`). */
export const COUPON_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,39}$/;

const PUBLIC_CAMPAIGNS = "/api/customer/campaigns";
const MANAGEMENT_BASE = {
  admin: "/api/admin/campaigns",
  manager: "/api/manager/campaigns",
};

function idSegment(id) {
  if (id === undefined || id === null || id === "")
    throw new Error("A campaign ID is required.");
  return encodeURIComponent(String(id));
}

/** API path for public campaigns with filters and pagination. */
export function publicCampaignsPath({
  status = "CURRENT",
  restaurantId,
  page = 1,
  pageSize = 12,
} = {}) {
  const query = new URLSearchParams({
    status,
    page: String(page),
    page_size: String(pageSize),
  });
  if (restaurantId) query.set("restaurant_id", restaurantId);
  return `${PUBLIC_CAMPAIGNS}?${query}`;
}

/** API path for the campaign fee quote. */
export const campaignQuotePath = () => `${PUBLIC_CAMPAIGNS}/quote`;

/** Body for POST /api/customer/campaigns/quote (fee is priced on the server). */
export function campaignQuotePayload({
  restaurantId,
  tableIds,
  durationMinutes,
  campaignId,
  campaignCode,
}) {
  const code = String(campaignCode ?? "")
    .trim()
    .toUpperCase();
  return {
    restaurant_id: restaurantId,
    table_ids: tableIds,
    duration_minutes: Number(durationMinutes),
    campaign_id: campaignId || null,
    campaign_code: code || null,
  };
}

/** Fields merged into the reservation body; only sent once a quote was valid. */
export function reservationCampaignFields(appliedCampaign) {
  if (!appliedCampaign?.valid) return {};
  return {
    campaign_id: appliedCampaign.campaignId || null,
    campaign_code: appliedCampaign.campaignCode || null,
  };
}

/** Return the management API base path for a scope; throws for unknown scopes. */
export function managementBase(scope) {
  const base = MANAGEMENT_BASE[scope];
  if (!base) throw new Error(`Unknown campaign scope: ${scope}`);
  return base;
}

/** API path for listing managed campaigns with filters and pagination. */
export function managedCampaignsPath(
  scope,
  { status, search, page = 1, pageSize = 20, audience } = {},
) {
  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (status) query.set("status", status);
  if (search?.trim()) query.set("search", search.trim());
  if (scope === "admin" && audience && audience !== "ALL")
    query.set("scope", audience);
  return `${managementBase(scope)}?${query}`;
}

/** API path for one managed campaign. */
export const managedCampaignPath = (scope, id) =>
  `${managementBase(scope)}/${idSegment(id)}`;
/** API path for a managed campaign's banner. */
export const campaignBannerPath = (scope, id) =>
  `${managedCampaignPath(scope, id)}/banner`;

// --- time zone conversion for the management form ----------------------------------------

function zoneOffsetMinutes(utcMs, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(utcMs))
      .map(({ type, value }) => [type, Number(value)]),
  );
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return Math.round((asUtc - utcMs) / 60000);
}

const formatOffset = (minutes) => {
  const sign = minutes < 0 ? "-" : "+";
  const absolute = Math.abs(minutes);
  return `${sign}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`;
};

/** "2026-10-25T23:59" in `timeZone` → "2026-10-25T23:59:00+05:30" (explicit offset, never naive). */
export function wallTimeToIso(value, timeZone = CAMPAIGN_TIMEZONE) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value || "");
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  // Two passes settle the offset even around a DST change.
  let offset = zoneOffsetMinutes(wall, timeZone);
  offset = zoneOffsetMinutes(wall - offset * 60000, timeZone);
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:00${formatOffset(offset)}`;
}

/** UTC instant from the API → "YYYY-MM-DDTHH:mm" wall time in `timeZone` for <input type="datetime-local">. */
export function isoToWallTime(value, timeZone = CAMPAIGN_TIMEZONE) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return "";
  const local = new Date(ms + zoneOffsetMinutes(ms, timeZone) * 60000);
  return local.toISOString().slice(0, 16);
}

/** Return an empty campaign form. */
export function emptyCampaignForm() {
  return {
    title: "",
    description: "",
    campaign_type: "FESTIVAL",
    discount_type: "PERCENTAGE",
    discount_value: "",
    max_discount: "",
    minimum_booking_amount: "",
    coupon_code: "",
    max_redemptions: "",
    per_customer_limit: "",
    starts_at: "",
    expires_at: "",
    is_active: true,
    restaurant_id: "",
    terms_and_conditions: "",
  };
}

/** Convert a campaign from the API into form values. */
export function campaignToForm(campaign) {
  const text = (value) =>
    value === null || value === undefined ? "" : String(value);
  return {
    title: text(campaign.title),
    description: text(campaign.description),
    campaign_type: campaign.campaign_type || "CUSTOM",
    discount_type: campaign.discount_type || "NONE",
    discount_value: text(campaign.discount_value),
    max_discount: text(campaign.max_discount),
    minimum_booking_amount:
      Number(campaign.minimum_booking_amount) > 0
        ? text(campaign.minimum_booking_amount)
        : "",
    coupon_code: text(campaign.coupon_code),
    max_redemptions: text(campaign.max_redemptions),
    per_customer_limit: text(campaign.per_customer_limit),
    starts_at: isoToWallTime(campaign.starts_at),
    expires_at: isoToWallTime(campaign.expires_at),
    is_active: campaign.is_active !== false,
    restaurant_id: text(campaign.restaurant_id),
    terms_and_conditions: text(campaign.terms_and_conditions),
  };
}

const blankToNull = (value) => {
  const text = String(value ?? "").trim();
  return text === "" ? null : text;
};
const integerOrNull = (value) => {
  const text = blankToNull(value);
  return text === null ? null : Number(text);
};

/**
 * Client-side checks mirror the backend's so mistakes are caught before a
 * request; the backend still validates everything. Returns { [field]: message }.
 */
export function validateCampaignForm(form) {
  const errors = {};
  const title = form.title.trim();
  if (title.length < 3 || title.length > 120)
    errors.title = "Use 3–120 characters.";
  const starts = wallTimeToIso(form.starts_at);
  const expires = wallTimeToIso(form.expires_at);
  if (!starts) errors.starts_at = "Choose when the campaign starts.";
  if (!expires) errors.expires_at = "Choose when the campaign ends.";
  if (starts && expires && Date.parse(expires) <= Date.parse(starts))
    errors.expires_at = "The campaign must end after it starts.";
  if (form.discount_type !== "NONE") {
    const value = Number(form.discount_value);
    if (!(value > 0)) errors.discount_value = "Enter a discount above 0.";
    else if (form.discount_type === "PERCENTAGE" && value > 100)
      errors.discount_value = "A percentage discount cannot exceed 100%.";
  }
  if (
    blankToNull(form.max_discount) !== null &&
    !(Number(form.max_discount) > 0)
  )
    errors.max_discount = "Enter a cap above 0, or leave it empty.";
  if (
    blankToNull(form.minimum_booking_amount) !== null &&
    !(Number(form.minimum_booking_amount) >= 0)
  )
    errors.minimum_booking_amount = "Enter 0 or more.";
  const code = form.coupon_code.trim();
  if (code && !COUPON_PATTERN.test(code))
    errors.coupon_code = "3–40 letters, numbers, - or _.";
  for (const field of ["max_redemptions", "per_customer_limit"]) {
    const value = blankToNull(form[field]);
    if (
      value !== null &&
      !(Number.isInteger(Number(value)) && Number(value) >= 1)
    )
      errors[field] = "Use a whole number of 1 or more.";
  }
  return errors;
}

/** Form state → CampaignCreate / CampaignUpdate body. */
export function campaignFormPayload(form, { scope, isNew }) {
  const hasDiscount = form.discount_type !== "NONE";
  const payload = {
    title: form.title.trim(),
    description: blankToNull(form.description),
    campaign_type: form.campaign_type,
    discount_type: hasDiscount ? form.discount_type : null,
    discount_value: hasDiscount ? blankToNull(form.discount_value) : null,
    max_discount:
      hasDiscount && form.discount_type === "PERCENTAGE"
        ? blankToNull(form.max_discount)
        : null,
    minimum_booking_amount: blankToNull(form.minimum_booking_amount) ?? "0",
    coupon_code: blankToNull(form.coupon_code)?.toUpperCase() ?? null,
    max_redemptions: integerOrNull(form.max_redemptions),
    per_customer_limit: integerOrNull(form.per_customer_limit),
    starts_at: wallTimeToIso(form.starts_at),
    expires_at: wallTimeToIso(form.expires_at),
    is_active: Boolean(form.is_active),
    terms_and_conditions: blankToNull(form.terms_and_conditions),
  };
  // Managers' campaigns are always scoped to their restaurant by the backend.
  if (scope === "admin" && (isNew || form.restaurant_id !== undefined))
    payload.restaurant_id = blankToNull(form.restaurant_id);
  return payload;
}
