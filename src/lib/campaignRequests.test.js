/** Unit tests for campaign request helpers. */

import test from "node:test";
import assert from "node:assert/strict";
import {
  campaignBannerPath,
  campaignFormPayload,
  campaignQuotePayload,
  campaignToForm,
  emptyCampaignForm,
  isoToWallTime,
  managedCampaignPath,
  managedCampaignsPath,
  publicCampaignsPath,
  reservationCampaignFields,
  validateCampaignForm,
  wallTimeToIso,
} from "./campaignRequests.js";

test("public and management paths match the FastAPI routes", () => {
  assert.equal(
    publicCampaignsPath(),
    "/api/customer/campaigns?status=CURRENT&page=1&page_size=12",
  );
  assert.equal(
    publicCampaignsPath({ status: "ACTIVE", restaurantId: "r1", pageSize: 5 }),
    "/api/customer/campaigns?status=ACTIVE&page=1&page_size=5&restaurant_id=r1",
  );
  assert.equal(
    managedCampaignsPath("admin", {
      status: "EXPIRED",
      search: " fest ",
      audience: "GLOBAL",
      page: 2,
    }),
    "/api/admin/campaigns?page=2&page_size=20&status=EXPIRED&search=fest&scope=GLOBAL",
  );
  // Managers have no audience filter: the backend scopes them to their restaurant.
  assert.equal(
    managedCampaignsPath("manager", { audience: "GLOBAL" }),
    "/api/manager/campaigns?page=1&page_size=20",
  );
  assert.equal(
    managedCampaignPath("manager", "a/b"),
    "/api/manager/campaigns/a%2Fb",
  );
  assert.equal(
    campaignBannerPath("admin", "x"),
    "/api/admin/campaigns/x/banner",
  );
  assert.throws(
    () => managedCampaignsPath("customer"),
    /Unknown campaign scope/,
  );
  assert.throws(() => managedCampaignPath("admin", ""), /campaign ID/);
});

test("quote and booking fields never carry a client-side discount amount", () => {
  assert.deepEqual(
    campaignQuotePayload({
      restaurantId: "r1",
      tableIds: ["t1", "t2"],
      durationMinutes: "120",
      campaignCode: " diwali20 ",
    }),
    {
      restaurant_id: "r1",
      table_ids: ["t1", "t2"],
      duration_minutes: 120,
      campaign_id: null,
      campaign_code: "DIWALI20",
    },
  );
  assert.deepEqual(
    reservationCampaignFields({
      valid: true,
      campaignId: "c1",
      campaignCode: null,
      discount_amount: 999,
    }),
    { campaign_id: "c1", campaign_code: null },
  );
  assert.deepEqual(
    reservationCampaignFields({ valid: false, campaignId: "c1" }),
    {},
  );
  assert.deepEqual(reservationCampaignFields(null), {});
});

test("form times are IST wall-clock times sent with an explicit offset", () => {
  assert.equal(wallTimeToIso("2026-10-25T23:59"), "2026-10-25T23:59:00+05:30");
  assert.equal(wallTimeToIso("2026-10-25"), null);
  assert.equal(wallTimeToIso(""), null);
  assert.equal(isoToWallTime("2026-10-25T18:29:00Z"), "2026-10-25T23:59");
  assert.equal(isoToWallTime("2026-10-25T18:29:00+00:00"), "2026-10-25T23:59");
  assert.equal(isoToWallTime("garbage"), "");
  // Zones with daylight saving resolve the correct offset for the date.
  assert.equal(
    wallTimeToIso("2026-07-01T12:00", "Europe/London"),
    "2026-07-01T12:00:00+01:00",
  );
  assert.equal(
    wallTimeToIso("2026-12-01T12:00", "Europe/London"),
    "2026-12-01T12:00:00+00:00",
  );
});

test("validation mirrors the backend rules", () => {
  const valid = {
    ...emptyCampaignForm(),
    title: "Diwali Special",
    discount_value: "20",
    starts_at: "2026-10-15T00:00",
    expires_at: "2026-10-25T23:59",
  };
  assert.deepEqual(validateCampaignForm(valid), {});
  const errors = validateCampaignForm({
    ...valid,
    title: "Hi",
    discount_value: "120",
    expires_at: "2026-10-14T00:00",
    coupon_code: "bad code",
    max_redemptions: "1.5",
    per_customer_limit: "0",
    max_discount: "-1",
  });
  assert.deepEqual(Object.keys(errors).sort(), [
    "coupon_code",
    "discount_value",
    "expires_at",
    "max_discount",
    "max_redemptions",
    "per_customer_limit",
    "title",
  ]);
  assert.equal(
    validateCampaignForm({ ...valid, discount_value: "0" }).discount_value,
    "Enter a discount above 0.",
  );
  assert.deepEqual(
    validateCampaignForm({
      ...valid,
      discount_type: "NONE",
      discount_value: "",
    }),
    {},
  );
  assert.ok(validateCampaignForm({ ...valid, starts_at: "" }).starts_at);
});

test("form ⇄ payload conversion keeps types and scope rules", () => {
  const form = {
    ...emptyCampaignForm(),
    title: " Diwali Special ",
    discount_type: "FIXED",
    discount_value: "100",
    max_discount: "50",
    coupon_code: "diwali",
    max_redemptions: "10",
    starts_at: "2026-10-15T00:00",
    expires_at: "2026-10-25T23:59",
    restaurant_id: "r1",
  };
  const admin = campaignFormPayload(form, { scope: "admin", isNew: true });
  assert.equal(admin.title, "Diwali Special");
  assert.equal(admin.max_discount, null, "caps only apply to percentages");
  assert.equal(admin.coupon_code, "DIWALI");
  assert.equal(admin.max_redemptions, 10);
  assert.equal(admin.per_customer_limit, null);
  assert.equal(admin.minimum_booking_amount, "0");
  assert.equal(admin.restaurant_id, "r1");
  assert.equal(admin.starts_at, "2026-10-15T00:00:00+05:30");
  const manager = campaignFormPayload(form, { scope: "manager", isNew: true });
  assert.equal("restaurant_id" in manager, false);
  const promo = campaignFormPayload(
    { ...form, discount_type: "NONE" },
    { scope: "admin", isNew: true },
  );
  assert.equal(promo.discount_type, null);
  assert.equal(promo.discount_value, null);

  const round = campaignToForm({
    title: "Diwali",
    campaign_type: "FESTIVAL",
    discount_type: null,
    discount_value: null,
    minimum_booking_amount: 0,
    starts_at: "2026-10-14T18:30:00Z",
    expires_at: "2026-10-25T18:29:00Z",
    is_active: false,
    restaurant_id: null,
  });
  assert.equal(round.discount_type, "NONE");
  assert.equal(round.starts_at, "2026-10-15T00:00");
  assert.equal(round.expires_at, "2026-10-25T23:59");
  assert.equal(round.is_active, false);
  assert.equal(round.restaurant_id, "");
});
