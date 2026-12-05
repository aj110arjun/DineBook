/** Customer list of all bookings. */

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarCheck } from "lucide-react";
import "../../assets/css/BookingReference.css";
import "../../assets/css/ReservationOutcome.css";
import { requestJson } from "../../lib/authApi.js";
import {
  bookingRoute,
  bookingStatus,
  myBookingsPath,
  normalizeReference,
  REFERENCE_EXAMPLE,
} from "../../lib/bookingReference.js";
import { staggerProps } from "../../components/motion/stagger.js";

const PAGE_SIZE = 10;

/** Customer "My Bookings & Visits": every reservation journey with its DBR. */
export default function CustomerBookingsPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lookup, setLookup] = useState("");
  const [lookupError, setLookupError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    requestJson(myBookingsPath(page, PAGE_SIZE), { signal: controller.signal })
      .then((result) => {
        setData(result);
        setError("");
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(reason?.message || "Your bookings could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page]);

  const pages = Math.max(1, Math.ceil((data.total || 0) / PAGE_SIZE));

  return (
    <main className="dbr-page">
      <header>
        <h1>My Bookings &amp; Visits</h1>
        <p>
          Each reservation has one booking reference (DBR) that ties together
          your table, pre-order, orders during the visit and payments. Walk-in
          orders are listed under Orders instead.
        </p>
      </header>

      <form
        className="dbr-lookup"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const reference = normalizeReference(lookup);
          if (!reference) {
            setLookupError(
              `Enter your 12-character booking reference, like ${REFERENCE_EXAMPLE}.`,
            );
            return;
          }
          navigate(bookingRoute(reference));
        }}
      >
        <label>
          Track a booking
          <input
            value={lookup}
            onChange={(event) => {
              setLookup(event.target.value);
              setLookupError("");
            }}
            placeholder={REFERENCE_EXAMPLE}
            maxLength={20}
            autoComplete="off"
            spellCheck="false"
          />
        </label>
        <button type="submit" className="table-queue__primary">
          Track
        </button>
      </form>
      {lookupError && (
        <p className="reservation-outcome__error" role="alert">
          {lookupError}
        </p>
      )}
      {error && (
        <p className="reservation-outcome__error" role="alert">
          {error}
        </p>
      )}

      {loading && !data.items.length && <p>Loading your bookings…</p>}
      {!loading && !error && !data.items.length && (
        <div className="table-queue__empty">
          <CalendarCheck aria-hidden="true" />
          <p>
            No bookings yet. Reserve a table and your booking reference will
            appear here.
          </p>
          <Link to="/customer/restaurants">Find a restaurant</Link>
        </div>
      )}

      <ul className="dbr-list">
        {data.items.map((item, index) => {
          const status = bookingStatus(item.status);
          return (
            <li key={item.booking_reference} {...staggerProps(index)}>
              <Link
                className="dbr-card"
                to={bookingRoute(item.booking_reference)}
              >
                <div className="dbr-card__top">
                  <span className="dbr-card__ref">
                    {item.booking_reference}
                  </span>
                  <span
                    className={`seating-badge seating-badge--${status.tone}`}
                  >
                    {status.label}
                  </span>
                </div>
                <strong>{item.restaurant?.name}</strong>
                <p>
                  {item.reservation_date} · {item.start_time}–{item.end_time} ·{" "}
                  {item.number_of_guests} guests
                </p>
                <p>
                  {item.has_preorder ? "Pre-order included · " : ""}
                  {item.order_count
                    ? `${item.order_count} order${item.order_count === 1 ? "" : "s"}`
                    : "No orders yet"}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>

      {pages > 1 && (
        <nav className="dbr-pager" aria-label="Booking pages">
          <button
            type="button"
            className="table-queue__secondary"
            disabled={page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous
          </button>
          <span>
            Page {page} of {pages}
          </span>
          <button
            type="button"
            className="table-queue__secondary"
            disabled={page >= pages}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </main>
  );
}
