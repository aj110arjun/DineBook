/**
 * Display helpers for the booking floor plan. The backend is the source of
 * truth for positions, availability and recommendations
 * (DineBookBackend/app/services/seating_layout.py); these pure functions only
 * turn that data into a 2D matrix the picker can render and navigate.
 */
import { displayTableLayout } from "./tableFloorLayout.js";

/** Visual states the picker can show, in legend order. */
export const TABLE_STATES = [
  "available",
  "selected",
  "held",
  // Held back by the restaurant for Flexi Seating (assigned by the restaurant, not selectable).
  "flexi",
  "reserved",
  "occupied",
  "maintenance",
  "inactive",
];

/** Display labels for each table state on the floor picker. */
export const TABLE_STATE_LABELS = {
  available: "Available",
  selected: "Selected",
  // Another guest is completing payment; frees up if their hold expires.
  held: "On hold",
  flexi: "Flexi Seating",
  reserved: "Reserved",
  occupied: "Occupied",
  maintenance: "Maintenance",
  inactive: "Inactive",
};

/** States that only appear in the legend when a table actually has them. */
export const OPTIONAL_TABLE_STATES = new Set(["flexi"]);

/** Legend states for a set of tables (optional states only when present). */
export function legendStates(tables = []) {
  const present = new Set(tables.map((table) => table.status));
  return TABLE_STATES.filter(
    (state) => !OPTIONAL_TABLE_STATES.has(state) || present.has(state),
  );
}

/** The state a table is drawn in; selection wins over availability. */
export function tableVisualState(table, selectedIds = new Set()) {
  const ids = selectedIds instanceof Set ? selectedIds : new Set(selectedIds);
  if (ids.has(table.id) && table.status === "available") return "selected";
  return TABLE_STATES.includes(table.status) ? table.status : "inactive";
}

/**
 * Build a cropped 2D matrix (`cells[row][col]` = table or null) for the given
 * tables. Rows/columns are trimmed to the tables' bounding box so floors of any
 * size render compactly; empty cells stay `null` so gaps are visible. O(n + R·C).
 * A second table claiming an occupied cell (should never happen: the database
 * forbids it) is moved to the next free cell after the plan instead of hidden.
 */
export function buildFloorMatrix(tables) {
  const laidOut = displayTableLayout(tables);
  if (!laidOut.length) return { rows: 0, cols: 0, cells: [], positions: {} };

  const minRow = Math.min(...laidOut.map((table) => table.displayRow));
  const minCol = Math.min(...laidOut.map((table) => table.displayCol));
  const taken = new Map();
  const overflow = [];
  for (const table of laidOut) {
    const key = `${table.displayRow - minRow}:${table.displayCol - minCol}`;
    if (taken.has(key)) overflow.push(table);
    else taken.set(key, table);
  }

  let rows = Math.max(...laidOut.map((t) => t.displayRow - minRow)) + 1;
  const cols = Math.max(...laidOut.map((t) => t.displayCol - minCol)) + 1;
  overflow.forEach((table, index) => {
    const row = rows + Math.floor(index / cols);
    taken.set(`${row}:${index % cols}`, table);
  });
  if (overflow.length) rows += Math.ceil(overflow.length / cols);

  const positions = {};
  const cells = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => {
      const table = taken.get(`${row}:${col}`) || null;
      if (table) positions[table.id] = [row, col];
      return table;
    }),
  );
  return { rows, cols, cells, positions };
}

const DIRECTIONS = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/**
 * Next table position for keyboard navigation. Arrow keys jump over empty
 * cells to the nearest table in that direction (preferring the same row or
 * column); Home/End go to the first/last table. Returns null when nothing lies
 * that way, so focus stays put.
 */
export function nextTablePosition(matrix, [row, col], key) {
  const tablesIn = [];
  matrix.cells.forEach((cells, r) =>
    cells.forEach((table, c) => table && tablesIn.push([r, c])),
  );
  if (!tablesIn.length) return null;
  if (key === "Home") return tablesIn[0];
  if (key === "End") return tablesIn[tablesIn.length - 1];
  const direction = DIRECTIONS[key];
  if (!direction) return null;
  const [dRow, dCol] = direction;
  let best = null;
  let bestScore = Infinity;
  for (const [r, c] of tablesIn) {
    const ahead = dRow ? (r - row) * dRow : (c - col) * dCol;
    if (ahead <= 0) continue;
    const sideways = dRow ? Math.abs(c - col) : Math.abs(r - row);
    // Same-line tables win; otherwise the closest diagonal-ish one.
    const score = sideways * 1000 + ahead;
    if (score < bestScore) {
      bestScore = score;
      best = [r, c];
    }
  }
  return best;
}

/** Order-insensitive identity of a table selection. */
export function selectionKey(ids) {
  return [...ids].map(String).sort().join(",");
}

/** The recommendation whose tables exactly match the current selection, if any. */
export function matchingRecommendation(recommendations, selectedIds) {
  if (!selectedIds.length) return null;
  const key = selectionKey(selectedIds);
  return (
    recommendations.find((rec) => selectionKey(rec.table_ids) === key) || null
  );
}

/**
 * Keep only recommendations whose tables are all present and available in the
 * current availability payload (defensive: both come from one response).
 */
export function usableRecommendations(recommendations, tables) {
  const byId = new Map(tables.map((table) => [table.id, table]));
  return (recommendations || []).filter(
    (rec) =>
      rec.table_ids.length > 0 &&
      rec.table_ids.every((id) => byId.get(id)?.status === "available"),
  );
}

/** Summary line for a recommendation card. */
export function recommendationSummary(rec) {
  const tablesLabel = `${rec.table_count} table${rec.table_count === 1 ? "" : "s"}`;
  const excess =
    rec.excess_capacity === 0
      ? "no empty seats"
      : `${rec.excess_capacity} spare seat${rec.excess_capacity === 1 ? "" : "s"}`;
  return `${tablesLabel} · ${rec.total_capacity} seats · ${excess}`;
}
