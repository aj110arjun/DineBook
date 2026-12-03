// Development-only preview. All floors, tables and recommendations are synthetic.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import TableFloorPicker from "../src/components/TableFloorPicker.jsx";
import "../src/assets/css/index.css";
import "../src/assets/css/styles.css";
import "../src/assets/css/design-system.css";
import "../src/assets/css/layout-refresh.css";
import "../src/assets/css/ux-improvements.css";
import "../src/assets/css/ui-experience.css";

const table = (id, row, col, extra = {}) => ({
  id,
  floor_id: "ground",
  floor_name: "Ground Floor",
  zone_id: "main",
  zone_name: "Main hall",
  table_number: id.toUpperCase(),
  capacity: 4,
  reservation_fee: 250,
  status: "available",
  table_type: "square",
  grid_row: row,
  grid_col: col,
  layout_source: "configured",
  ...extra,
});

const tables = [
  table("t01", 0, 0, { capacity: 2 }),
  table("t02", 0, 1),
  table("t03", 0, 3, { status: "reserved" }),
  table("t04", 1, 1, { capacity: 6, table_type: "rectangle" }),
  table("t05", 1, 2, { capacity: 2 }),
  table("t06", 2, 0, { status: "occupied" }),
  table("t07", 2, 3, { status: "maintenance", table_type: "round" }),
  table("w1", 0, 5, {
    zone_id: "window",
    zone_name: "Window",
    table_type: "round",
    status: "held",
  }),
  table("w2", 1, 5, { zone_id: "window", zone_name: "Window", capacity: 2 }),
  table("u1", 0, 0, {
    floor_id: "upper",
    floor_name: "Rooftop",
    zone_id: null,
    zone_name: null,
  }),
  table("u2", 0, 1, {
    floor_id: "upper",
    floor_name: "Rooftop",
    zone_id: null,
    zone_name: null,
    capacity: 6,
  }),
];

const rec = (
  ids,
  total,
  excess,
  score,
  floor = ["ground", "Ground Floor", "Main hall"],
) => ({
  id: ids.join(","),
  table_ids: ids,
  table_numbers: ids.map((id) => id.toUpperCase()),
  floor_id: floor[0],
  floor_name: floor[1],
  zone_name: floor[2],
  total_capacity: total,
  excess_capacity: excess,
  table_count: ids.length,
  score,
  reasons: [
    ids.length === 1
      ? "One table seats everyone, so nothing has to be joined."
      : `${ids.length} neighbouring tables in ${floor[2] || floor[1]} that the restaurant allows to be joined.`,
    excess ? `Only ${excess} spare seats.` : "Exact fit for 6 guests.",
  ],
});

const recommendations = [
  rec(["t04"], 6, 0, 100),
  rec(["u2"], 6, 0, 100, ["upper", "Rooftop", null]),
  rec(["t01", "t02"], 6, 0, 80),
  rec(["t02", "t04"], 10, 4, 53),
];

function Preview() {
  const [selected, setSelected] = useState([]);
  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
      <TableFloorPicker
        tables={tables}
        selectedIds={selected}
        onChange={setSelected}
        guests={6}
        recommendations={recommendations}
      />
    </main>
  );
}

createRoot(document.getElementById("root")).render(<Preview />);
