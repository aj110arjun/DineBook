/**
 * Spatial helpers for manual multi-table selection on the floor plan.
 *
 * The backend recommendations (DineBookBackend/app/services/seating_layout.py)
 * only combine tables the restaurant allows to be joined. When a guest instead
 * picks tables by hand and still needs seats, these helpers point at the free
 * tables *nearest* to what they already picked, so a split party stays close.
 * Suggestions are advisory: nothing is selected automatically, tables are not
 * described as joined, and the booking API re-validates every table.
 *
 * Positions are the matrix coordinates the availability API returns for every
 * table (`grid_row`, `grid_col`; tables without a configured position get a
 * computed one there too).
 */

/** |r1 - r2| + |c1 - c2| — walking distance on the floor grid. O(1). */
export function manhattanDistance([rowA, colA], [rowB, colB]) {
  return Math.abs(rowA - rowB) + Math.abs(colA - colB);
}

function position(table) {
  return Number.isInteger(table?.grid_row) && Number.isInteger(table?.grid_col)
    ? [table.grid_row, table.grid_col]
    : null;
}

/**
 * Free tables closest to the current selection, for a party that still needs
 * `guests - selectedSeats` seats.
 *
 * Greedy order, chosen so the first suggestion is the best single next pick:
 *   1. tables that cover all remaining seats on their own (finish the booking);
 *   2. smallest Manhattan distance to any selected table on the same floor;
 *   3. fewest spare seats left over (smallest suitable table);
 *   4. table number (stable output).
 *
 * Only tables on a floor that already has a selected table are considered —
 * a party is never split across floors by a suggestion.
 *
 * Complexity: O(F + C·S + C log C) for F tables, C candidates, S selected.
 * Lookups use a Map (id → table) and a Set (selected ids), so nothing scans
 * the floor repeatedly.
 */
export function nearbyTableSuggestions(
  tables,
  selectedIds,
  guests,
  { limit = 3 } = {},
) {
  const byId = new Map(tables.map((table) => [table.id, table]));
  const selected = new Set(selectedIds);
  const chosen = [...selected].map((id) => byId.get(id)).filter(Boolean);
  if (!chosen.length) return [];
  const seats = chosen.reduce((sum, table) => sum + Number(table.capacity), 0);
  const remaining = Number(guests) - seats;
  if (!(remaining > 0)) return [];

  // floor id -> positions of the selected tables on that floor
  const anchorsByFloor = new Map();
  for (const table of chosen) {
    const at = position(table);
    if (!at) continue;
    if (!anchorsByFloor.has(table.floor_id))
      anchorsByFloor.set(table.floor_id, []);
    anchorsByFloor.get(table.floor_id).push(at);
  }

  const candidates = [];
  for (const table of tables) {
    if (selected.has(table.id) || table.status !== "available") continue;
    const anchors = anchorsByFloor.get(table.floor_id);
    const at = position(table);
    if (!anchors || !at) continue;
    const distance = Math.min(
      ...anchors.map((anchor) => manhattanDistance(anchor, at)),
    );
    const capacity = Number(table.capacity);
    candidates.push({
      table,
      distance,
      coversRemaining: capacity >= remaining,
      spareSeats: Math.max(0, capacity - remaining),
    });
  }

  candidates.sort(
    (a, b) =>
      Number(b.coversRemaining) - Number(a.coversRemaining) ||
      a.distance - b.distance ||
      a.spareSeats - b.spareSeats ||
      String(a.table.table_number).localeCompare(
        String(b.table.table_number),
        undefined,
        { numeric: true },
      ),
  );

  return candidates.slice(0, limit).map((candidate) => ({
    ...candidate,
    remainingSeats: remaining,
    reason: suggestionReason(candidate, remaining),
  }));
}

/** Explain why a table is suggested for the remaining party size. */
export function suggestionReason(
  { distance, coversRemaining, table },
  remaining,
) {
  const where =
    distance <= 1
      ? "Right next to your table"
      : `${distance} spaces from your table`;
  const fit = coversRemaining
    ? `seats the remaining ${remaining}`
    : `adds ${table.capacity} of the ${remaining} seats still needed`;
  return `${where} · ${fit}`;
}
