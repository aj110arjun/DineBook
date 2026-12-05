/** Chef dashboard API: TanStack Query keys and fetcher. */

import { requestJson } from "../../../lib/authApi.js";
import { queryKeys } from "../../../services/queryKeys.js";

/** Query keys for the chef dashboard. */
export const chefDashboardKeys = {
  all: queryKeys.dashboards.all("chef"),
  detail: (filters = {}) => queryKeys.dashboards.chef(filters),
};

/** Fetch the chef dashboard for the given filters. */
export function getChefDashboard(filters, { signal } = {}) {
  return requestJson(`/api/chef/dashboard?${new URLSearchParams(filters)}`, {
    signal,
    fallbackMessage:
      "The kitchen dashboard could not be loaded. Please try again.",
  });
}
