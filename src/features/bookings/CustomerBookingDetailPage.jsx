/** Customer view of a single booking (order or reservation) by reference. */

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "../../assets/css/BookingReference.css";
import BookingDetailView from "../../components/bookings/BookingDetailView.jsx";
import { requestJson } from "../../lib/authApi.js";
import { bookingPath, normalizeReference } from "../../lib/bookingReference.js";

/** One of the customer's own bookings, tracked by DBR (server checks ownership). */
export default function CustomerBookingDetailPage() {
  const { reference: raw } = useParams();
  const reference = normalizeReference(raw);
  const [state, setState] = useState({
    loading: true,
    detail: null,
    error: "",
  });

  useEffect(() => {
    if (!reference) {
      setState({
        loading: false,
        detail: null,
        error: "This is not a valid booking reference.",
      });
      return undefined;
    }
    const controller = new AbortController();
    const load = () =>
      requestJson(bookingPath(reference), { signal: controller.signal })
        .then((detail) => setState({ loading: false, detail, error: "" }))
        .catch((reason) => {
          if (controller.signal.aborted) return;
          setState({
            loading: false,
            detail: null,
            error:
              reason?.status === 404
                ? "We couldn't find this booking in your account."
                : reason?.message || "The booking could not be loaded.",
          });
        });
    load();
    // Keep the visit current (check-in, orders, payments) while the page is open.
    const poll = window.setInterval(load, 30000);
    return () => {
      controller.abort();
      window.clearInterval(poll);
    };
  }, [reference]);

  return (
    <main className="dbr-page">
      <Link to="/customer/profile/bookings">← All bookings &amp; visits</Link>
      {state.loading && <p>Loading booking…</p>}
      {state.error && (
        <p className="reservation-outcome__error" role="alert">
          {state.error}
        </p>
      )}
      {state.detail && <BookingDetailView detail={state.detail} />}
      {state.detail?.reservation?.id && (
        <Link
          to={`/customer/profile/reservations/${state.detail.reservation.id}`}
        >
          Open reservation, pass and ordering
        </Link>
      )}
    </main>
  );
}
