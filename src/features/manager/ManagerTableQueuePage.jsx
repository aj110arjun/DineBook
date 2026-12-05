/** Manager table queue: waiting parties, seating and table allocation. */

import AnimatedStatusBadge from "../../components/motion/AnimatedStatusBadge.jsx";
import ChangeHighlight from "../../components/motion/ChangeHighlight.jsx";
import { staggerProps } from "../../components/motion/stagger.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "../../assets/css/ReservationOutcome.css";
import "../../assets/css/ManagerTableQueue.css";
import ManagerLayout from "../../components/manager/ManagerLayout.jsx";
import Notice from "../../components/auth/Notice.jsx";
import { requestJson } from "../../lib/authApi.js";
import { confirmAction } from "../../lib/confirmDialog.js";
import {
  POLICY_PATH,
  assignSeatingRequest,
  capacityPath,
  managerPriorityRequest,
  managerPromoteRequest,
  managerPromotionsPath,
  managerQueuePath,
  managerRemoveRequest,
  policyUpdateRequest,
  queueStatus,
} from "../../lib/seatingAllocation.js";

function tomorrow() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function when(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      });
}

const PROMOTION_LABELS = {
  OFFERED: "Offered",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  EXPIRED: "Offer expired",
  SKIPPED: "Passed over",
};

/**
 * Manager "Seating & queue": Flexi Seating and Table Queue rules, seat
 * inventory per time slot, Flexi Seating table assignment, the live queue and
 * its promotion history. Every action is validated by the backend.
 */
