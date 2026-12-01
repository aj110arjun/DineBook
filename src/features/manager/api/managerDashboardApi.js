import { requestJson } from "../../../lib/authApi.js";
import { managerDashboardUrl } from "../../../lib/managerDashboard.js";
import { queryKeys } from "../../../services/queryKeys.js";

export const managerDashboardKeys = {
  all: queryKeys.dashboards.all("manager"),
  detail: (filters = {}) => queryKeys.dashboards.manager(filters),
};

export function getManagerDashboard(filters, { signal } = {}) {
  return requestJson(managerDashboardUrl(filters), {
    signal,
    fallbackMessage: "The dashboard could not be loaded. Please try again.",
  });
}
