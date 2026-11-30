import { requestJson } from "../../../lib/authApi.js";
import { managerDashboardUrl } from "../../../lib/managerDashboard.js";

export const managerDashboardKeys = {
  all: ["dashboard", "manager"],
  detail: (filters = {}) => [...managerDashboardKeys.all, filters],
};

export function getManagerDashboard(filters, { signal } = {}) {
  return requestJson(managerDashboardUrl(filters), {
    signal,
    fallbackMessage: "The dashboard could not be loaded. Please try again.",
  });
}
