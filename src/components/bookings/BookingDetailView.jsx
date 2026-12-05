/** Booking reference chip and the booking details view shared by customers and staff. */

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import "../../assets/css/BookingReference.css";
import "../../assets/css/ReservationOutcome.css";
import AnimatedStatusBadge from "../motion/AnimatedStatusBadge.jsx";
import { staggerProps } from "../motion/stagger.js";
import {
  STORY_COPY,
  bookingStatus,
  bookingStory,
  orderTitle,
} from "../../lib/bookingReference.js";

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const when = (value) => {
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
};

const visitDate = (value) => {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
};

const words = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^./, (first) => first.toUpperCase());

function itemLine(item) {
  const name = [item.food_name || item.name, item.variant_name]
    .filter(Boolean)
    .join(" · ");
  return `${item.quantity || 1} × ${name || "Item"}`;
}

/** Copyable booking reference chip. */
export function BookingReferenceChip({ reference }) {
  const [copied, setCopied] = useState(false);
  if (!reference) return null;
  return (
    <span className="dbr-chip">
      <span className="dbr-chip__label">Booking reference</span>
      <strong>{reference}</strong>
      <button
        type="button"
        aria-label={
          copied ? "Booking reference copied" : "Copy booking reference"
        }
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(reference);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </span>
  );
}

/**
 * One booking journey: reservation, pre-order, orders during the visit,
 * payments and the combined timeline. Used by the customer, manager and admin
 * portals; staff see the guest's contact details, customers see the story copy.
 */
export default function BookingDetailView({
  detail,
  staff = false,
  actions = null,
}) {
  if (!detail) return null;
  const status = bookingStatus(detail.status);
  const reservation = detail.reservation || {};
  const payments = detail.payments || {};
  const tables = (reservation.tables || []).map((table) => table.table_number);
  const story = bookingStory(detail);

  return (
    <article className="dbr-detail" aria-labelledby="dbr-title">
      <header className="dbr-detail__header">
        <div>
          <BookingReferenceChip reference={detail.booking_reference} />
          <h2 id="dbr-title">{detail.restaurant?.name}</h2>
          <p>
            {visitDate(reservation.reservation_date)} · {reservation.start_time}
            –{reservation.end_time} · {reservation.number_of_guests} guest
            {reservation.number_of_guests === 1 ? "" : "s"}
          </p>
        </div>
        <div className="dbr-detail__status">
          <AnimatedStatusBadge
            status={detail.status}
            className={`seating-badge seating-badge--${status.tone}`}
          >
            {status.label}
          </AnimatedStatusBadge>
          {actions}
        </div>
      </header>

      {!staff && <p className="dbr-detail__story">{STORY_COPY[story]}</p>}

      <div className="dbr-detail__grid">
        <section aria-labelledby="dbr-reservation">
          <h3 id="dbr-reservation">Reservation</h3>
          <dl className="dbr-facts">
            <div>
              <dt>Status</dt>
              <dd>{words(reservation.status)}</dd>
            </div>
            <div>
              <dt>Seating</dt>
              <dd>
                {tables.length
                  ? `Table ${tables.join(" + ")}`
                  : reservation.allocation_type === "FLEXI"
                    ? "Flexi Seating · assigned by the restaurant"
                    : "—"}
              </dd>
            </div>
            <div>
              <dt>Check-in</dt>
              <dd>
                {detail.visit?.checked_in_at
                  ? when(detail.visit.checked_in_at)
                  : "Not checked in yet"}
              </dd>
            </div>
            {staff && detail.customer && (
              <div>
                <dt>Guest</dt>
                <dd>
                  {detail.customer.name}
                  {detail.customer.email ? ` · ${detail.customer.email}` : ""}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section aria-labelledby="dbr-payments">
          <h3 id="dbr-payments">Payments</h3>
          <dl className="dbr-facts">
            <div>
              <dt>Reservation fee</dt>
              <dd>
                {money(payments.reservation_fee?.amount)} ·{" "}
                {words(payments.reservation_fee?.status)}
              </dd>
            </div>
            {payments.preorder && (
              <div>
                <dt>Pre-order</dt>
                <dd>
                  {money(payments.preorder.amount)} ·{" "}
                  {words(payments.preorder.status)}
                </dd>
              </div>
            )}
            <div>
              <dt>Orders during visit</dt>
              <dd>
                {payments.orders?.count
                  ? `${money(payments.orders.total)} · ${money(payments.orders.outstanding)} to pay`
                  : "None"}
              </dd>
            </div>
            {payments.refunded_total > 0 && (
              <div>
                <dt>Refunded</dt>
                <dd>
                  {money(payments.refunded_total)} to your DineBook wallet
                </dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      {reservation.preorder_items?.length > 0 && (
        <section aria-labelledby="dbr-preorder">
          <h3 id="dbr-preorder">Pre-order</h3>
          <ul className="dbr-items">
            {reservation.preorder_items.map((item, index) => (
              <li key={`${item.variant_id || index}`}>{itemLine(item)}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="dbr-orders">
        <h3 id="dbr-orders">Orders</h3>
        {!detail.orders?.length ? (
          <p className="dbr-empty">
            {detail.status === "CANCELLED"
              ? "No orders were placed for this booking."
              : "No orders yet."}
          </p>
        ) : (
          <ul className="dbr-orders">
            {detail.orders.map((order, index) => (
              <li key={order.id} {...staggerProps(index, "dbr-order")}>
                <div className="dbr-order__head">
                  {/* No per-order code: the booking reference above identifies every order. */}
                  <strong>{orderTitle(order)}</strong>
                  <span className="seating-badge seating-badge--neutral">
                    {order.source === "PREORDER"
                      ? "Ordered before arrival"
                      : order.source_label}
                  </span>
                  <span>{words(order.status)}</span>
                </div>
                <ul className="dbr-items">
                  {(order.items || []).map((item, itemIndex) => (
                    <li key={itemIndex}>{itemLine(item)}</li>
                  ))}
                </ul>
                <p className="dbr-order__foot">
                  {money(order.total)} · {words(order.payment_status)} ·{" "}
                  {when(order.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="dbr-timeline">
        <h3 id="dbr-timeline">Activity</h3>
        <ol className="reservation-timeline">
          {(detail.timeline || []).map((event, index) => (
            <li
              key={`${event.at}-${index}`}
              {...staggerProps(
                index,
                `reservation-timeline__item reservation-timeline__item--${
                  ["CANCELLED", "REJECTED", "NO_SHOW"].includes(event.status)
                    ? "danger"
                    : ["CONFIRMED", "SEATED", "COMPLETED", "READY"].includes(
                          event.status,
                        )
                      ? "success"
                      : "info"
                }`,
              )}
            >
              <span className="reservation-timeline__dot" aria-hidden="true" />
              <div>
                <strong>{event.label}</strong>
                <time dateTime={event.at || undefined}>{when(event.at)}</time>
                {event.reason && <p>{event.reason}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
