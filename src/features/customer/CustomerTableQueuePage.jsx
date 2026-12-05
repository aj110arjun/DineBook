/** Customer table queue: join the queue, track position and pay the seating fee. */

import AnimatedStatusBadge from "../../components/motion/AnimatedStatusBadge.jsx";
import ChangeHighlight from "../../components/motion/ChangeHighlight.jsx";
import { staggerProps } from "../../components/motion/stagger.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BellRing, ListOrdered } from "lucide-react";
import "../../assets/css/ReservationOutcome.css";
import { requestJson } from "../../lib/authApi.js";
import { loadRazorpayCheckout } from "../../lib/razorpayCheckout.js";
import {
  acceptOfferRequest,
  declineOfferRequest,
  formatCountdown,
  isActiveQueueEntry,
  leaveQueueRequest,
  myQueuePath,
  offerSecondsLeft,
  queueNotificationsRequest,
  queuePositionText,
  queueStatus,
  serverClockOffset,
} from "../../lib/seatingAllocation.js";

function visitLabel(entry) {
  const date = new Date(`${entry.requested_date}T12:00:00`);
  const day = Number.isNaN(date.getTime())
    ? entry.requested_date
    : date.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
  return `${day} · ${entry.start_time}–${entry.end_time} · ${entry.party_size} guest${entry.party_size === 1 ? "" : "s"}`;
}

/**
 * Customer Table Queue: position, offers (with a server-timed deadline),
 * accept / decline, leave, and notification preferences. All state comes
 * from the backend; refreshing the page never changes an offer.
 */
