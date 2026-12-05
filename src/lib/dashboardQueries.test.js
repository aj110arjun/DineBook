/** Unit tests for dashboard query keys and fetchers. */

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import axios from "axios";
import { queryKeys } from "../services/queryKeys.js";
import {
  adminDashboardKeys,
  getAdminDashboard,
} from "../features/admin/api/adminDashboardApi.js";
import {
  chefDashboardKeys,
  getChefDashboard,
} from "../features/chef/api/chefDashboardApi.js";
import {
  getManagerDashboard,
  managerDashboardKeys,
} from "../features/manager/api/managerDashboardApi.js";

const originalAdapter = axios.defaults.adapter;
afterEach(() => {
  axios.defaults.adapter = originalAdapter;
});

function capture() {
  const seen = [];
  axios.defaults.adapter = async (config) => {
    seen.push(config);
    return {
      data: { ok: true },
      status: 200,
      statusText: "",
      headers: {},
      config,
    };
  };
  return seen;
}

test("dashboard keys come from the shared queryKeys factory", () => {
  const filters = { start_date: "2026-11-01" };
  assert.deepEqual(
    managerDashboardKeys.detail(filters),
    queryKeys.dashboards.manager(filters),
  );
  assert.deepEqual(
    chefDashboardKeys.detail(filters),
    queryKeys.dashboards.chef(filters),
  );
  assert.deepEqual(
    adminDashboardKeys.resource("revenue", filters),
    queryKeys.dashboards.admin("revenue", filters),
  );
  // Prefix keys invalidate every filter combination of one portal at once.
  assert.deepEqual(
    managerDashboardKeys.detail(filters).slice(0, 2),
    managerDashboardKeys.all,
  );
  assert.deepEqual(
    adminDashboardKeys.resource("revenue").slice(0, 2),
    adminDashboardKeys.all,
  );
});

test("each portal dashboard calls its registered endpoint and forwards the abort signal", async () => {
  const seen = capture();
  const { signal } = new AbortController();
  await getManagerDashboard({ group_by: "day" }, { signal });
  await getChefDashboard({ date: "2026-11-30" }, { signal });
  await getAdminDashboard("revenue", { period: "30d" }, { signal });
  assert.deepEqual(
    seen.map((config) => config.url),
    [
      "/api/manager/dashboard/overview?group_by=day",
      "/api/chef/dashboard?date=2026-11-30",
      "/api/admin/dashboard/revenue?period=30d",
    ],
  );
  for (const config of seen) {
    assert.equal(config.signal, signal);
    assert.equal(config.withCredentials, true);
  }
});

test("dashboard failures surface the backend detail", async () => {
  axios.defaults.adapter = async (config) => ({
    data: { detail: "Please sign in as a chef to continue." },
    status: 401,
    statusText: "",
    headers: {},
    config,
  });
  await assert.rejects(getChefDashboard({}), {
    message: "Please sign in as a chef to continue.",
    status: 401,
  });
});
