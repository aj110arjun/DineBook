/** Interactive floor-plan picker for choosing one or more tables. */

import { useRef, useState } from "react";
import "../assets/css/TableFloorPicker.css";
import useChangeFlag from "../hooks/useChangeFlag.js";
import { hasTablePosition } from "../lib/tableFloorLayout.js";
import {
  TABLE_STATE_LABELS,
  legendStates,
  buildFloorMatrix,
  matchingRecommendation,
  nextTablePosition,
  recommendationSummary,
  tableVisualState,
  usableRecommendations,
} from "../lib/floorMatrix.js";
import { tableBookingFee } from "../lib/reservationPricing.js";
import { nearbyTableSuggestions } from "../lib/floorSpatial.js";

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(amount);

/**
 * Show the floor plan and let the user pick tables, keeping the selection valid for the party
 * size.
 */
export default function TableFloorPicker({
  tables,
  selectedIds,
  onChange,
  guests,
  recommendations = [],
}) {
  const [activeFloor, setActiveFloor] = useState(null);
  const [activeZone, setActiveZone] = useState("all");
  const [notice, setNotice] = useState("");
  const [focusedId, setFocusedId] = useState(null);
  const cellRefs = useRef(new Map());

  const floors = Array.from(
    new Map(tables.map((table) => [table.floor_id, table.floor_name])),
  );

  const floorId = floors.some(([id]) => id === activeFloor)
    ? activeFloor
    : floors[0]?.[0];

  const floorTables = tables.filter((table) => table.floor_id === floorId);
  const zones = Array.from(
    new Map(
      floorTables.map((table) => [
        table.zone_id || "general",
        table.zone_name || "General seating",
      ]),
    ),
  );
  const zoneId =
    activeZone === "all" || zones.some(([id]) => id === activeZone)
      ? activeZone
      : "all";
  const zoneTables = floorTables.filter(
    (table) => zoneId === "all" || (table.zone_id || "general") === zoneId,
  );

  const matrix = buildFloorMatrix(zoneTables);
  const hasAutomaticLayout = floorTables.some(
    (table) => table.layout_source === "automatic",
  );
  const hasUnpositionedTables = floorTables.some(
    (table) => !hasTablePosition(table),
  );

  const selectedSet = new Set(selectedIds);
  const selected = tables.filter((table) => selectedSet.has(table.id));
  const seats = selected.reduce((sum, table) => sum + table.capacity, 0);
  const total =
    selected.reduce(
      (sum, table) => sum + Math.round(tableBookingFee(table) * 100),
      0,
    ) / 100;

  const suggestions = usableRecommendations(recommendations, tables);
  // Manual selection still short of seats: point at the closest free tables.
  const nearby =
    selected.length > 0 && seats < Number(guests)
      ? nearbyTableSuggestions(tables, selectedIds, guests)
      : [];
  const activeSuggestion = matchingRecommendation(suggestions, selectedIds);
  const tableNumberById = new Map(
    tables.map((table) => [table.id, table.table_number]),
  );

  const floorLabel = floors.find(([id]) => id === floorId)?.[1] || "Restaurant";
  const tabbableId =
    focusedId && matrix.positions[focusedId]
      ? focusedId
      : matrix.cells.flat().find(Boolean)?.id;

  function toggle(table) {
    if (table.status !== "available") return;

    if (!selectedSet.has(table.id) && seats >= Number(guests)) {
      setNotice(
        `Your selected tables already have enough seats for ${guests} guests. Remove a table first to change your selection.`,
      );
      return;
    }

    const nextIds = selectedSet.has(table.id)
      ? selectedIds.filter((id) => id !== table.id)
      : [...selectedIds, table.id];

    setNotice("");
    onChange(nextIds);
  }

  function chooseRecommendation(rec) {
    setNotice("");
    setActiveFloor(rec.floor_id);
    setActiveZone("all");
    onChange([...rec.table_ids]);
  }

  function handleGridKeyDown(event) {
    const current = focusedId && matrix.positions[focusedId];
    if (!current) return;
    const next = nextTablePosition(matrix, current, event.key);
    if (!next) return;
    event.preventDefault();
    const table = matrix.cells[next[0]][next[1]];
    setFocusedId(table.id);
    cellRefs.current.get(table.id)?.focus();
  }

  return (
    <section className="floor-picker">
      <header className="floor-picker__header">
        <div>
          <h2>Select your tables</h2>
          <p>Choose available tables for {guests} guests.</p>
        </div>
        <div>
          <span>
            {selected.length} table{selected.length === 1 ? "" : "s"} · {seats}/
            {guests} seats
          </span>
          {selectedIds.length > 0 && (
            <button
              type="button"
              className="floor-picker__clear"
              onClick={() => {
                setNotice("");
                onChange([]);
              }}
            >
              Clear selection
            </button>
          )}
        </div>
      </header>

      {suggestions.length > 0 && (
        <section
          className="floor-picker__recommendations"
          aria-labelledby="floor-picker-recommendations-title"
        >
          <div className="floor-picker__recommendations-head">
            <h3 id="floor-picker-recommendations-title">
              Recommended for {guests} guests
            </h3>
            <p>
              Tap a suggestion to select it, or pick tables yourself on the
              floor plan below.
            </p>
          </div>
          <div
            className="floor-picker__recommendation-list"
            role="group"
            aria-label="Recommended table combinations"
          >
            {suggestions.map((rec, index) => {
              const isActive = activeSuggestion?.id === rec.id;
              const labels = rec.table_ids.map(
                (id) => tableNumberById.get(id) || id,
              );
              return (
                <button
                  key={rec.id}
                  type="button"
                  className={[
                    "floor-picker__recommendation",
                    isActive ? "is-active" : "",
                  ].join(" ")}
                  aria-pressed={isActive}
                  aria-label={`${index === 0 ? "Best match: " : ""}Tables ${labels.join(" and ")}, ${rec.floor_name}${rec.zone_name ? `, ${rec.zone_name}` : ""}, ${recommendationSummary(rec)}`}
                  onClick={() => chooseRecommendation(rec)}
                >
                  {index === 0 && (
                    <span className="floor-picker__badge">Best match</span>
                  )}
                  <strong>{labels.join(" + ")}</strong>
                  <span>
                    {rec.total_capacity} seats
                    {rec.excess_capacity > 0
                      ? ` · ${rec.excess_capacity} spare`
                      : " · exact fit"}
                  </span>
                  <small>
                    {rec.table_count} table{rec.table_count === 1 ? "" : "s"} ·{" "}
                    {rec.floor_name}
                    {rec.zone_name ? ` · ${rec.zone_name}` : ""}
                  </small>
                  {Array.isArray(rec.reasons) && rec.reasons.length > 0 && (
                    <span className="floor-picker__reasons">
                      {rec.reasons.map((reason) => (
                        <span key={reason}>{reason}</span>
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="floor-picker__floors" aria-label="Restaurant floors">
        {floors.map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={floorId === id}
            onClick={() => {
              setActiveFloor(id);
              setActiveZone("all");
              setNotice("");
            }}
          >
            {name}
          </button>
        ))}
      </div>

      {floorTables.some((table) => table.zone_id) && (
        <div
          className="floor-picker__floors"
          role="group"
          aria-label="Floor zones"
        >
          <button
            type="button"
            aria-pressed={zoneId === "all"}
            onClick={() => setActiveZone("all")}
          >
            All zones
          </button>
          {zones.map(([id, name]) => (
            <button
              type="button"
              key={id}
              aria-pressed={zoneId === id}
              onClick={() => {
                setActiveZone(id);
                setNotice("");
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="floor-picker__viewport">
        {matrix.rows > 0 && (
          <div
            // Keyed by floor so switching floors replays the map's entrance (motion.css).
            key={floorId}
            className="floor-picker__map"
            role="grid"
            aria-label={`${floorLabel} tables`}
            aria-rowcount={matrix.rows}
            aria-colcount={matrix.cols}
            style={{
              gridTemplateColumns: `repeat(${matrix.cols}, var(--floor-cell-size))`,
            }}
            onKeyDown={handleGridKeyDown}
          >
            {matrix.cells.map((cells, row) => (
              <div
                className="floor-picker__row"
                role="row"
                aria-rowindex={row + 1}
                key={row}
              >
                {cells.map((table, col) =>
                  table ? (
                    <div
                      key={table.id}
                      role="gridcell"
                      aria-colindex={col + 1}
                      className="floor-picker__cell"
                    >
                      <TableButton
                        table={table}
                        state={tableVisualState(table, selectedSet)}
                        tabbable={table.id === tabbableId}
                        buttonRef={(node) => {
                          if (node) cellRefs.current.set(table.id, node);
                          else cellRefs.current.delete(table.id);
                        }}
                        onFocus={() => setFocusedId(table.id)}
                        onSelect={() => toggle(table)}
                      />
                    </div>
                  ) : (
                    <div
                      key={`empty-${row}-${col}`}
                      role="gridcell"
                      aria-colindex={col + 1}
                      aria-label="Empty floor space"
                      className="floor-picker__cell floor-picker__cell--empty"
                    />
                  ),
                )}
              </div>
            ))}
          </div>
        )}

        {!floorTables.length && (
          <p className="floor-picker__notice">
            No tables are available on this floor.
          </p>
        )}
      </div>

      {hasAutomaticLayout && (
        <p className="floor-picker__notice">
          Default table layout. Select available tables to combine their seats.
        </p>
      )}

      {hasUnpositionedTables && (
        <p className="floor-picker__notice">
          Tables without confirmed positions are shown in a default layout.
          Select any available tables to combine their seats.
        </p>
      )}

      <div className="floor-picker__legend">
        {legendStates(tables).map((state) => (
          <span key={state}>
            <i className={`floor-picker__swatch--${state}`} />{" "}
            {TABLE_STATE_LABELS[state]}
          </span>
        ))}
        <span>
          <i className="floor-picker__swatch--empty" /> Empty space
        </span>
      </div>

      <div className="floor-picker__summary" aria-live="polite">
        <div>
          <strong>
            {selected.length
              ? selected.map((table) => table.table_number).join(" + ")
              : "No tables selected"}
          </strong>
          <p>
            {seats} seats · {guests} guests
            {selected.length > 0 && seats > Number(guests)
              ? ` · ${seats - Number(guests)} spare`
              : ""}
          </p>
          {tables.some((table) => Number(table.extra_fee_amount) > 0) && (
            <p>Prices include extra time for your selected dining period.</p>
          )}
        </div>
        <strong>{money(total)}</strong>
      </div>

      {notice && (
        <p className="floor-picker__notice" role="alert">
          {notice}
        </p>
      )}

      {selected.length > 0 && seats < Number(guests) && (
        <p className="floor-picker__notice" role="alert">
          Select more tables to seat all {guests} guests.{" "}
          {Number(guests) - seats} more seats needed.
        </p>
      )}
      {nearby.length > 0 && (
        <section
          className="floor-picker__nearby"
          aria-labelledby="floor-picker-nearby-title"
        >
          <h3 id="floor-picker-nearby-title">
            Free tables near your selection
          </h3>
          <p>
            Closest first. Tables are booked separately and are not pushed
            together unless the restaurant arranges it.
          </p>
          <ul>
            {nearby.map(({ table, reason }) => (
              <li key={table.id}>
                <button
                  type="button"
                  aria-label={`Add table ${table.table_number}, ${table.capacity} seats. ${reason}`}
                  onClick={() => {
                    setActiveFloor(table.floor_id);
                    toggle(table);
                  }}
                >
                  <strong>
                    Table {table.table_number} · {table.capacity} seats
                  </strong>
                  <small>{reason}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {selected.length > 0 && seats >= Number(guests) && (
        <p className="ux-capacity-complete" role="status">
          Enough seats selected for {guests} guests. Continue to checkout.
        </p>
      )}
    </section>
  );
}

function TableButton({ table, state, tabbable, buttonRef, onFocus, onSelect }) {
  const unavailable = table.status !== "available";
  // Flash when another guest takes this table while the plan is open; the
  // status label and aria-label below already say it is unavailable.
  const justTaken = useChangeFlag(
    table.status,
    (before, after) => before === "available" && after !== "available",
  );
  const fee = money(tableBookingFee(table));
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={tabbable ? 0 : -1}
      // aria-disabled (not disabled) keeps unavailable tables reachable by keyboard.
      aria-disabled={unavailable || undefined}
      aria-pressed={state === "selected"}
      title={table.zone_name || "General seating"}
      aria-label={`Table ${table.table_number}${table.zone_name ? `, ${table.zone_name}` : ""}, ${table.capacity} seats, ${fee}, ${unavailable ? `unavailable (${TABLE_STATE_LABELS[state] || "Unavailable"})` : "available"}`}
      className={[
        "floor-picker__table",
        `floor-picker__table--${table.table_type}`,
        `floor-picker__table--${state}`,
        state === "selected" ? "is-selected" : "",
        justTaken ? "is-just-taken" : "",
      ].join(" ")}
      onFocus={onFocus}
      onClick={onSelect}
    >
      <strong>{table.table_number}</strong>
      <span>{table.capacity} seats</span>
      <small>{unavailable ? TABLE_STATE_LABELS[state] : fee}</small>
    </button>
  );
}
