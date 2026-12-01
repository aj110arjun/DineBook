import { requestJson } from "../../../lib/authApi.js";
import { queryKeys } from "../../../services/queryKeys.js";

export const chefDashboardKeys = {
  all: queryKeys.dashboards.all("chef"),
  detail: (filters = {}) => queryKeys.dashboards.chef(filters),
};

export function getChefDashboard(filters, { signal } = {}) {
  return requestJson(`/api/chef/dashboard?${new URLSearchParams(filters)}`, {
    signal,
    fallbackMessage:
      "The kitchen dashboard could not be loaded. Please try again.",
  });
}
