/**
 * Dashboard helpers: business time zone, period presets, validation, formatting and chart colors.
 */

import {
  formatLocalDate,
  formatLocalDateTime,
  getAccountDateTimePreferences,
} from "./localDate.js";

/** Time zone used for business dates on dashboards. */
export const BUSINESS_TIMEZONE = "Asia/Kolkata";
/** Period presets offered on the manager dashboard. */
export const MANAGER_PERIOD_PRESETS = [
  ["last30", "30 days"],
  ["last90", "90 days"],
  ["last6months", "6 months"],
  ["lastyear", "1 year"],
  ["custom", "Custom"],
];
/** Period presets offered on the admin dashboard. */
export const ADMIN_PERIOD_PRESETS = [
  ["today", "Today"],
  ["last7", "Last 7 Days"],
  ["last30", "Last 30 Days"],
  ["last90", "90 days"],
  ["last6months", "6 months"],
  ["lastyear", "1 year"],
  ["month", "This Month"],
  ["year", "This Year"],
  ["custom", "Custom Range"],
];

/** Return today's date (`YYYY-MM-DD`) in the business time zone. */
export function businessDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Return the start and end dates for a period preset. */
export function presetPeriod(preset, now = new Date()) {
  const end = businessDate(now);
  const day = new Date(`${end}T00:00:00Z`);
  if (["last7", "last30", "last90"].includes(preset))
    day.setUTCDate(
      day.getUTCDate() - { last7: 6, last30: 29, last90: 89 }[preset],
    );
  if (["last6months", "lastyear"].includes(preset)) {
    const date = day.getUTCDate();
    day.setUTCDate(1);
    day.setUTCMonth(day.getUTCMonth() - (preset === "last6months" ? 6 : 12));
    const last = new Date(
      Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0),
    ).getUTCDate();
    day.setUTCDate(Math.min(date, last) + 1);
  }
  if (preset === "month") day.setUTCDate(1);
  if (preset === "year") day.setUTCMonth(0, 1);
  return { start_date: day.toISOString().slice(0, 10), end_date: end };
}

/** Validate a custom period and return an error message or an empty string. */
export function validatePeriod(start, end, group = "auto") {
  const validDate = (value) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!validDate(start) || !validDate(end))
    return "Choose a valid start and end date.";
  if (start > end) return "The end date must be on or after the start date.";
  if (start < "2000-01-01" || end > "2099-12-31")
    return "Choose dates between 2000 and 2099.";
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  if (days > 3660) return "Choose a range of at most 3660 days.";
  if (group === "day" && days > 366)
    return "Choose a larger chart interval for ranges over 366 days.";
  return "";
}

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
const numbers = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
/** Format an amount in Indian rupees. */
export const formatCurrency = (value) => currency.format(Number(value || 0));
/** Format a number with Indian digit grouping. */
export const formatNumber = (value) => numbers.format(Number(value || 0));
/** Format a date using the account preferences when available. */
export const formatDate = (value) =>
  getAccountDateTimePreferences()
    ? formatLocalDate(value)
    : new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${value}T00:00:00Z`));
/** Format a timestamp using the account preferences when available. */
export const formatInstant = (value) =>
  getAccountDateTimePreferences()
    ? formatLocalDateTime(value)
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: BUSINESS_TIMEZONE,
      }).format(
        new Date(
          value.endsWith("Z") || /[+-]\d\d:\d\d$/.test(value)
            ? value
            : `${value}Z`,
        ),
      );
/** Turn an `UPPER_SNAKE` status into readable text. */
export const statusLabel = (value) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
/** Format a chart bucket label for the given grouping. */
export function formatBucket(value, group) {
  if (group === "year") return value.slice(0, 4);
  const label = new Intl.DateTimeFormat("en-IN", {
    month: "short",
    ...(group !== "month" ? { day: "numeric" } : { year: "2-digit" }),
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
  return group === "week" ? `Week of ${label}` : label;
}

/** Describe a metric's change against the previous period. */
export function comparison(metric) {
  if (metric.change_percent === null) return "No previous baseline";
  const value = Number(metric.change_percent);
  return `${value > 0 ? "+" : ""}${formatNumber(value)}%`;
}

/** Chart colors for each status. */
export const STATUS_COLORS = {
  COMPLETED: "#2d8737",
  CONFIRMED: "#2675c9",
  SEATED: "#7952b3",
  READY: "#2675c9",
  SERVED: "#398d89",
  PREPARING: "#ef7917",
  ACCEPTED: "#a57b19",
  PLACED: "#858585",
  PENDING_PAYMENT: "#858585",
  CANCELLED: "#c44758",
  REJECTED: "#97314e",
  NO_SHOW: "#96755b",
};
/** Colors for chart series in order. */
export const SERIES_COLORS = [
  "#7c2d3c",
  "#2675c9",
  "#2d8737",
  "#ef7917",
  "#7952b3",
  "#398d89",
];

/** Build a CSS conic gradient for a donut chart. */
export function donutGradient(items) {
  const total = items.reduce((sum, item) => sum + Number(item.value), 0);
  if (!total) return "none";
  let cursor = 0;
  return `conic-gradient(${items
    .map((item, index) => {
      const from = cursor;
      cursor += (Number(item.value) / total) * 100;
      return `${item.color || SERIES_COLORS[index % SERIES_COLORS.length]} ${from}% ${cursor}%`;
    })
    .join(", ")})`;
}

// Must match the FastAPI route in DineBookBackend app/routers/manager/manager_dashboard.py
// (router prefix "/api/manager/dashboard" + GET "/overview"). The bare prefix returns 404.
export const MANAGER_DASHBOARD_PATH = "/api/manager/dashboard/overview";

/** Build the manager dashboard API URL for the given filters. */
export function managerDashboardUrl(filters = {}) {
  return `${MANAGER_DASHBOARD_PATH}?${new URLSearchParams(filters)}`;
}
