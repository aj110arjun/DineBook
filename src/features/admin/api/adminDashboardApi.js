import { requestJson } from "../../../lib/authApi.js";
import { queryKeys } from "../../../services/queryKeys.js";

export const adminDashboardKeys = {
  all: queryKeys.dashboards.all("admin"),
  resource: (resource, filters = {}) =>
    queryKeys.dashboards.admin(resource, filters),
};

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
