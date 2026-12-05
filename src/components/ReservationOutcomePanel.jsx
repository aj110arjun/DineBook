/**
 * Explains the seating outcome of a reservation request (table, flexi seating, queue or fully
 * booked).
 */

import {
  CalendarClock,
  CheckCircle2,
  ListOrdered,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import "../assets/css/ReservationOutcome.css";
import { allocationOutcome } from "../lib/seatingAllocation.js";

const ICONS = {
  TABLE_CONFIRMED: CheckCircle2,
  FLEXI_SEATING: ShieldCheck,
  TABLE_QUEUE: ListOrdered,
  FULLY_BOOKED: XCircle,
};

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

/**
 * The allocation engine's answer for the selected visit (Flexi Seating, Table
 * Queue or Fully Booked). The backend decides; this only presents the outcome
 * and offers the matching next step. Nothing is booked or charged until the
 * customer confirms in checkout (Flexi Seating) or accepts a queue offer.
 */
export default function ReservationOutcomePanel({
  availability,
  guests,
  busy = false,
  joinedEntry = null,
  error = "",
  onChooseFlexi,
  onJoinQueue,
  onPickTime,
}) {
  const outcome = allocationOutcome(availability);
  if (!outcome) return null;
  const Icon = ICONS[outcome.outcome] || CalendarClock;

  return (
    <section
      className={`reservation-outcome reservation-outcome--${outcome.tone}`}
      aria-live="polite"
      aria-labelledby="reservation-outcome-title"
    >
      <header className="reservation-outcome__header">
        <span className="reservation-outcome__icon" aria-hidden="true">
          <Icon size={20} />
        </span>
        <div>
          <span className="reservation-outcome__badge">{outcome.label}</span>
          <h3 id="reservation-outcome-title">{outcome.title}</h3>
        </div>
      </header>
      <p className="reservation-outcome__body">{outcome.body}</p>

      {outcome.outcome === "FLEXI_SEATING" && outcome.flexi && (
        <dl className="reservation-outcome__facts">
          <div>
            <dt>Guaranteed seats</dt>
            <dd>{guests}</dd>
          </div>
          <div>
            <dt>Reservation fee</dt>
            <dd>{money(outcome.flexi.fee_amount)}</dd>
          </div>
          <div>
            <dt>Your table</dt>
            <dd>Assigned by the restaurant</dd>
          </div>
        </dl>
      )}
      {outcome.outcome === "FLEXI_SEATING" && outcome.flexi?.policy && (
        <p className="reservation-outcome__note">{outcome.flexi.policy}</p>
      )}

      {outcome.outcome === "TABLE_QUEUE" && outcome.queue && (
        <dl className="reservation-outcome__facts">
          <div>
            <dt>Parties waiting</dt>
            <dd>{outcome.queue.waiting}</dd>
          </div>
          <div>
            <dt>Time to accept an offer</dt>
            <dd>{outcome.queue.promotion_window_minutes} min</dd>
          </div>
          <div>
            <dt>Waiting time</dt>
            <dd>Not estimated</dd>
          </div>
        </dl>
      )}

      {error && (
        <p className="reservation-outcome__error" role="alert">
          {error}
        </p>
      )}

      <div className="reservation-outcome__actions">
        {outcome.outcome === "FLEXI_SEATING" && (
          <button
            type="button"
            className="reservation-outcome__primary"
            disabled={busy}
            onClick={onChooseFlexi}
          >
            Continue with Flexi Seating
          </button>
        )}
        {outcome.outcome === "TABLE_QUEUE" && !joinedEntry && (
          <button
            type="button"
            className="reservation-outcome__primary"
            disabled={busy}
            onClick={onJoinQueue}
          >
            {busy ? "Joining…" : "Join the Table Queue"}
          </button>
        )}
        {joinedEntry && (
          <p className="reservation-outcome__joined" role="status">
            You are in the Table Queue ({joinedEntry.reference}
            {joinedEntry.position ? `, position ${joinedEntry.position}` : ""}
            ). <Link to="/customer/profile/table-queue">Track your place</Link>
          </p>
        )}
      </div>

      {outcome.suggestions.length > 0 && (
        <div className="reservation-outcome__suggestions">
          <span>Other times with seats</span>
          <div role="group" aria-label="Suggested times">
            {outcome.suggestions.map((slot) => (
              <button
                key={slot.start_time}
                type="button"
                onClick={() => onPickTime?.(slot.start_time)}
              >
                {slot.start_time}
                <small>{slot.label}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
