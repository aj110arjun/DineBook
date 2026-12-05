/** Status history of a reservation, loaded from the API. */

import { staggerProps } from "./motion/stagger.js";
import { useEffect, useState } from "react";
import "../assets/css/ReservationOutcome.css";
import { requestJson } from "../lib/authApi.js";
import { reservationTimelinePath } from "../lib/seatingAllocation.js";

function when(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function toneFor(status) {
  if (["CONFIRMED", "COMPLETED", "SEATED"].includes(status)) return "success";
  if (["CANCELLED", "REJECTED", "NO_SHOW"].includes(status)) return "danger";
  if (status === "EXPIRED") return "neutral";
  return "info";
}

/** Server-recorded status history of a reservation (oldest first). */
export default function ReservationTimeline({
  reservationId,
  staff = false,
  refreshKey = "",
}) {
  const [state, setState] = useState({ loading: true, events: [], error: "" });

  useEffect(() => {
    if (!reservationId) return undefined;
    const controller = new AbortController();
    requestJson(reservationTimelinePath(reservationId, { staff }), {
      signal: controller.signal,
    })
      .then((data) =>
        setState({ loading: false, events: data.events || [], error: "" }),
      )
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          events: [],
          error:
            reason.message || "The reservation history could not be loaded.",
        });
      });
    return () => controller.abort();
  }, [reservationId, staff, refreshKey]);

  if (state.loading)
    return <p className="reservation-timeline__empty">Loading history…</p>;
  if (state.error)
    return (
      <p className="reservation-timeline__empty" role="alert">
        {state.error}
      </p>
    );
  if (!state.events.length) return null;

  return (
    <ol
      className="reservation-timeline"
      aria-label="Reservation status history"
    >
      {state.events.map((event, index) => (
        <li
          key={`${event.at}-${index}`}
          {...staggerProps(
            index,
            `reservation-timeline__item reservation-timeline__item--${toneFor(event.status)}`,
          )}
        >
          <span className="reservation-timeline__dot" aria-hidden="true" />
          <div>
            <strong>{event.label}</strong>
            <time dateTime={event.at || undefined}>{when(event.at)}</time>
            {event.reason && <p>{event.reason}</p>}
            {event.refund_amount && (
              <p>
                Refund of ₹{Number(event.refund_amount).toLocaleString("en-IN")}{" "}
                {event.refund_destination === "DINEBOOK_WALLET"
                  ? "credited to your DineBook wallet"
                  : "issued"}
                .
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
