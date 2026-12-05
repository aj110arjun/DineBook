/** Unit tests for the manager dashboard API. */

import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { build } from "vite";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  MANAGER_DASHBOARD_PATH,
  managerDashboardUrl,
} from "./managerDashboard.js";

// Regression: the TanStack Query refactor called GET /api/manager/dashboard (404 in production).
// The backend only registers GET /api/manager/dashboard/overview.

let api, temporary;
before(async () => {
  const output = await build({
    logLevel: "silent",
    build: {
      ssr: "src/features/manager/api/managerDashboardApi.js",
      write: false,
    },
  });
  temporary = await mkdtemp(
    join(process.cwd(), "node_modules/.dashboard-api-"),
  );
  for (const chunk of output.output)
    if (chunk.type === "chunk")
      await writeFile(join(temporary, chunk.fileName), chunk.code);
  api = await import(pathToFileURL(join(temporary, "managerDashboardApi.js")));
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

test("dashboard path is the registered FastAPI route", () => {
  assert.equal(MANAGER_DASHBOARD_PATH, "/api/manager/dashboard/overview");
  assert.equal(
    managerDashboardUrl({
      start_date: "2026-11-01",
      end_date: "2026-11-30",
      group_by: "auto",
      popular_sort: "quantity",
    }),
    "/api/manager/dashboard/overview?start_date=2026-11-01&end_date=2026-11-30&group_by=auto&popular_sort=quantity",
  );
});

test("getManagerDashboard requests /overview with cookies, filters and abort signal", async (t) => {
  const calls = [];
  t.mock.method(axios, "request", async (config) => {
    calls.push(config);
    return { status: 200, data: { period: { start_date: "2026-11-01" } } };
  });
  const controller = new AbortController();
  const data = await api.getManagerDashboard(
    {
      start_date: "2026-11-01",
      end_date: "2026-11-30",
      group_by: "week",
      popular_sort: "revenue",
    },
    { signal: controller.signal },
  );
  assert.deepEqual(data, { period: { start_date: "2026-11-01" } });
  assert.equal(calls.length, 1);
  const { url, withCredentials, signal } = calls[0];
  const parsed = new URL(url, "http://localhost");
  assert.equal(parsed.pathname, "/api/manager/dashboard/overview");
  assert.deepEqual(Object.fromEntries(parsed.searchParams), {
    start_date: "2026-11-01",
    end_date: "2026-11-30",
    group_by: "week",
    popular_sort: "revenue",
  });
  assert.equal(withCredentials, true);
  assert.equal(signal, controller.signal);
});

test("getManagerDashboard surfaces the backend detail on errors", async (t) => {
  t.mock.method(axios, "request", async () => ({
    status: 401,
    data: { detail: "Please sign in as a manager to continue." },
  }));
  await assert.rejects(
    () => api.getManagerDashboard({}),
    /Please sign in as a manager to continue\./,
  );
});