export default function CustomerTableQueuePage() {
  const [scope, setScope] = useState("active");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [offsetMs, setOffsetMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const active = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await requestJson(myQueuePath(scope));
      if (!active.current) return;
      setEntries(data);
      if (data[0]?.server_now)
        setOffsetMs(serverClockOffset(data[0].server_now));
      setError("");
    } catch (reason) {
      if (active.current)
        setError(reason.message || "Your Table Queue could not be loaded.");
    } finally {
      if (active.current) setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    active.current = true;
    setLoading(true);
    load();
    const poll = window.setInterval(load, 20000);
    window.addEventListener("focus", load);
    return () => {
      active.current = false;
      window.clearInterval(poll);
      window.removeEventListener("focus", load);
    };
  }, [load]);

  const hasOffer = entries.some((entry) => entry.status === "OFFERED");
  useEffect(() => {
    if (!hasOffer) return undefined;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [hasOffer]);

  async function run(entryId, request, success) {
    setBusyId(entryId);
    setError("");
    setNotice("");
    try {
      const result = await requestJson(request.path, request.options);
      setNotice(success);
      await load();
      return result;
    } catch (reason) {
      setError(reason.message || "That did not work. Please try again.");
      await load();
      return null;
    } finally {
      setBusyId("");
    }
  }

  async function payOnline(entry) {
    setBusyId(entry.id);
    setError("");
    try {
      await loadRazorpayCheckout();
      const request = acceptOfferRequest(entry.id, "RAZORPAY");
      const result = await requestJson(request.path, request.options);
      const checkout = result.payment_checkout;
      if (!checkout) throw new Error("The payment could not be started.");
      const razorpay = new window.Razorpay({
        key: checkout.key_id,
        amount: checkout.amount,
        currency: checkout.currency,
        name: checkout.name,
        description: checkout.description,
        order_id: checkout.order_id,
        theme: { color: "#641d2c" },
        handler: async (payment) => {
          try {
            await requestJson(
              `/api/customer/reservations/${encodeURIComponent(result.reservation.id)}/payment/verify`,
              { method: "POST", body: payment },
            );
            setNotice("Payment received. Your table is confirmed.");
          } catch (reason) {
            setError(
              reason.message ||
                "Payment is still being confirmed. Refresh this page shortly.",
            );
          } finally {
            setBusyId("");
            load();
          }
        },
        modal: {
          ondismiss: () => {
            setBusyId("");
            setNotice(
              "Payment was not completed. The table stays offered to you until the timer ends.",
            );
          },
        },
      });
      razorpay.open();
    } catch (reason) {
      setBusyId("");
      setError(reason.message || "The payment could not be started.");
      load();
    }
  }

  return (
    <main className="table-queue">
      <header className="table-queue__heading">
        <h1>Table Queue</h1>
        <p>
          When a restaurant is fully booked you can wait for a table here. If
          one opens up we hold it for you and you choose whether to book it.
          Joining is free and does not guarantee a reservation.
        </p>
      </header>

      <div className="table-queue__tabs" role="group" aria-label="Show">
        {[
          ["active", "Current"],
          ["all", "History"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={scope === value}
            onClick={() => setScope(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <p className="reservation-outcome__joined" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="reservation-outcome__error" role="alert">
          {error}
        </p>
      )}

      {loading && !entries.length && <p>Loading your Table Queue…</p>}
      {!loading && !entries.length && (
        <div className="table-queue__empty">
          <ListOrdered aria-hidden="true" />
          <p>
            {scope === "active"
              ? "You are not waiting for a table anywhere."
              : "No Table Queue history yet."}
          </p>
          <Link to="/customer/restaurants">Find a restaurant</Link>
        </div>
      )}

      {entries.map((entry, index) => {
        const status = queueStatus(entry);
        const seconds = offerSecondsLeft(entry, now, offsetMs);
        const busy = busyId === entry.id;
        return (
          <article
            key={entry.id}
            {...staggerProps(
              index,
              `table-queue__card${entry.status === "OFFERED" ? " table-queue__card--offer" : ""}`,
            )}
            aria-labelledby={`queue-${entry.id}`}
          >
            <header>
              <div>
                <AnimatedStatusBadge
                  status={entry.status}
                  className={`seating-badge seating-badge--${status.tone}`}
                >
                  {status.label}
                </AnimatedStatusBadge>
                <h2 id={`queue-${entry.id}`}>{entry.restaurant_name}</h2>
                <p className="table-queue__meta">{visitLabel(entry)}</p>
                <p className="table-queue__meta">
                  Queue reference <strong>{entry.reference}</strong>
                </p>
              </div>
              {entry.status === "WAITING" && entry.position && (
                <div className="table-queue__position" aria-live="polite">
                  <small>Your place</small>
                  <ChangeHighlight as="strong" value={entry.position}>
                    {entry.position}
                  </ChangeHighlight>
                  <small>{queuePositionText(entry)}</small>
                </div>
              )}
            </header>

            {entry.status === "WAITING" && (
              <p className="table-queue__meta">
                Waiting time is not estimated. We will notify you as soon as a
                table can be offered.
              </p>
            )}

            {entry.status === "OFFERED" && entry.offer && (
              <div
                className="table-queue__offer"
                role="region"
                aria-label="Table offer"
              >
                <strong>
                  <BellRing size={16} aria-hidden="true" /> A table is held for
                  you · {entry.offer.allocation_label}
                </strong>
                <span>
                  Reservation fee ₹
                  {Number(entry.offer.fee_amount).toLocaleString("en-IN")}.
                  Accept before the timer ends or the table goes to the next
                  guest.
                </span>
                <span
                  className="table-queue__countdown"
                  aria-live="off"
                  aria-label={`${Math.ceil(seconds / 60)} minutes left`}
                >
                  {formatCountdown(seconds)}
                </span>
                <div className="table-queue__actions">
                  <button
                    type="button"
                    className="table-queue__primary"
                    disabled={busy || seconds <= 0}
                    onClick={() =>
                      run(
                        entry.id,
                        acceptOfferRequest(entry.id, "WALLET"),
                        "Your table is confirmed.",
                      )
                    }
                  >
                    Accept · pay with wallet
                  </button>
                  <button
                    type="button"
                    className="table-queue__secondary"
                    disabled={busy || seconds <= 15}
                    onClick={() => payOnline(entry)}
                  >
                    Accept · pay online
                  </button>
                  <button
                    type="button"
                    className="table-queue__secondary"
                    disabled={busy}
                    onClick={() =>
                      run(
                        entry.id,
                        declineOfferRequest(entry.id),
                        "You declined the offer. The table was released.",
                      )
                    }
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {entry.status === "ACCEPTED" && entry.reservation_id && (
              <Link
                to={`/customer/profile/reservations/${entry.reservation_id}`}
              >
                View your reservation
              </Link>
            )}
            {!isActiveQueueEntry(entry) && entry.status_reason && (
              <p className="table-queue__meta">{entry.status_reason}</p>
            )}

            {isActiveQueueEntry(entry) && (
              <footer className="table-queue__actions">
                <div className="table-queue__prefs">
                  <label>
                    <input
                      type="checkbox"
                      checked={entry.notify_in_app}
                      disabled={busy}
                      onChange={(event) =>
                        run(
                          entry.id,
                          queueNotificationsRequest(entry.id, {
                            notifyInApp: event.target.checked,
                          }),
                          "Notification preference saved.",
                        )
                      }
                    />
                    Position updates in the app
                  </label>
                </div>
                {entry.status === "WAITING" && (
                  <button
                    type="button"
                    className="table-queue__secondary"
                    disabled={busy}
                    onClick={() =>
                      run(
                        entry.id,
                        leaveQueueRequest(entry.id),
                        "You left the Table Queue.",
                      )
                    }
                  >
                    Leave queue
                  </button>
                )}
              </footer>
            )}
          </article>
        );
      })}
    </main>
  );
}
