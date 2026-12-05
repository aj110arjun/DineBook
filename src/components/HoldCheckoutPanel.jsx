/** Checkout panel shown while a table hold is active, with the remaining time. */

import HoldCountdown from "./HoldCountdown.jsx";
import useServerNow from "../hooks/useServerNow.js";
import { canStartCheckout, holdRemainingMs } from "../lib/reservationHold.js";

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(Number(amount) || 0);

/**
 * Checkout box for a held, unpaid online booking: live countdown plus "Pay
 * now" (reopens Razorpay on the same order) and "Release tables". Kept apart
 * from the booking page so only this box re-renders every second.
 */
export default function HoldCheckoutPanel({
  reservation,
  clockOffsetMs = 0,
  amountDue,
  busy = false,
  notice = "",
  onPay,
  onRelease,
  onExpire,
}) {
  const serverNow = useServerNow(clockOffsetMs);
  if (!reservation?.hold_expires_at) return null;
  const payable = canStartCheckout(reservation, serverNow);
  const remaining = holdRemainingMs(reservation.hold_expires_at, serverNow);
  const tables =
    reservation.tables?.map((table) => table.table_number).join(", ") || "";

  return (
    <section className="hold-checkout" aria-labelledby="hold-checkout-title">
      <HoldCountdown
        holdExpiresAt={reservation.hold_expires_at}
        clockOffsetMs={clockOffsetMs}
        onExpire={onExpire}
      />
      <h3 id="hold-checkout-title">
        {remaining > 0
          ? "Complete payment to confirm your booking"
          : "Your table hold has ended"}
      </h3>
      <p>
        {remaining > 0
          ? `${tables ? `Table${reservation.tables.length === 1 ? "" : "s"} ${tables} ${reservation.tables.length === 1 ? "is" : "are"}` : "Your tables are"} held for you until the timer ends. Nobody else can book ${reservation.tables?.length === 1 ? "it" : "them"} meanwhile.`
          : "The tables were released so other guests can book them. Choose your tables again to continue."}
      </p>
      {notice && <p role="status">{notice}</p>}
      <div className="hold-checkout__actions">
        <button
          type="button"
          className="booking-primary-action"
          disabled={busy || !payable}
          onClick={onPay}
        >
          {payable
            ? `Pay ${money(amountDue)} now`
            : remaining > 0
              ? "Too little time left to pay"
              : "Hold expired"}
        </button>
        {remaining > 0 && (
          <button
            type="button"
            className="booking-back-button"
            disabled={busy}
            onClick={onRelease}
          >
            Release tables
          </button>
        )}
      </div>
    </section>
  );
}
