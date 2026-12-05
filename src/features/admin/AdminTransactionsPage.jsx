/** Admin page listing transactions across all restaurants. */

import AdminLayout from "../../components/admin/AdminLayout.jsx";
import AdminRestaurantPaymentsPanel from "./AdminRestaurantPaymentsPanel.jsx";

/** Admin transactions page. */
export default function AdminTransactionsPage() {
  return (
    <AdminLayout title="Transactions">
      <AdminRestaurantPaymentsPanel />
    </AdminLayout>
  );
}
