/** Admin dashboard API: TanStack Query keys and the fetcher for each dashboard resource. */

import { requestJson } from "../../../lib/authApi.js";
import { queryKeys } from "../../../services/queryKeys.js";

/** Query keys for the admin dashboard resources. */
export const adminDashboardKeys = {
  all: queryKeys.dashboards.all("admin"),
  resource: (resource, filters = {}) =>
    queryKeys.dashboards.admin(resource, filters),
};

/** Fetch one admin dashboard resource for the given filters. */
export function getAdminDashboard(resource, filters, { signal } = {}) {
  return requestJson(
    `/api/admin/dashboard/${encodeURIComponent(resource)}?${new URLSearchParams(filters)}`,
    {
      signal,
      fallbackMessage:
        "This dashboard section could not be loaded. Please try again.",
    },
  );
}