export default function ManagerTableQueuePage() {
  const [date, setDate] = useState(tomorrow);
  const [policy, setPolicy] = useState(null);
  const [form, setForm] = useState({});
  const [capacity, setCapacity] = useState(null);
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState([]);
  const [tables, setTables] = useState([]);
  const [assigning, setAssigning] = useState({});
  const [message, setMessage] = useState({ type: "", text: "" });
  const [busy, setBusy] = useState("");

  const loadPolicy = useCallback(async () => {
    const data = await requestJson(POLICY_PATH);
    setPolicy(data);
    setForm(data);
  }, []);

  const loadDay = useCallback(async () => {
    const [capacityData, queueData, historyData] = await Promise.all([
      requestJson(capacityPath(date)),
      requestJson(managerQueuePath({ date })),
      requestJson(managerPromotionsPath(30)),
    ]);
    setCapacity(capacityData);
    setQueue(queueData.entries || []);
    setHistory(historyData);
  }, [date]);

  useEffect(() => {
    loadPolicy().catch((reason) =>
      setMessage({ type: "error", text: reason.message }),
    );
    requestJson("/api/manager/tables")
      .then((data) => setTables(Array.isArray(data) ? data : []))
      .catch(() => setTables([]));
  }, [loadPolicy]);

  useEffect(() => {
    loadDay().catch((reason) =>
      setMessage({ type: "error", text: reason.message }),
    );
    const poll = window.setInterval(() => loadDay().catch(() => {}), 30000);
    return () => window.clearInterval(poll);
  }, [loadDay]);

  const bookableTables = useMemo(
    () =>
      tables.filter(
        (table) => !["inactive", "maintenance"].includes(table.status),
      ),
    [tables],
  );

  async function act(key, request, success, { reloadPolicy = false } = {}) {
    setBusy(key);
    setMessage({ type: "", text: "" });
    try {
      await requestJson(request.path, request.options);
      setMessage({ type: "success", text: success });
      if (reloadPolicy) await loadPolicy();
      await loadDay();
    } catch (reason) {
      setMessage({
        type: "error",
        text: reason.message || "The change could not be saved.",
      });
    } finally {
      setBusy("");
    }
  }

  function field(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function removeEntry(entry) {
    const accepted = await confirmAction(
      `Remove ${entry.customer_name} (${entry.reference}) from the Table Queue?${entry.status === "OFFERED" ? " Their offered table will be released." : ""}`,
    );
    if (!accepted) return;
    act(
      `remove-${entry.id}`,
      managerRemoveRequest(entry.id, "Removed by the restaurant."),
      "Entry removed.",
    );
  }

  const priorityMode = policy?.queue_priority_mode === "PRIORITY";

  return (
    <ManagerLayout title="Seating & queue">
      <div className="manager-dashboard-content seating-admin">
        <div className="manager-heading">
          <div>
            <h2>Seating &amp; queue</h2>
            <p>
              Flexi Seating guarantees a seat while you keep the final table
              choice. The Table Queue offers released tables to waiting guests
              in order.
            </p>
          </div>
        </div>

        <Notice message={message.text} type={message.type || "error"} />

        <section
          className="seating-admin__panel"
          aria-labelledby="policy-title"
        >
          <h3 id="policy-title">Rules</h3>
          {!policy ? (
            <p>Loading rules…</p>
          ) : (
            <form
              className="seating-admin__form"
              onSubmit={(event) => {
                event.preventDefault();
                act(
                  "policy",
                  policyUpdateRequest(form),
                  "Seating rules saved.",
                  {
                    reloadPolicy: true,
                  },
                );
              }}
            >
              <fieldset>
                <legend>Flexi Seating</legend>
                <label className="seating-admin__switch">
                  <input
                    type="checkbox"
                    checked={Boolean(form.flexi_enabled)}
                    onChange={(event) =>
                      field("flexi_enabled", event.target.checked)
                    }
                  />
                  Offer Flexi Seating
                </label>
                <label>
                  Most Flexi Seating guests at one time
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={form.flexi_max_guests ?? 0}
                    onChange={(event) =>
                      field("flexi_max_guests", event.target.value)
                    }
                  />
                </label>
                <p className="seating-admin__hint">
                  Tables held for Flexi Seating:{" "}
                  {policy.flexi_held_tables.length
                    ? policy.flexi_held_tables
                        .map(
                          (table) =>
                            `${table.table_number} (${table.capacity})`,
                        )
                        .join(", ")
                    : "none yet"}
                  . Customers cannot pick these tables while Flexi Seating is
                  on. <Link to="/manager/tables">Manage tables</Link>
                </p>
              </fieldset>
              <fieldset>
                <legend>Table Queue</legend>
                <label className="seating-admin__switch">
                  <input
                    type="checkbox"
                    checked={Boolean(form.queue_enabled)}
                    onChange={(event) =>
                      field("queue_enabled", event.target.checked)
                    }
                  />
                  Accept new queue entries
                </label>
                <label>
                  Most waiting parties per day
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={form.queue_max_entries ?? 20}
                    onChange={(event) =>
                      field("queue_max_entries", event.target.value)
                    }
                  />
                </label>
                <label>
                  Minutes a guest has to accept an offer
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    value={form.promotion_window_minutes ?? 30}
                    onChange={(event) =>
                      field("promotion_window_minutes", event.target.value)
                    }
                  />
                </label>
                <label>
                  Close the queue this many minutes before the visit
                  <input
                    type="number"
                    min="0"
                    max="1440"
                    value={form.queue_cutoff_minutes ?? 60}
                    onChange={(event) =>
                      field("queue_cutoff_minutes", event.target.value)
                    }
                  />
                </label>
                <label>
                  Order
                  <select
                    value={form.queue_priority_mode || "FIFO"}
                    onChange={(event) =>
                      field("queue_priority_mode", event.target.value)
                    }
                  >
                    <option value="FIFO">First come, first served</option>
                    <option value="PRIORITY">Priority, then arrival</option>
                  </select>
                </label>
                <label>
                  When the next party does not fit
                  <select
                    value={form.queue_skip_policy || "SKIP_UNFIT"}
                    onChange={(event) =>
                      field("queue_skip_policy", event.target.value)
                    }
                  >
                    <option value="SKIP_UNFIT">
                      Offer the table to the next party that fits (reason is
                      recorded)
                    </option>
                    <option value="STRICT">
                      Keep strict order for overlapping times
                    </option>
                  </select>
                </label>
                <p className="seating-admin__hint">
                  Turning the queue off stops new entries. Guests already
                  waiting keep their place.
                </p>
              </fieldset>
              <button
                type="submit"
                className="table-queue__primary"
                disabled={busy === "policy"}
              >
                {busy === "policy" ? "Saving…" : "Save rules"}
              </button>
            </form>
          )}
        </section>

        <section className="seating-admin__panel" aria-labelledby="day-title">
          <div className="seating-admin__toolbar">
            <h3 id="day-title">Service day</h3>
            <label>
              Date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
          </div>

          <h4>Seat inventory (90-minute visits)</h4>
          <div className="seating-admin__table-wrap">
            <table className="seating-admin__table">
              <thead>
                <tr>
                  <th scope="col">Start</th>
                  <th scope="col">Booked seats</th>
                  <th scope="col">Free seats</th>
                  <th scope="col">Flexi held free</th>
                  <th scope="col">Flexi committed</th>
                  <th scope="col">Queue demand</th>
                </tr>
              </thead>
              <tbody>
                {(capacity?.slots || []).map((slot) => (
                  <tr key={slot.start_time}>
                    <th scope="row">{slot.start_time}</th>
                    <td>
                      {slot.booked_seats} / {slot.total_seats}
                    </td>
                    <td>{slot.free_public_seats}</td>
                    <td>{slot.free_flexi_held_seats}</td>
                    <td>
                      {slot.flexi_limit
                        ? `${slot.flexi_committed_guests} / ${slot.flexi_limit}`
                        : "—"}
                    </td>
                    <td>
                      {slot.queue_waiting_parties
                        ? `${slot.queue_waiting_parties} parties · ${slot.queue_waiting_guests} guests`
                        : "—"}
                    </td>
                  </tr>
                ))}
                {capacity && !capacity.slots.length && (
                  <tr>
                    <td colSpan={6}>The restaurant is closed on this date.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <h4>Flexi Seating bookings</h4>
          {!capacity?.flexi_reservations?.length ? (
            <p className="seating-admin__hint">
              No Flexi Seating bookings on this date.
            </p>
          ) : (
            <ul className="seating-admin__list">
              {capacity.flexi_reservations.map((reservation) => {
                const chosen = assigning[reservation.id] || [];
                return (
                  <li key={reservation.id}>
                    <div>
                      <strong>
                        {reservation.start_time}–{reservation.end_time} ·{" "}
                        {reservation.customer_name} ·{" "}
                        {reservation.number_of_guests} guests
                      </strong>
                      <span
                        className={`seating-badge seating-badge--${reservation.seating_status === "ASSIGNED" ? "success" : "info"}`}
                      >
                        {reservation.seating_status === "ASSIGNED"
                          ? "Table assigned"
                          : "Provisional"}
                        :{" "}
                        {reservation.tables
                          .map((table) => table.table_number)
                          .join(" + ")}
                      </span>
                    </div>
                    <fieldset className="seating-admin__assign">
                      <legend>Assign tables</legend>
                      {bookableTables.map((table) => (
                        <label key={table.id}>
                          <input
                            type="checkbox"
                            checked={chosen.includes(table.id)}
                            onChange={(event) =>
                              setAssigning((current) => ({
                                ...current,
                                [reservation.id]: event.target.checked
                                  ? [...chosen, table.id]
                                  : chosen.filter((id) => id !== table.id),
                              }))
                            }
                          />
                          {table.table_number} ({table.capacity})
                        </label>
                      ))}
                      <button
                        type="button"
                        className="table-queue__secondary"
                        disabled={!chosen.length || busy === reservation.id}
                        onClick={() =>
                          act(
                            reservation.id,
                            assignSeatingRequest(reservation.id, chosen),
                            "Table assigned. The guest has been notified.",
                          )
                        }
                      >
                        Assign
                      </button>
                    </fieldset>
                  </li>
                );
              })}
            </ul>
          )}

          <h4>Table Queue</h4>
          {!queue.length ? (
            <p className="seating-admin__hint">
              Nobody is waiting for this date.
            </p>
          ) : (
            <div className="seating-admin__table-wrap">
              <table className="seating-admin__table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Reference</th>
                    <th scope="col">Guest</th>
                    <th scope="col">Time</th>
                    <th scope="col">Party</th>
                    <th scope="col">Status</th>
                    {priorityMode && <th scope="col">Priority</th>}
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((entry, index) => {
                    const status = queueStatus(entry);
                    return (
                      <tr key={entry.id} {...staggerProps(index)}>
                        <td>
                          <ChangeHighlight value={entry.position}>
                            {entry.position ?? "—"}
                          </ChangeHighlight>
                        </td>
                        <td>{entry.reference}</td>
                        <td>{entry.customer_name}</td>
                        <td>
                          {entry.start_time}–{entry.end_time}
                        </td>
                        <td>{entry.party_size}</td>
                        <td>
                          <AnimatedStatusBadge
                            status={entry.status}
                            className={`seating-badge seating-badge--${status.tone}`}
                          >
                            {status.label}
                          </AnimatedStatusBadge>
                          {entry.status === "OFFERED" && (
                            <small> until {when(entry.offer_expires_at)}</small>
                          )}
                        </td>
                        {priorityMode && (
                          <td>
                            <input
                              type="number"
                              min="-100"
                              max="100"
                              defaultValue={entry.priority}
                              aria-label={`Priority for ${entry.reference}`}
                              disabled={entry.status !== "WAITING"}
                              onBlur={(event) => {
                                if (
                                  Number(event.target.value) === entry.priority
                                )
                                  return;
                                act(
                                  `priority-${entry.id}`,
                                  managerPriorityRequest(
                                    entry.id,
                                    event.target.value,
                                  ),
                                  "Priority updated.",
                                );
                              }}
                            />
                          </td>
                        )}
                        <td className="seating-admin__row-actions">
                          {entry.status === "WAITING" && (
                            <button
                              type="button"
                              className="table-queue__secondary"
                              disabled={busy === `promote-${entry.id}`}
                              onClick={() =>
                                act(
                                  `promote-${entry.id}`,
                                  managerPromoteRequest(entry.id),
                                  "A table was offered to the guest.",
                                )
                              }
                            >
                              Offer a table
                            </button>
                          )}
                          <button
                            type="button"
                            className="table-queue__secondary"
                            disabled={busy === `remove-${entry.id}`}
                            onClick={() => removeEntry(entry)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section
          className="seating-admin__panel"
          aria-labelledby="history-title"
        >
          <h3 id="history-title">Promotion history</h3>
          {!history.length ? (
            <p className="seating-admin__hint">No offers made yet.</p>
          ) : (
            <ul className="seating-admin__history">
              {history.map((row) => (
                <li key={row.id}>
                  <span className="seating-badge seating-badge--neutral">
                    {PROMOTION_LABELS[row.outcome] || row.outcome}
                  </span>{" "}
                  <strong>{row.queue_reference}</strong> · party of{" "}
                  {row.party_size} · {when(row.created_at)}
                  {row.allocation_type === "FLEXI" && " · Flexi Seating"}
                  {row.reason && <p>{row.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ManagerLayout>
  );
}
