/** Unit tests for floor request builders. */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canDeactivateFloor,
  cleanName,
  deactivateFloorRequest,
  deleteTableRequest,
  deleteZoneRequest,
  floorRequest,
  parseZoneNames,
  tableRequest,
  zoneRequest,
} from "./floorRequests.js";

test("new floors are created with cleaned names and seeded zones", () => {
  assert.deepEqual(
    floorRequest({
      floorNumber: "2",
      name: "  Roof   Top ",
      description: "  ",
      zoneNames: "Bar\n\n  Terrace \n",
    }),
    {
      path: "/api/manager/floors",
      options: {
        method: "POST",
        body: {
          floor_number: 2,
          floor_name: "Roof Top",
          description: null,
          zones: ["Bar", "Terrace"],
        },
      },
    },
  );
});

test("editing a floor patches it without touching zones", () => {
  const request = floorRequest({
    editingFloorId: "f1",
    floorNumber: 1,
    name: "Ground",
    description: " Main hall ",
    zoneNames: "Ignored",
  });
  assert.equal(request.path, "/api/manager/floors/f1");
  assert.equal(request.options.method, "PATCH");
  assert.deepEqual(request.options.body, {
    floor_number: 1,
    floor_name: "Ground",
    description: "Main hall",
  });
});

test("floors deactivate only when every table is inactive", () => {
  assert.equal(canDeactivateFloor({ tables: [] }), true);
  assert.equal(canDeactivateFloor({ tables: [{ status: "inactive" }] }), true);
  assert.equal(
    canDeactivateFloor({
      tables: [{ status: "inactive" }, { status: "maintenance" }],
    }),
    false,
  );
  assert.deepEqual(deactivateFloorRequest("f1"), {
    path: "/api/manager/floors/f1",
    options: { method: "DELETE" },
  });
});

test("zones are created, renamed and deleted under their floor", () => {
  assert.deepEqual(zoneRequest({ floorId: "f1", name: " Patio " }), {
    path: "/api/manager/floors/f1/zones",
    options: { method: "POST", body: { name: "Patio" } },
  });
  assert.deepEqual(
    zoneRequest({ floorId: "f1", zoneId: "z1", name: "Garden" }),
    {
      path: "/api/manager/floors/f1/zones/z1",
      options: { method: "PATCH", body: { name: "Garden" } },
    },
  );
  assert.deepEqual(deleteZoneRequest({ floorId: "f1", zoneId: "z1" }), {
    path: "/api/manager/floors/f1/zones/z1",
    options: { method: "DELETE" },
  });
  assert.throws(() => zoneRequest({ name: "x" }), /floor ID/);
});

test("table forms map to the TableCreate/TableUpdate fields", () => {
  const form = {
    floorId: "f1",
    zoneId: "",
    number: " T-12 ",
    seats: "4",
    reservationFee: "250",
    extraHourFee: "0",
    gridRow: "0",
    gridCol: "3",
    shape: "round",
    tableStatus: "available",
  };
  const expected = {
    floor_id: "f1",
    zone_id: null,
    table_number: "T-12",
    capacity: 4,
    reservation_fee: 250,
    extra_hour_fee: 0,
    grid_row: 0,
    grid_col: 3,
    table_type: "round",
    status: "available",
  };
  assert.deepEqual(tableRequest({ form }), {
    path: "/api/manager/tables",
    options: { method: "POST", body: expected },
  });
  assert.deepEqual(
    tableRequest({ editingTableId: "t9", form: { ...form, zoneId: "z1" } }),
    {
      path: "/api/manager/tables/t9",
      options: { method: "PATCH", body: { ...expected, zone_id: "z1" } },
    },
  );
  assert.deepEqual(deleteTableRequest("t9"), {
    path: "/api/manager/tables/t9",
    options: { method: "DELETE" },
  });
});

test("helpers normalise user input", () => {
  assert.equal(cleanName("  a   b  "), "a b");
  assert.equal(cleanName(undefined), "");
  assert.deepEqual(parseZoneNames(undefined), []);
});
