/** Admin booking lookup by booking reference. */

import AdminLayout from "../../components/admin/AdminLayout.jsx";
import BookingLookupPanel from "../../components/bookings/BookingLookupPanel.jsx";

/** Read-only platform oversight of a booking by DBR. */
export default function AdminBookingLookupPage() {
  return (
    <AdminLayout title="Booking lookup">
      <p className="dbr-page" style={{ paddingBottom: 0 }}>
        Read-only view of a booking: reservation, orders, payments and history.
      </p>
      <BookingLookupPanel role="admin" staff />
    </AdminLayout>
  );
}
