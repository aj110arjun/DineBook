/** Render tests for campaign offers. */

import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import { build } from "vite";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

// A real response captured from GET /api/customer/campaigns and /api/admin/campaigns.
const fixture = JSON.parse(
  await readFile(
    new URL("../../tests/fixtures/campaigns.json", import.meta.url),
    "utf8",
  ),
);
let offers, manager, api, temporary, offset;

async function bundle(entries) {
  const output = await build({
    logLevel: "silent",
    build: {
      ssr: true,
      write: false,
      rollupOptions: {
        input: entries,
        output: { entryFileNames: "[name].js", chunkFileNames: "[name].js" },
      },
    },
  });
  for (const chunk of output.output)
    if (chunk.type === "chunk") {
      const file = join(temporary, chunk.fileName);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, chunk.code);
    }
}

before(async () => {
  temporary = await mkdtemp(join(process.cwd(), "node_modules/.campaigns-"));
  await bundle({
    CampaignOffersSection: "src/components/campaigns/CampaignOffersSection.jsx",
    CampaignManager: "src/components/campaigns/CampaignManager.jsx",
    campaignsApi: "src/features/customer/api/campaignsApi.js",
  });
  offers = await import(
    pathToFileURL(join(temporary, "CampaignOffersSection.js"))
  );
  manager = await import(pathToFileURL(join(temporary, "CampaignManager.js")));
  api = await import(pathToFileURL(join(temporary, "campaignsApi.js")));
  // Anchor the shared clock (captured at import) to the fixture's server time.
  offset = Date.parse(fixture.public.server_time) - Date.now();
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

const renderOffers = (props) =>
  renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(offers.CampaignOffersView, {
        campaigns: fixture.public.items,
        clockOffsetMs: offset,
        now: Date.now(),
        ...props,
      }),
    ),
  );

test("active campaign renders as the hero with a live countdown and discount", () => {
  const html = renderOffers();
  const hero = html.slice(0, html.indexOf("campaign-grid"));
  assert.match(hero, /campaign-card--hero/);
  assert.match(hero, /Diwali Special/);
  assert.match(hero, /20% OFF/);
  assert.match(hero, /up to ₹300/);
  assert.match(hero, /DIWALI20/);
  assert.match(hero, /Offer ends in/);
  // 2 days 14 hours 35 minutes (seconds may tick while the test runs).
  assert.match(hero, /<strong>02<\/strong><span>Days<\/span>/);
  assert.match(hero, /<strong>14<\/strong><span>Hours<\/span>/);
  assert.match(
    hero,
    /role="timer" aria-label="Offer ends in 2 days, 14 hours, 3[45] minutes\."/,
  );
  assert.match(hero, /href="\/customer\/restaurants"/);
  assert.match(hero, /Explore offer/);
});

test("restaurant campaigns and upcoming campaigns render as cards with their own states", () => {
  const html = renderOffers();
  const grid = html.slice(html.indexOf("campaign-grid"));
  assert.match(grid, /Weekend Specials/);
  assert.match(grid, /₹100 OFF/);
  assert.match(grid, /Saffron House/);
  assert.match(grid, /\/customer\/restaurants\/[0-9a-f-]+\/booking\?campaign=/);
  assert.match(grid, /data-phase="upcoming"/);
  assert.match(grid, /Christmas Offers/);
  assert.match(grid, /Starts in/);
  assert.match(grid, /Coming soon/);
  assert.match(grid, /Not started yet/);
  assert.doesNotMatch(html, /-\d+<\/strong>/, "never a negative unit");
});

test("expired campaigns switch to the ended state without negative values", () => {
  const html = renderOffers({ clockOffsetMs: offset + 400 * 24 * 3600 * 1000 });
  assert.doesNotMatch(
    html,
    /campaign-card--hero/,
    "no live hero once all ended",
  );
  assert.match(html, /data-phase="expired"/);
  assert.match(html, /Offer ended/);
  assert.match(html, /This offer has ended\./);
  assert.doesNotMatch(html, /Explore offer/);
  assert.doesNotMatch(html, /DIWALI20/, "codes of ended offers are hidden");
});

test("page refresh: the countdown is recomputed from absolute instants", () => {
  const later = renderOffers({ clockOffsetMs: offset + 24 * 3600 * 1000 });
  assert.match(later, /<strong>01<\/strong><span>Days<\/span>/);
});

test("missing data renders nothing; loading and API failures have clear states", () => {
  assert.equal(renderOffers({ campaigns: [] }), "");
  assert.equal(renderOffers({ campaigns: undefined }), "");
  assert.match(
    renderOffers({ loading: true }),
    /aria-busy="true"[\s\S]*Loading offers/,
  );
  const failed = renderOffers({
    error: new Error("Offers could not be loaded right now."),
    onRetry: () => {},
  });
  assert.match(failed, /role="alert"/);
  assert.match(failed, /Offers could not be loaded right now\./);
  assert.match(failed, /Try again/);
  // A campaign with broken timing is shown without a countdown rather than crashing.
  const broken = renderOffers({
    campaigns: [{ ...fixture.public.items[0], expires_at: null }],
  });
  assert.match(broken, /Offer timing unavailable/);
});

test("management table shows status, audience and usage", () => {
  const html = renderToStaticMarkup(
    createElement(manager.CampaignTable, {
      scope: "admin",
      rows: fixture.managed.items,
      onEdit() {},
      onToggle() {},
      onDelete() {},
    }),
  );
  assert.match(html, /Platform-wide/);
  assert.match(html, /Saffron House/);
  assert.match(html, /campaign-status--scheduled/);
  assert.match(html, /campaign-status--active/);
  assert.match(html, /aria-label="Edit Diwali Special"/);
  assert.match(html, /aria-label="Deactivate Diwali Special"/);
  const managerHtml = renderToStaticMarkup(
    createElement(manager.CampaignTable, {
      scope: "manager",
      rows: [],
      onEdit() {},
      onToggle() {},
      onDelete() {},
    }),
  );
  assert.match(managerHtml, /No campaigns match/);
});

test("getCampaigns measures the server clock offset from the same request", async (t) => {
  const calls = [];
  t.mock.method(axios, "request", async (config) => {
    calls.push(config);
    return { status: 200, data: fixture.public };
  });
  const times = [1000, 1200];
  const result = await api.getCampaigns(
    { restaurantId: "r1" },
    { now: () => times.shift() },
  );
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].url, "http://localhost");
  assert.equal(url.pathname, "/api/customer/campaigns");
  assert.equal(url.searchParams.get("restaurant_id"), "r1");
  assert.equal(result.items.length, 3);
  assert.equal(
    result.clockOffsetMs,
    Date.parse(fixture.public.server_time) + 100 - 1200,
  );
});

test("getCampaigns surfaces API failures with a user-facing message", async (t) => {
  t.mock.method(axios, "request", async () => ({ status: 503, data: {} }));
  await assert.rejects(() => api.getCampaigns(), /Offers could not be loaded/);
  t.mock.method(axios, "request", async () => ({
    status: 200,
    data: { unexpected: true },
  }));
  const empty = await api.getCampaigns();
  assert.deepEqual(empty.items, []);
  assert.equal(empty.clockOffsetMs, 0);
});
