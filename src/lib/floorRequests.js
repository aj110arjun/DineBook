/**
 * Request builders for floor, zone and table management
 * (DineBookBackend/app/routers/restaurants/dining.py).
 */

function segment(id, label) {
  if (id === undefined || id === null || id === "")
    throw new Error(`A ${label} ID is required.`);
  return encodeURIComponent(String(id));
}

/** Collapses whitespace in a user-entered name. */
export function cleanName(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

/** Zone names typed one per line when creating a floor. */
export function parseZoneNames(text) {
  return String(text ?? "")
    .split("\n")
    .map((value) => value.trim())
    .filter(Boolean);
}

/** POST /api/manager/floors or PATCH /api/manager/floors/{id}. */
export function floorRequest({
  editingFloorId,
  floorNumber,
  name,
  description,
  zoneNames,
}) {
  const body = {
    floor_number: Number(floorNumber),
    floor_name: cleanName(name),
    description: String(description ?? "").trim() || null,
    // Zones can only be seeded on creation; existing floors edit zones separately.
    ...(!editingFloorId && { zones: parseZoneNames(zoneNames) }),
  };
  return editingFloorId
    ? {
        path: `/api/manager/floors/${segment(editingFloorId, "floor")}`,
        options: { method: "PATCH", body },
      }
    : { path: "/api/manager/floors", options: { method: "POST", body } };
}

/** Request to deactivate a floor. */
export function deactivateFloorRequest(floorId) {
  return {
    path: `/api/manager/floors/${segment(floorId, "floor")}`,
    options: { method: "DELETE" },
  };
}

/** A floor can be deactivated only once none of its tables is in service. */
export function canDeactivateFloor(floor) {
  return (floor?.tables || []).every((table) => table.status === "inactive");
}

/** POST /api/manager/floors/{floorId}/zones or PATCH …/zones/{zoneId}. */
export function zoneRequest({ floorId, zoneId, name }) {
  const base = `/api/manager/floors/${segment(floorId, "floor")}/zones`;
  return {
    path: zoneId ? `${base}/${segment(zoneId, "zone")}` : base,
    options: {
      method: zoneId ? "PATCH" : "POST",
      body: { name: String(name ?? "").trim() },
    },
  };
}

/** Request to delete a zone from a floor. */
export function deleteZoneRequest({ floorId, zoneId }) {
  return {
    path: `/api/manager/floors/${segment(floorId, "floor")}/zones/${segment(zoneId, "zone")}`,
    options: { method: "DELETE" },
  };
}

/** POST /api/manager/tables or PATCH /api/manager/tables/{id} (TableCreate/TableUpdate). */
export function tableRequest({ editingTableId, form }) {
  const body = {
    floor_id: form.floorId,
    zone_id: form.zoneId || null,
    table_number: String(form.number ?? "").trim(),
    capacity: Number(form.seats),
    reservation_fee: Number(form.reservationFee),
    extra_hour_fee: Number(form.extraHourFee),
    grid_row: Number(form.gridRow),
    grid_col: Number(form.gridCol),
    table_type: form.shape,
    status: form.tableStatus,
  };
  if (typeof form.reservedForFlexi === "boolean")
    body.reserved_for_flexi = form.reservedForFlexi;
  return editingTableId
    ? {
        path: `/api/manager/tables/${segment(editingTableId, "table")}`,
        options: { method: "PATCH", body },
      }
    : { path: "/api/manager/tables", options: { method: "POST", body } };
}

/** Request to delete a table. */
export function deleteTableRequest(tableId) {
  return {
    path: `/api/manager/tables/${segment(tableId, "table")}`,
    options: { method: "DELETE" },
  };
}
