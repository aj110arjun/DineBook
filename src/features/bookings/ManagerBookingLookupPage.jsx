/** Manager booking lookup by booking reference. */

import { useState } from "react";
import ManagerLayout from "../../components/manager/ManagerLayout.jsx";
import BookingLookupPanel from "../../components/bookings/BookingLookupPanel.jsx";
import { requestJson } from "../../lib/authApi.js";
import { checkInRequest } from "../../lib/bookingReference.js";

function CheckInButton({ detail, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (detail.status !== "BOOKED") return null;
  return (
    <>
      <button
        type="button"
        className="table-queue__primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const request = checkInRequest(detail.booking_reference);
            onDone(await requestJson(request.path, request.options));
          } catch (reason) {
            setError(reason?.message || "Check-in failed.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Checking in…" : "Check in guest"}
      </button>
      {error && (
        <span className="reservation-outcome__error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}

/** Manager booking lookup by DBR (own restaurant only), with check-in. */
export default function ManagerBookingLookupPage() {
  return (
    <ManagerLayout title="Booking lookup">
      <div className="manager-dashboard-content">
        <div className="manager-heading">
          <div>
            <h2>Booking lookup</h2>
            <p>
              Find a guest&apos;s whole booking — reservation, pre-order,
              orders, payments and history — by its booking reference.
            </p>
          </div>
        </div>
        <BookingLookupPanel
          role="manager"
          staff
          renderActions={(detail, update) => (
            <CheckInButton detail={detail} onDone={update} />
          )}
        />
      </div>
    </ManagerLayout>
  );
}
