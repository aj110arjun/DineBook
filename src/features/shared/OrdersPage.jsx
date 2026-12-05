/** Orders list shared by the customer, manager, chef and admin portals. */

import PageTransition from "../../components/ui/PageTransition.jsx";
import useLoadingPhase from "../../hooks/useLoadingPhase.js";
import LoadingState, {
  RefreshIndicator,
} from "../../components/ui/LoadingState.jsx";
import { usePageState } from "../../state/usePageState.js";
import {
  formatCalendarDate,
  formatLocalDate,
  formatLocalDateTime,
  formatLocalTime,
  shiftLocalMonth,
} from "../../lib/localDate.js";
import { useEffect, useMemo, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import AdminLayout from "../../components/admin/AdminLayout.jsx";
import ManagerLayout from "../../components/manager/ManagerLayout.jsx";
import ChefLayout from "../../components/chef/ChefLayout.jsx";
import { orderTitle } from "../../lib/bookingReference.js";
import ChefOrdersWorkspace, {
  CHEF_ORDER_ACTIONS,
} from "../../components/chef/ChefOrdersWorkspace.jsx";
import CustomerHeader from "../../components/landing/CustomerHeader.jsx";
import { requestJson } from "../../lib/authApi.js";
import { useRealtimeEvents } from "../../lib/useRealtimeEvents.js";
import Pagination from "../../components/Pagination.jsx";
import ConfirmActionDialog from "../../components/ConfirmActionDialog.jsx";
import "../../assets/css/ManagerOrdersPage.css";
import "../../assets/css/ChefOrdersPage.css";

const orderStatuses = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "SERVED",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
];
const managerOrderFilters = ["ALL", ...orderStatuses];

const transitions = {
  manager: {
    PLACED: ["ACCEPTED", "REJECTED"],
    READY: ["COMPLETED"],
    SERVED: ["COMPLETED"],
  },
  chef: CHEF_ORDER_ACTIONS,
};
const statusLabel = (status) =>
  status
    ?.replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
const dateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Orders page for the given portal `mode`, with filters and pagination. */
export default function OrdersPage({ mode = "customer" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const initialParams = new URLSearchParams(location.search);
  const [
    {
      orders,
      total,
      totalGuests,
      calendarOrderCounts,
      calendarStatuses,
      loading,
      error,
      busy,
      notice,
      pendingAction,
      actionReason,
      search,
      headerUser,
      managerStatusFilter,
      statusFilter,
      dateFrom,
      dateTo,
      sort,
      page,
      pageSize,
      selectedOrderDate,
      orderMonthTime,
    },
    {
      orders: setOrders,
      total: setTotal,
      totalGuests: setTotalGuests,
      calendarOrderCounts: setCalendarOrderCounts,
      calendarStatuses: setCalendarStatuses,
      loading: setLoading,
      error: setError,
      busy: setBusy,
      notice: setNotice,
      pendingAction: setPendingAction,
      actionReason: setActionReason,
      search: setSearch,
      headerUser: setHeaderUser,
      managerStatusFilter: setManagerStatusFilter,
      statusFilter: setStatusFilter,
      dateFrom: setDateFrom,
      dateTo: setDateTo,
      sort: setSort,
      page: setPage,
      selectedOrderDate: setSelectedOrderDate,
      orderMonthTime: setOrderMonthTime,
    },
  ] = usePageState("OrdersPage", () => ({
    orders: [],
    total: 0,
    totalGuests: 0,
    calendarOrderCounts: {},
    calendarStatuses: {},
    loading: true,
    error: "",
    busy: "",
    notice: "",
    pendingAction: null,
    actionReason: "",
    search: initialParams.get("search") || "",
    headerUser: null,
    managerStatusFilter: initialParams.get("status") || "ALL",
    statusFilter: "ALL",
    dateFrom: "",
    dateTo: "",
    sort: mode === "chef" ? "oldest" : "newest",
    page: Math.max(1, Number(initialParams.get("page") || 1)),
    pageSize: Math.max(1, Number(initialParams.get("pageSize") || 10)),
    selectedOrderDate: initialParams.get("date") || dateKey(new Date()),
    orderMonthTime: (() => {
      const value = initialParams.get("month");
      if (value && /^\d{4}-\d{2}$/.test(value)) {
        const [year, month] = value.split("-").map(Number);
        return new Date(year, month - 1, 1).getTime();
      }
      return shiftLocalMonth(Date.now());
    })(),
  }));
  const orderMonth = useMemo(() => new Date(orderMonthTime), [orderMonthTime]);
  const pageFilterKey = JSON.stringify([
    search,
    statusFilter,
    managerStatusFilter,
    selectedOrderDate,
    dateFrom,
    dateTo,
    sort,
    pageSize,
  ]);
  const previousPageFilterKey = useRef(pageFilterKey);
  const loadSequence = useRef(0);
  const currentChefLoad = useRef(null);
  const endpoint = {
    customer: "/api/customer/orders",
    manager: "/api/manager/orders",
    chef: "/api/chef/orders",
    admin: "/api/admin/orders",
  }[mode];
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const visibleOrders = orders;
  const { initialLoading, refreshing } = useLoadingPhase(
    loading,
    orders.length,
    error,
  );

  useEffect(() => {
    if (previousPageFilterKey.current !== pageFilterKey) {
      previousPageFilterKey.current = pageFilterKey;
      setPage(1);
    }
  }, [pageFilterKey]);
  useEffect(() => {
    if (!loading && page > pageCount) setPage(pageCount);
  }, [page, pageCount, loading]);
  useEffect(() => {
    if (mode !== "manager" || location.pathname !== "/manager/orders") return;
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (managerStatusFilter !== "ALL")
      params.set("status", managerStatusFilter);
    params.set("date", selectedOrderDate);
    params.set(
      "month",
      `${orderMonth.getFullYear()}-${String(orderMonth.getMonth() + 1).padStart(2, "0")}`,
    );
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    const nextSearch = params.toString();
    if (location.search !== `?${nextSearch}`)
      navigate(`${location.pathname}?${nextSearch}`, { replace: true });
  }, [
    mode,
    location.pathname,
    location.search,
    navigate,
    search,
    managerStatusFilter,
    selectedOrderDate,
    orderMonth,
    page,
    pageSize,
  ]);
  const calendarDays = useMemo(() => {
    const first = new Date(orderMonth.getFullYear(), orderMonth.getMonth(), 1);
    const start = new Date(
      first.getFullYear(),
      first.getMonth(),
      1 - first.getDay(),
    );
    return Array.from(
      { length: 42 },
      (_, index) =>
        new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate() + index,
        ),
    );
  }, [orderMonth]);

  async function load() {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page,
        page_size: pageSize,
        search,
        status: mode === "manager" ? managerStatusFilter : statusFilter,
        sort,
      });
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      if (mode === "manager" || mode === "chef")
        params.set("selected_date", selectedOrderDate);
      params.set("calendar_from", dateKey(calendarDays[0]));
      params.set("calendar_to", dateKey(calendarDays[calendarDays.length - 1]));
      const orderData = await requestJson(`${endpoint}?${params}`);
      if (sequence === loadSequence.current) {
        setOrders(orderData.items);
        setTotal(orderData.total);
        setTotalGuests(orderData.guests);
        setCalendarOrderCounts(orderData.calendar_counts);
        setCalendarStatuses(orderData.calendar_statuses);
      }
    } catch (reason) {
      if (sequence === loadSequence.current) setError(reason.message);
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }
  useEffect(() => {
    currentChefLoad.current = load;
  });
  const realtimeStatus = useRealtimeEvents({
    enabled: mode !== "admin",
    onEvent: load,
    onReconnect: load,
  });
  useEffect(() => {
    load();
    return () => {
      loadSequence.current += 1;
    };
  }, [endpoint, page, pageFilterKey, orderMonth]);
  useEffect(() => {
    if (mode === "customer")
      requestJson("/api/customer/me")
        .then(setHeaderUser)
        .catch(() => setHeaderUser(null));
  }, [mode]);

  async function updateOrder(
    orderId,
    status,
    reason = "",
    deskRefundConfirmed = false,
  ) {
    setBusy(orderId);
    setNotice("");
    try {
      await requestJson(`${endpoint}/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          reason: reason.trim() || null,
          desk_refund_confirmed: deskRefundConfirmed,
        }),
      });
      // The chef can move to another date while the update is in flight.
      await (mode === "chef" ? currentChefLoad.current() : load());
      if (status === "SERVED") setNotice("Order marked as served.");
      return true;
    } catch (reason) {
      setNotice(reason.message);
      return false;
    } finally {
      setBusy("");
    }
  }

  async function cancelOrder(orderId, reason) {
    setBusy(orderId);
    try {
      await requestJson(`${endpoint}/${orderId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await load();
      return true;
    } catch (reason) {
      setNotice(reason.message);
      return false;
    } finally {
      setBusy("");
    }
  }

  const deskRefundRequired =
    mode === "manager" &&
    pendingAction?.order.payment_method === "PAY_AT_DESK" &&
    pendingAction.order.payment_status === "PAID" &&
    !pendingAction.order.customer_id;

  async function confirmOrderAction(reason = "") {
    if (!pendingAction) return;
    const { order, status, kind } = pendingAction;
    const completed =
      kind === "cancel"
        ? await cancelOrder(order.id, reason)
        : await updateOrder(order.id, status, reason, deskRefundRequired);
    if (completed) setPendingAction(null);
  }

  function requestOrderUpdate(orderId, status) {
    if (["CANCELLED", "REJECTED"].includes(status)) {
      const order = orders.find((item) => item.id === orderId);
      if (order) {
        setActionReason("");
        setPendingAction({ kind: "status", order, status });
      }
      return;
    }
    updateOrder(orderId, status);
  }

  function openManagerOrder(order) {
    const returnTo = `${location.pathname}${location.search}`;
    const target = `/manager/orders/${encodeURIComponent(order.id)}?returnTo=${encodeURIComponent(returnTo)}`;
    navigate(target, { state: { returnTo } });
  }

  async function markPaid(orderId) {
    setBusy(orderId);
    try {
      await requestJson(`${endpoint}/${orderId}/mark-paid`, {
        method: "POST",
      });
      await load();
    } catch (reason) {
      setNotice(reason.message);
    } finally {
      setBusy("");
    }
  }

  if (mode === "chef") {
    function selectDate(date) {
      if (date === selectedOrderDate) return;
      setOrders([]);
      setTotal(0);
      setTotalGuests(0);
      setLoading(true);
      setSelectedOrderDate(date);
    }
    function moveMonth(direction) {
      const next = shiftLocalMonth(orderMonthTime, direction);
      setOrderMonthTime(next);
      selectDate(
        dateKey(
          next === shiftLocalMonth(Date.now()) ? new Date() : new Date(next),
        ),
      );
    }
    return (
      <ChefLayout title="Kitchen Orders">
        <ChefOrdersWorkspace
          orders={orders}
          total={total}
          calendarOrderCounts={calendarOrderCounts}
          month={orderMonth}
          selectedDate={selectedOrderDate}
          loading={loading}
          initialLoading={initialLoading}
          refreshing={refreshing}
          error={error}
          notice={notice}
          busy={busy}
          realtimeStatus={realtimeStatus}
          filters={{ search, status: statusFilter, sort }}
          pagination={{ page, pageSize, onPageChange: setPage }}
          onSearch={setSearch}
          onStatus={setStatusFilter}
          onSort={setSort}
          onResetFilters={() => {
            setSearch("");
            setStatusFilter("ALL");
            setSort("oldest");
          }}
          onSelectDate={selectDate}
          onMonthChange={moveMonth}
          onToday={() => {
            setOrderMonthTime(shiftLocalMonth(Date.now()));
            selectDate(dateKey(new Date()));
          }}
          onRefresh={load}
          onUpdate={(orderId, status) => {
            const order = orders.find((item) => item.id === orderId);
            if (order && CHEF_ORDER_ACTIONS[order.status]?.includes(status))
              updateOrder(orderId, status);
          }}
        />
      </ChefLayout>
    );
  }

  const ordersContent = (
    <>
      {(mode === "admin" || mode === "customer" || mode === "chef") && (
        <div className="orders-search">
          <label>
            {mode === "chef"
              ? "Search order ID, customer, or item"
              : "Search order ID, restaurant, customer, or item"}
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search orders"
            />
          </label>
          <label>
            Status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              {mode === "chef" && <option value="ACTIVE">Active orders</option>}
              <option value="ALL">All statuses</option>
              {(mode === "chef"
                ? orderStatuses
                : [...new Set(orders.map((order) => order.status))].sort()
              ).map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </select>
          </label>
          {mode !== "chef" && (
            <>
              <label>
                From
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                />
              </label>
              <label>
                To
                <input
                  type="date"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                />
              </label>
            </>
          )}
          <label>
            Sort
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              {mode !== "chef" && (
                <>
                  <option value="amount-low">Total: low to high</option>
                  <option value="amount-high">Total: high to low</option>
                </>
              )}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("ALL");
              setDateFrom("");
              setDateTo("");
              setSort(mode === "chef" ? "oldest" : "newest");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      {refreshing && <RefreshIndicator active />}
      {initialLoading ? (
        <LoadingState variant="list" label="Loading orders…" />
      ) : error ? (
        <p className="orders-error" role="alert">
          {error}
        </p>
      ) : visibleOrders.length === 0 ? (
        mode === "manager" || mode === "chef" ? (
          <div className="manager-orders-empty">
            <CalendarDays size={28} />
            <strong>
              {calendarOrderCounts[selectedOrderDate]
                ? "No orders match these filters"
                : "No orders on this date"}
            </strong>
            <span>
              {calendarOrderCounts[selectedOrderDate]
                ? "Try changing the status or search filters."
                : "Choose another date to review its orders."}
            </span>
          </div>
        ) : (
          <p className="orders-empty">
            {orders.length ? "No orders match your search." : "No orders yet."}
          </p>
        )
      ) : (
        <div
          className={`orders-list${mode === "manager" ? " manager-orders-list" : ""}`}
        >
          {visibleOrders.map((order) =>
            mode === "manager" ? (
              <ManagerOrderCard
                key={order.id}
                order={order}
                busy={busy === order.id}
                onMarkPaid={markPaid}
                onUpdate={requestOrderUpdate}
                onOpen={() => openManagerOrder(order)}
              />
            ) : (
              <article className="food-order-card" key={order.id}>
                <div className="food-order-top">
                  <div>
                    {order.booking_reference ? (
                      // A reservation journey's orders share its booking reference.
                      <span className="food-order-reference">
                        Booking reference{" "}
                        <b translate="no">{order.booking_reference}</b> ·{" "}
                        {orderTitle(order)}
                      </span>
                    ) : (
                      <span>#{order.id.slice(0, 8).toUpperCase()}</span>
                    )}
                    <h2>
                      {mode === "customer"
                        ? order.restaurant_name
                        : `Order from ${order.customer_name || "Guest"}`}
                    </h2>
                    <small>
                      {formatLocalDateTime(order.created_at, {
                        timeStyle: "medium",
                      })}
                    </small>
                  </div>
                  <strong
                    className={`food-order-status status-${order.status.toLowerCase()}`}
                  >
                    {statusLabel(order.status)}
                  </strong>
                </div>
                {mode === "chef" && (
                  <div className="chef-order-context">
                    <span>
                      <Clock3 size={15} />
                      {order.service_type === "TAKEAWAY"
                        ? "Takeaway order"
                        : order.reservation?.start_time
                          ? `For ${order.reservation.start_time}`
                          : "Walk-in order"}
                    </span>
                    <span>
                      <MapPin size={15} />
                      {order.service_type === "TAKEAWAY"
                        ? "Pack for collection"
                        : (order.tables || order.reservation?.tables || [])
                              .length
                          ? `Table ${(order.tables || order.reservation?.tables || []).map((table) => table.table_number).join(", ")}`
                          : "No table assigned"}
                    </span>
                  </div>
                )}
                {mode === "admin" && (
                  <p className="food-order-restaurant">
                    {order.restaurant_name} ·{" "}
                    {order.customer_email || order.customer_name}
                  </p>
                )}
                <ul className="food-order-items">
                  {order.items.map((item) => (
                    <li key={item.variant_id}>
                      {item.image_url && (
                        <img
                          className="order-food-thumb"
                          src={item.image_url}
                          alt=""
                          loading="lazy"
                        />
                      )}
                      <span>
                        {item.quantity} × {item.food_name} · {item.variant_name}
                        {item.description && <small>{item.description}</small>}
                      </span>
                      <strong>₹{item.line_total.toFixed(2)}</strong>
                    </li>
                  ))}
                </ul>
                {order.customer_note && (
                  <p className="food-order-note">
                    {mode === "chef"
                      ? "Customer preparation / allergy note:"
                      : "Note:"}{" "}
                    {order.customer_note}
                  </p>
                )}
                {mode === "chef" &&
                  order.reservation?.special_request &&
                  order.reservation.special_request.trim() !==
                    order.customer_note?.trim() && (
                    <p className="food-order-note">
                      Reservation request: {order.reservation.special_request}
                    </p>
                  )}
                {order.status_reason && (
                  <p className="food-order-note">
                    Status note: {order.status_reason}
                  </p>
                )}
                {mode !== "chef" && (
                  <div className="food-order-total">
                    <div>
                      <span>Subtotal</span>
                      <strong>₹{order.subtotal.toFixed(2)}</strong>
                    </div>
                    {order.discount_amount > 0 && (
                      <div>
                        <span>Offer {order.offer_code}</span>
                        <strong>−₹{order.discount_amount.toFixed(2)}</strong>
                      </div>
                    )}
                    <div>
                      <span>Total</span>
                      <strong>₹{order.total.toFixed(2)}</strong>
                    </div>
                    <div>
                      <span>Payment</span>
                      <strong>
                        {order.payment_method === "WALLET"
                          ? order.payment_status
                          : "Pay at restaurant"}
                      </strong>
                    </div>
                  </div>
                )}
                {mode === "customer" &&
                  (order.can_customer_cancel ?? order.status === "PLACED") && (
                    <button
                      className="food-order-cancel"
                      type="button"
                      disabled={busy === order.id}
                      onClick={() => {
                        setActionReason("");
                        setPendingAction({ kind: "cancel", order });
                      }}
                    >
                      Cancel order
                    </button>
                  )}
                {(mode === "manager" || mode === "chef") && (
                  <div className="food-order-actions">
                    {(transitions[mode][order.status] || []).map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={busy === order.id}
                        onClick={() =>
                          status === "REJECTED"
                            ? setPendingAction({
                                kind: "status",
                                order,
                                status,
                              })
                            : updateOrder(order.id, status)
                        }
                      >
                        {busy === order.id
                          ? "Updating…"
                          : mode === "chef" && status === "PREPARING"
                            ? "Start preparing"
                            : mode === "chef" && status === "READY"
                              ? "Mark ready"
                              : status === "SERVED"
                                ? "Mark as served"
                                : statusLabel(status)}
                      </button>
                    ))}
                    {mode === "chef" && order.status === "PLACED" && (
                      <span className="orders-empty">
                        Awaiting manager acceptance
                      </span>
                    )}
                    {mode === "manager" &&
                      ["PLACED", "ACCEPTED", "PREPARING"].includes(
                        order.status,
                      ) && (
                        <button
                          className="danger"
                          type="button"
                          disabled={busy === order.id}
                          onClick={() =>
                            setPendingAction({
                              kind: "status",
                              order,
                              status: "CANCELLED",
                            })
                          }
                        >
                          Cancel
                        </button>
                      )}
                  </div>
                )}
              </article>
            ),
          )}
        </div>
      )}
      {!loading && !error && total > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          label="orders"
        />
      )}
      {pendingAction && (
        <ConfirmActionDialog
          action="cancel"
          resourceType="food order"
          resourceName={
            pendingAction.order.booking_reference
              ? `${orderTitle(pendingAction.order)} · ${pendingAction.order.booking_reference}`
              : `#${pendingAction.order.id.slice(0, 8).toUpperCase()}`
          }
          title={
            pendingAction.status === "REJECTED"
              ? "Reject this order?"
              : "Cancel this order?"
          }
          description={
            deskRefundRequired
              ? "Refund the guest at the desk before confirming."
              : pendingAction.status === "REJECTED"
                ? "The order will be rejected and cannot continue through preparation."
                : "The order will be cancelled. Any eligible refund will be credited to the customer’s DineBook wallet."
          }
          confirmLabel={
            deskRefundRequired
              ? "Confirm desk refund"
              : pendingAction.status === "REJECTED"
                ? "Reject order"
                : "Cancel order"
          }
          requireReason
          reasonLabel={
            pendingAction.status === "REJECTED"
              ? "Rejection reason"
              : "Cancellation reason"
          }
          reason={actionReason}
          onReasonChange={setActionReason}
          busy={busy === pendingAction.order.id}
          onCancel={() => {
            if (busy !== pendingAction.order.id) setPendingAction(null);
          }}
          onConfirm={confirmOrderAction}
        />
      )}
    </>
  );

  const content = (
    <div className={`orders-page orders-page-${mode}`}>
      <header className="orders-page-heading">
        <div>
          {mode === "manager" ? (
            <span className="manager-orders-breadcrumb">
              Home <i>/</i> <b>Orders</b>
            </span>
          ) : (
            <span>{mode === "admin" ? "SUPPORT LOOKUP" : "FOOD ORDERS"}</span>
          )}
          <h1>
            {mode === "customer"
              ? "Order history"
              : mode === "chef"
                ? "Kitchen orders"
                : mode === "admin"
                  ? "Order lookup"
                  : "Orders Calendar"}
          </h1>
          <p>
            {mode === "customer"
              ? "Track orders and view your checkout totals."
              : mode === "chef"
                ? "Update preparation progress for accepted orders."
                : mode === "admin"
                  ? "Read-only order lookup across restaurants."
                  : "View and manage restaurant orders by date."}
          </p>
          {mode !== "admin" && (
            <span
              className={`realtime-status realtime-${realtimeStatus}`}
              aria-live="polite"
            >
              {realtimeStatus === "connected"
                ? "Live updates connected"
                : realtimeStatus === "reconnecting"
                  ? "Reconnecting to live updates…"
                  : realtimeStatus === "disconnected"
                    ? "Live updates disconnected · Refresh to sync"
                    : "Connecting to live updates…"}
            </span>
          )}
        </div>
        {mode === "manager" ? (
          <div
            className="manager-order-top-controls"
            aria-label="Order filters"
          >
            <label>
              <span className="sr-only">Filter by status</span>
              <select
                value={managerStatusFilter}
                onChange={(event) => setManagerStatusFilter(event.target.value)}
                aria-label="Filter orders by status"
              >
                {managerOrderFilters.map((status) => (
                  <option key={status} value={status}>
                    {status === "ALL"
                      ? `All orders (${orders.length})`
                      : `${statusLabel(status)} (${orders.filter((order) => order.status === status).length})`}
                  </option>
                ))}
              </select>
            </label>
            <label className="manager-order-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search order ID, guest…"
                aria-label="Search orders"
              />
            </label>

            <button type="button" onClick={load} disabled={loading}>
              Refresh
            </button>
          </div>
        ) : (
          <button type="button" onClick={load} disabled={loading}>
            {mode === "chef" && <RefreshCw size={16} aria-hidden="true" />}
            Refresh
          </button>
        )}
      </header>
      {notice && (
        <p className="orders-notice" role="status">
          {notice}
        </p>
      )}
      {mode === "manager" && <></>}
      {(mode === "manager" || mode === "chef") && (
        <>
          <div className="manager-orders-calendar-layout">
            <section
              className={`manager-orders-calendar${mode === "chef" ? " chef-orders-calendar" : ""}`}
              aria-label="Orders calendar"
            >
              <div className="manager-orders-calendar-legend">
                <span>
                  <i className="placed" />
                  New
                </span>
                <span>
                  <i className="progress" />
                  In progress
                </span>
                <span>
                  <i className="ready" />
                  Ready
                </span>
                <span>
                  <i className="cancelled" />
                  Cancelled
                </span>
                <span>
                  <i className="done" />
                  Served / completed
                </span>
              </div>
              <div className="manager-orders-calendar-header">
                <h2>
                  {new Intl.DateTimeFormat("en", {
                    month: "long",
                    year: "numeric",
                  }).format(orderMonth)}
                </h2>
                <div>
                  {mode === "chef" && (
                    <button
                      type="button"
                      className="chef-orders-today"
                      onClick={() => {
                        const today = new Date();
                        setSelectedOrderDate(dateKey(today));
                        setOrderMonthTime(shiftLocalMonth(today.getTime()));
                      }}
                    >
                      Today
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() =>
                      setOrderMonthTime((month) => shiftLocalMonth(month, -1))
                    }
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() =>
                      setOrderMonthTime((month) => shiftLocalMonth(month, 1))
                    }
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
              <div className="manager-orders-calendar-grid">
                {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(
                  (day) => (
                    <span className="weekday" key={day}>
                      {day}
                    </span>
                  ),
                )}
                {calendarDays.map((day) => {
                  const key = dateKey(day);
                  const currentMonth = day.getMonth() === orderMonth.getMonth();
                  const statusDots = [
                    ...new Set(
                      (calendarStatuses[key] || []).map((status) =>
                        status === "PLACED"
                          ? "placed"
                          : ["ACCEPTED", "PREPARING"].includes(status)
                            ? "progress"
                            : status === "READY"
                              ? "ready"
                              : ["SERVED", "COMPLETED"].includes(status)
                                ? "done"
                                : "cancelled",
                      ),
                    ),
                  ];
                  return (
                    <button
                      type="button"
                      key={key}
                      disabled={!currentMonth}
                      className={`manager-orders-calendar-day${currentMonth ? "" : " outside"}${!currentMonth ? " disabled-date" : ""}${key === selectedOrderDate ? " selected" : ""}${key === dateKey(new Date()) ? " today" : ""}`}
                      onClick={() => setSelectedOrderDate(key)}
                      aria-pressed={key === selectedOrderDate}
                      aria-label={`${formatCalendarDate(day)}, ${calendarOrderCounts[key] || 0} orders`}
                    >
                      <span className="day-number">{day.getDate()}</span>
                      {calendarOrderCounts[key] > 0 && (
                        <span className="day-count">
                          {calendarOrderCounts[key]}
                        </span>
                      )}
                      <span className="day-dots">
                        {statusDots.map((tone) => (
                          <i className={tone} key={tone} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="manager-orders-calendar-hint">
                Select a day to view its orders.{" "}
                {mode === "chef"
                  ? "Kitchen orders are grouped by visit date."
                  : "Reservation orders are grouped by visit date."}
              </p>
            </section>
            <section
              className={`manager-orders-day${mode === "chef" ? " chef-orders-day" : ""}`}
            >
              <header>
                <h2>
                  {mode === "chef" ? "Kitchen orders" : "Orders"} –{" "}
                  {formatLocalDate(selectedOrderDate)}
                </h2>
                <div>
                  <strong>{total} Orders</strong>
                  <strong>{totalGuests} Guests</strong>
                </div>
              </header>
              {ordersContent}
            </section>
          </div>
        </>
      )}
      {mode !== "manager" && mode !== "chef" && ordersContent}
    </div>
  );

  if (mode === "manager")
    return <ManagerLayout title="Orders">{content}</ManagerLayout>;
  if (mode === "admin")
    return (
      <AdminLayout title="Order lookup" activePath="/admin/orders">
        {content}
      </AdminLayout>
    );
  return (
    <PageTransition as="main" className="customer-orders-shell">
      <CustomerHeader user={headerUser} />
      {content}
      <Link className="orders-back-link" to="/customer/profile">
        Back to profile
      </Link>
    </PageTransition>
  );
}

function ManagerOrderCard({ order, busy, onMarkPaid, onUpdate, onOpen }) {
  const actionStatuses = transitions.manager[order.status] || [];
  const tableNames = (order.tables || order.reservation?.tables || [])
    .map((table) => table.table_number)
    .filter(Boolean);
  const paymentDue =
    order.payment_status === "PENDING" &&
    !["CANCELLED", "REJECTED"].includes(order.status);
  const itemCount = order.items.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0,
  );
  const placedTime = formatLocalTime(order.created_at);
  const visitDate = order.reservation?.reservation_date
    ? formatLocalDate(order.reservation.reservation_date)
    : null;

  return (
    <article className="manager-order-card">
      <button
        type="button"
        className="manager-order-card-open"
        onClick={onOpen}
        aria-label={`Open order ${order.id.slice(0, 8).toUpperCase()} details`}
      >
        <span className="manager-order-avatar">
          {(order.customer_name || "Guest")
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase()}
        </span>
        <span className="manager-order-guest">
          <strong>{order.customer_name || "Guest order"}</strong>
          <small>
            {order.booking_reference
              ? `${order.booking_reference} · ${orderTitle(order)}`
              : order.customer_email ||
                `Order #${order.id.slice(0, 8).toUpperCase()}`}
          </small>
        </span>
        <span
          className={`manager-order-status status-${order.status.toLowerCase()}`}
        >
          {statusLabel(order.status)}
        </span>
        <ChevronRight
          className="manager-order-expand-icon"
          size={17}
          aria-hidden="true"
        />
        <span className="manager-order-card-meta">
          <span>
            <Clock3 size={14} />
            Placed {placedTime}
          </span>
          <span>
            <Package size={14} />
            {itemCount} {itemCount === 1 ? "item" : "items"}
          </span>
          {visitDate && (
            <span>
              <CalendarDays size={14} />
              Visit {visitDate} · {order.reservation.start_time}
            </span>
          )}
          <span>
            {tableNames.length ? (
              <>
                <MapPin size={14} />
                Table {tableNames.join(", ")}
              </>
            ) : (
              <>
                <Users size={14} />
                {order.service_type === "TAKEAWAY"
                  ? "Takeaway order"
                  : "Walk-in order"}
              </>
            )}
            <b className="manager-order-summary-total">{`₹${Number(order.total).toFixed(2)}`}</b>
          </span>
        </span>
      </button>
      {(paymentDue ||
        actionStatuses.length ||
        ["PLACED", "ACCEPTED", "PREPARING"].includes(order.status)) && (
        <footer className="manager-order-card-actions">
          {paymentDue && order.payment_method === "PAY_AT_DESK" && (
            <button
              type="button"
              className="manager-order-pay"
              disabled={busy}
              onClick={() => onMarkPaid(order.id)}
            >
              {busy ? "Recording…" : "Mark payment received"}
            </button>
          )}
          {actionStatuses.map((status) => (
            <button
              type="button"
              key={status}
              disabled={busy}
              onClick={() => onUpdate(order.id, status)}
            >
              {busy ? "Updating…" : statusLabel(status)}
            </button>
          ))}
          {["PLACED", "ACCEPTED", "PREPARING"].includes(order.status) && (
            <button
              type="button"
              className="manager-order-cancel"
              disabled={busy}
              onClick={() => onUpdate(order.id, "CANCELLED")}
            >
              Cancel order
            </button>
          )}
        </footer>
      )}
    </article>
  );
}
