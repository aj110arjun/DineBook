/** Lookup form that finds a booking by its reference for managers, chefs and admins. */

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import "../../assets/css/BookingReference.css";
import { requestJson } from "../../lib/authApi.js";
import {
  bookingPath,
  normalizeReference,
  REFERENCE_EXAMPLE,
} from "../../lib/bookingReference.js";
import BookingDetailView from "./BookingDetailView.jsx";

/**
 * Look up a booking by its DineBook Booking Reference. The server scopes the
 * lookup to the caller (own bookings, own restaurant, or read-only admin), so
 * an unknown reference and someone else's reference look the same: not found.
 */
export default function BookingLookupPanel({
  role,
  staff = false,
  renderActions,
}) {
  const [params, setParams] = useSearchParams();
  const initial = params.get("ref") || "";
  const [input, setInput] = useState(initial);
  const [state, setState] = useState({
    loading: false,
    detail: null,
    error: "",
  });

  const load = useCallback(
    async (reference) => {
      setState({ loading: true, detail: null, error: "" });
      try {
        const detail = await requestJson(bookingPath(reference, role));
        setState({ loading: false, detail, error: "" });
      } catch (reason) {
        setState({
          loading: false,
          detail: null,
          error:
            reason?.status === 404
              ? "No booking with this reference was found."
              : reason?.message || "The booking could not be loaded.",
        });
      }
    },
    [role],
  );

  useEffect(() => {
    const reference = normalizeReference(initial);
    if (reference) load(reference);
  }, [initial, load]);

  function submit(event) {
    event.preventDefault();
    const reference = normalizeReference(input);
    if (!reference) {
      setState({
        loading: false,
        detail: null,
        error: `Enter your 12-character booking reference, like ${REFERENCE_EXAMPLE}.`,
      });
      return;
    }
    setInput(reference);
    setParams({ ref: reference });
    if (reference === initial) load(reference);
  }

  return (
    <div className="dbr-page">
      <form className="dbr-lookup" onSubmit={submit} role="search">
        <label>
          Booking reference
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={REFERENCE_EXAMPLE}
            maxLength={20}
            autoComplete="off"
            spellCheck="false"
            aria-describedby="dbr-lookup-error"
          />
        </label>
        <button
          type="submit"
          className="table-queue__primary"
          disabled={state.loading}
        >
          {state.loading ? "Looking up…" : "Find booking"}
        </button>
      </form>
      {state.error && (
        <p
          id="dbr-lookup-error"
          className="reservation-outcome__error"
          role="alert"
        >
          {state.error}
        </p>
      )}
      {state.detail && (
        <BookingDetailView
          detail={state.detail}
          staff={staff}
          actions={renderActions?.(state.detail, (detail) =>
            setState({ loading: false, detail, error: "" }),
          )}
        />
      )}
    </div>
  );
}
