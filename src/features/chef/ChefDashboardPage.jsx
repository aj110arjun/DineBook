/** Kitchen dashboard for chefs: live order queue, preparation stats and order cards. */

import { journeyReference } from "../../lib/bookingReference.js";
import { staggerProps } from "../../components/motion/stagger.js";
import AnimatedNumber from "../../components/motion/AnimatedNumber.jsx";
import AnimatedStatusBadge from "../../components/motion/AnimatedStatusBadge.jsx";
import LoadingState, {
  RefreshIndicator,
} from "../../components/ui/LoadingState.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import {
  SkeletonBars,
  SkeletonCopy,
  SkeletonDonut,
} from "../../components/ui/DashboardSkeleton.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CheckCheck,
  Clock3,
  Package,
  RefreshCw,
  ShoppingBag,
  Soup,
  Timer,
} from "lucide-react";
import { useNavigate, useOutletContext } from "react-router-dom";
import ChefLayout from "../../components/chef/ChefLayout.jsx";
import Pagination from "../../components/Pagination.jsx";
import ThemeToggle from "../../components/ThemeToggle.jsx";
import {
  BarChart,
  DonutChart,
  EmptyState,
} from "../../components/manager/DashboardCharts.jsx";
import useChefDashboard from "../../hooks/useChefDashboard.js";
import { requestJson } from "../../lib/authApi.js";
import { confirmAction } from "../../lib/confirmDialog.js";
import {
  createKitchenActions,
  elapsedLabel,
  kitchenInstant,
  KITCHEN_ACTION_LABELS,
  orderReference,
  preparationLabel,
} from "../../lib/chefDashboard.js";
import { STATUS_COLORS, statusLabel } from "../../lib/managerDashboard.js";
import { formatLocalDate, formatWallTime } from "../../lib/localDate.js";
import { browserTimezone } from "../../lib/customerSettings.js";
import { useAccountPreferences } from "../../components/preferences/AccountPreferences.jsx";
import "../../assets/css/ManagerDashboardPage.css";
import "../../assets/css/ChefDashboardPage.css";

const volumeSeries = [
  { key: "total", name: "Orders received", color: "#7c2d3c" },
];

/** Chef dashboard page with live order updates and status actions. */
export default function ChefDashboardPage() {
  const { chef } = useOutletContext();
  const preferences = useAccountPreferences();
  const navigate = useNavigate();
  const [period, setPeriod] = useState("today");
  const [status, setStatus] = useState("ACTIVE");
  const [page, setPage] = useState(1);
  const params = useMemo(
    () => ({ period, status, page, page_size: 8 }),
    [period, status, page],
  );
  const { data, loading, error, refresh, connection } = useChefDashboard(
    params,
    Boolean(chef),
  );
  const [busy, setBusy] = useState(new Set());
  const [notice, setNotice] = useState({ message: "", error: false });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const updateOrder = useMemo(
    () =>
      createKitchenActions({
        request: requestJson,
        refresh,
        confirm: confirmAction,
        onBusy: (id, value) => {
          if (mounted.current)
            setBusy((current) => {
              const next = new Set(current);
              value ? next.add(id) : next.delete(id);
              return next;
            });
        },
        onNotice: (next) => {
          if (mounted.current) setNotice(next);
        },
      }),
    [refresh],
  );
  const selectStatus = useCallback((value) => {
    setStatus(value);
    setPage(1);
  }, []);

  return (
    <ChefLayout title="Kitchen Dashboard">
      <div className="chef-live-dashboard">
        <div className="kitchen-welcome">
          <div>
            <h2>Welcome, {chef?.name?.trim().split(/\s+/)[0] || "Chef"}</h2>
            <p>Your kitchen, at a glance.</p>
          </div>
          <div className="kitchen-refresh-info">
            {data ? (
              <>
                <time dateTime={data.today}>{formatLocalDate(data.today)}</time>
                <span>
                  Updated {kitchenInstant(data.as_of, data.timezone)} ·{" "}
                  {preferences?.active
                    ? preferences.general.timezone || browserTimezone()
                    : data.timezone}
                </span>
              </>
            ) : (
              loading && (
                <>
                  <SkeletonCopy>Current date</SkeletonCopy>
                  <SkeletonCopy>Updated just now · Asia/Kolkata</SkeletonCopy>
                </>
              )
            )}
            <span className="kitchen-connection">
              <i className={connection === "connected" ? "connected" : ""} />
              {connection === "connected"
                ? "Live updates connected"
                : "Reconnecting live updates · refreshes every 30 seconds"}
            </span>
            <div className="kitchen-header-controls">
              <ThemeToggle />
              <button type="button" onClick={refresh} disabled={loading}>
                <RefreshCw size={15} />
                {loading ? "Refreshing…" : "Refresh"}
              </button>
            </div>
          </div>
        </div>
        <KitchenFeedback
          loading={loading}
          error={error}
          hasData={Boolean(data)}
          refresh={refresh}
        />
        {notice.message && (
          <p
            className={
              notice.error ? "kitchen-feedback error" : "kitchen-feedback"
            }
            role={notice.error ? "alert" : "status"}
          >
            {notice.message}
          </p>
        )}
        {data && (
          <KitchenDashboardContent
            data={data}
            period={period}
            setPeriod={setPeriod}
            status={status}
            setStatus={selectStatus}
            setPage={setPage}
            busy={busy}
            updateOrder={updateOrder}
            loading={loading}
            actionsDisabled={Boolean(error)}
            navigate={navigate}
          />
        )}
      </div>
    </ChefLayout>
  );
}

/** Loading, error and empty feedback for the kitchen dashboard. */
export function KitchenFeedback({ loading, error, hasData, refresh }) {
  if (error)
    return (
      <div className="kitchen-feedback error" role="alert">
        <p>
          {error}
          {hasData &&
            " Showing the last successful update; order actions are paused until refresh succeeds."}
        </p>
        <button type="button" onClick={refresh}>
          Try again
        </button>
      </div>
    );
  if (loading && !hasData)
    return (
      <LoadingState label="Loading kitchen operations…">
        <KitchenDashboardSkeleton />
      </LoadingState>
    );
  return <RefreshIndicator active={loading && hasData} />;
}

/** Skeleton layout for the kitchen dashboard. */
export function KitchenDashboardSkeleton() {
  const panel = (title, subtitle, children, action) => (
    <KitchenPanel
      title={<SkeletonCopy>{title}</SkeletonCopy>}
      subtitle={<SkeletonCopy>{subtitle}</SkeletonCopy>}
      action={
        action && (
          <div className="kitchen-filter">
            <SkeletonCopy>Order status</SkeletonCopy>
            <Skeleton width={135} height={42} />
          </div>
        )
      }
    >
      {children}
    </KitchenPanel>
  );
  return (
    <div className="kitchen-dashboard-skeleton">
      <section className="kitchen-kpis">
        {[
          ["Today's Orders", "Yesterday · Change in orders"],
          ["Pending Orders", "Live · Placed and accepted"],
          ["Preparing Orders", "Live · In preparation"],
          ["Ready Orders", "Live · Ready for serving"],
          ["Completed Orders", "Completed today"],
          ["Average Preparation Time", "Measured orders ready today"],
        ].map(([title, detail]) => (
          <Kpi key={title} title={title} detail={detail} loading />
        ))}
      </section>
      <div className="kitchen-operations-grid">
        {panel(
          "Active Kitchen Orders",
          "Matching orders · Oldest first · All receipt dates",
          <>
            <div className="kitchen-queue">
              {Array.from({ length: 2 }, (_, index) => (
                <article className="kitchen-order-card" key={index}>
                  <div className="kitchen-row">
                    <strong>
                      <SkeletonCopy>Order reference</SkeletonCopy>
                    </strong>
                    <Skeleton width={80} height={26} radius={20} />
                  </div>
                  <p className="kitchen-table-label">
                    <SkeletonCopy>Table · Restaurant floor</SkeletonCopy>
                  </p>
                  <div className="kitchen-row kitchen-order-time">
                    <Skeleton width="54%" height={13} />
                    <Skeleton width="30%" height={13} />
                  </div>
                  <p className="kitchen-item-count">
                    <SkeletonCopy>Order items</SkeletonCopy>
                  </p>
                  <ul className="kitchen-items">
                    <li>
                      <SkeletonCopy>Quantity × Menu item</SkeletonCopy>
                    </li>
                    <li>
                      <SkeletonCopy>Quantity × Menu item</SkeletonCopy>
                    </li>
                  </ul>
                  <div className="kitchen-order-details">
                    <SkeletonCopy>View order details</SkeletonCopy>
                  </div>
                  <div className="kitchen-order-actions">
                    <Skeleton width={140} height={42} />
                  </div>
                </article>
              ))}
            </div>
            <Skeleton className="kitchen-all-orders" height={42} />
          </>,
          true,
        )}
        {panel(
          "Upcoming Reservations",
          "Next 8 confirmed arrivals · Kitchen planning",
          <div className="kitchen-reservations">
            {Array.from({ length: 3 }, (_, index) => (
              <article key={index}>
                <div className="kitchen-row">
                  <strong>
                    <SkeletonCopy>Reservation reference</SkeletonCopy>
                  </strong>
                  <Skeleton width={80} height={26} radius={20} />
                </div>
                <p>
                  <SkeletonCopy>Arrival date and time · Guests</SkeletonCopy>
                </p>
                <p>
                  <SkeletonCopy>Table · Restaurant floor</SkeletonCopy>
                </p>
              </article>
            ))}
          </div>,
        )}
      </div>
      <div className="kitchen-analytics-heading">
        <h2>
          <SkeletonCopy>Kitchen analytics</SkeletonCopy>
        </h2>
        <div className="kitchen-filter">
          <SkeletonCopy>Order analytics date range</SkeletonCopy>
          <Skeleton height={42} />
        </div>
      </div>
      <p className="kitchen-note">
        <SkeletonCopy>
          Selected date range · Orders grouped by receipt date. Live operations
          remain current.
        </SkeletonCopy>
      </p>
      <div className="kitchen-analytics-grid">
        {panel(
          "Order Volume",
          "Today · Hourly receipts",
          <SkeletonBars series={0} height={215} />,
        )}
        {panel(
          "Order Status Distribution",
          "Current status of orders received in selected period",
          <SkeletonDonut />,
        )}
        {panel(
          "Preparation Performance",
          "Last 7 days · Actual start to ready time",
          <>
            <SkeletonBars series={0} height={220} />
            <p className="kitchen-note">
              <SkeletonCopy>Days use the order’s ready timestamp.</SkeletonCopy>
            </p>
          </>,
        )}
      </div>
      <div className="kitchen-operations-grid">
        {panel(
          "Kitchen Performance Overview",
          "Today and the current queue",
          <>
            <dl className="kitchen-performance">
              {[
                "Orders prepared today",
                "Average preparation time",
                "Longest active order age",
                "Delayed orders",
              ].map((title) => (
                <div key={title}>
                  <dt>
                    <SkeletonCopy>{title}</SkeletonCopy>
                  </dt>
                  <dd>
                    <Skeleton width={55} height={18} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="kitchen-note">
              <SkeletonCopy>
                Preparation timestamps and kitchen delay threshold
              </SkeletonCopy>
            </p>
          </>,
        )}
        {panel(
          "Recent Kitchen Activity",
          "Persisted order events · Latest recorded changes",
          <ol className="kitchen-activity">
            {Array.from({ length: 3 }, (_, index) => (
              <li key={index}>
                <Skeleton shape="circle" width={30} height={30} />
                <div>
                  <strong>
                    <SkeletonCopy>Latest kitchen event</SkeletonCopy>
                  </strong>
                  <span>
                    <SkeletonCopy>Order reference</SkeletonCopy>
                  </span>
                  <span>
                    <SkeletonCopy>Event date and time</SkeletonCopy>
                  </span>
                </div>
              </li>
            ))}
          </ol>,
        )}
      </div>
      <div className="kitchen-methodology">
        <SkeletonCopy>How kitchen metrics are calculated</SkeletonCopy>
      </div>
    </div>
  );
}

/** Render kitchen KPIs and the active order queue for the selected period. */
export function KitchenDashboardContent({
  data,
  period = "today",
  setPeriod,
  status = "ACTIVE",
  setStatus,
  setPage,
  busy = new Set(),
  updateOrder,
  loading = false,
  navigate,
  actionsDisabled = false,
}) {
  const { summary, active_orders: queue, performance, timezone } = data;
  const [now, setNow] = useState(Date.now());
  const observedAt = useRef(Date.now());
  useEffect(() => {
    observedAt.current = Date.now();
    setNow(Date.now());
  }, [data.as_of]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);
  const ageIncrement = Math.max(
    0,
    Math.floor((now - observedAt.current) / 1000),
  );
  const formatAge = (seconds) =>
    elapsedLabel(seconds == null ? null : seconds + ageIncrement);
  return (
    <>
      <section className="kitchen-kpis" aria-label="Kitchen summary">
        <Kpi
          title="Today's Orders"
          value={summary.today_orders}
          icon={Package}
          detail={`${summary.yesterday_orders} yesterday${summary.orders_change_percent == null ? " · No percentage baseline" : ` · ${summary.orders_change_percent > 0 ? "+" : ""}${summary.orders_change_percent}%`}`}
        />
        <Kpi
          title="Pending Orders"
          value={summary.pending_orders}
          icon={Clock3}
          detail="Live · Placed and accepted"
        />
        <Kpi
          title="Preparing Orders"
          value={summary.preparing_orders}
          icon={Soup}
          detail="Live · In preparation"
        />
        <Kpi
          title="Ready Orders"
          value={summary.ready_orders}
          icon={CheckCheck}
          detail="Live · Ready for serving"
        />
        <Kpi
          title="Completed Orders"
          value={summary.completed_orders}
          icon={ShoppingBag}
          detail="Completed today"
        />
        <Kpi
          title="Average Preparation Time"
          value={preparationLabel(summary.average_preparation_minutes)}
          icon={Timer}
          detail={`${performance.measured_today} measured orders ready today`}
        />
      </section>

      <div className="kitchen-operations-grid">
        <KitchenPanel
          title="Active Kitchen Orders"
          subtitle={`${queue.total} matching orders · Oldest first · All receipt dates`}
          action={
            <label className="kitchen-filter">
              Order status
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="ACTIVE">All active</option>
                {["PLACED", "ACCEPTED", "PREPARING", "READY"].map((value) => (
                  <option key={value} value={value}>
                    {statusLabel(value)}
                  </option>
                ))}
              </select>
            </label>
          }
        >
          <div aria-busy={loading} className="kitchen-queue">
            {queue.items.length ? (
              queue.items.map((order) => (
                <KitchenOrderCard
                  key={order.id}
                  order={order}
                  timezone={timezone}
                  age={formatAge(order.elapsed_seconds)}
                  busy={busy.has(order.id)}
                  updateOrder={updateOrder}
                  disabled={loading || actionsDisabled}
                />
              ))
            ) : (
              <EmptyState>No active orders match this filter.</EmptyState>
            )}
          </div>
          <Pagination
            page={queue.page}
            pageSize={queue.page_size}
            total={queue.total}
            onPageChange={setPage}
            label="kitchen orders"
          />
          <button
            className="kitchen-all-orders"
            type="button"
            onClick={() => navigate("/chef/orders")}
          >
            Open kitchen order management
          </button>
        </KitchenPanel>
        <KitchenPanel
          title="Upcoming Reservations"
          subtitle="Next 8 confirmed arrivals · Kitchen planning"
        >
          {data.upcoming_reservations.length ? (
            <div className="kitchen-reservations">
              {data.upcoming_reservations.map((visit, index) => (
                <article key={visit.id} {...staggerProps(index)}>
                  <div className="kitchen-row">
                    <strong>{journeyReference(visit)}</strong>
                    <StatusBadge status={visit.status} />
                  </div>
                  <p>
                    <CalendarDays size={14} />
                    <time dateTime={visit.arrival_at}>
                      {kitchenInstant(visit.arrival_at, timezone, true, {
                        restaurantLocal: true,
                      })}
                    </time>{" "}
                    · {visit.number_of_guests} guests
                  </p>
                  <p>{tableLabel(visit.tables)}</p>
                  {visit.preorder_items.length > 0 && (
                    <div className="kitchen-preorder">
                      <strong>Preordered food</strong>
                      <ItemList items={visit.preorder_items} />
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <EmptyState>No upcoming confirmed reservations.</EmptyState>
          )}
        </KitchenPanel>
      </div>

      <div className="kitchen-analytics-heading">
        <h2>Kitchen analytics</h2>
        <label className="kitchen-filter">
          Order analytics date range
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            <option value="today">Today</option>
            <option value="last7">Last 7 days</option>
            <option value="last30">Last 30 days</option>
          </select>
        </label>
      </div>
      <p className="kitchen-note">
        {formatLocalDate(data.start_date)} – {formatLocalDate(data.end_date)} ·{" "}
        {timezone} · Orders grouped by receipt date. Live operations remain
        current.
      </p>
      <div className="kitchen-analytics-grid">
        <KitchenPanel
          title="Order Volume"
          subtitle={
            data.group_by === "hour"
              ? "Today · Hourly receipts"
              : "Selected period · Daily receipts"
          }
        >
          {data.group_by === "hour" ? (
            <HourlyVolume points={data.order_volume} />
          ) : (
            <BarChart
              points={data.order_volume}
              series={volumeSeries}
              group="day"
              label="Orders received over time"
            />
          )}
        </KitchenPanel>
        <KitchenPanel
          title="Order Status Distribution"
          subtitle="Current status of orders received in selected period"
        >
          <DonutChart
            items={data.status_distribution.map((item) => ({
              label: statusLabel(item.status),
              value: item.count,
              color: STATUS_COLORS[item.status],
            }))}
            label="Orders"
          />
        </KitchenPanel>
        <KitchenPanel
          title="Preparation Performance"
          subtitle="Last 7 days · Actual start to ready time"
        >
          <PreparationChart points={data.preparation_performance} />
        </KitchenPanel>
      </div>

      <div className="kitchen-operations-grid">
        <KitchenPanel
          title="Kitchen Performance Overview"
          subtitle="Today and the current queue"
        >
          <dl className="kitchen-performance">
            <div>
              <dt>Orders prepared today</dt>
              <dd>{performance.prepared_today}</dd>
            </div>
            <div>
              <dt>Average preparation time</dt>
              <dd>
                {preparationLabel(performance.average_preparation_minutes)}
              </dd>
            </div>
            <div>
              <dt>Longest active order age</dt>
              <dd>{formatAge(performance.longest_active_seconds)}</dd>
            </div>
            <div>
              <dt>Delayed orders</dt>
              <dd>{performance.delayed_orders ?? "Unavailable"}</dd>
            </div>
          </dl>
          <p className="kitchen-note">
            {performance.measured_today} orders have valid preparation
            timestamps today.{" "}
            {performance.delay_threshold_minutes == null
              ? "No kitchen delay threshold is configured."
              : `Delay threshold: ${performance.delay_threshold_minutes} minutes.`}
          </p>
        </KitchenPanel>
        {data.recent_activity.length > 0 && (
          <KitchenPanel
            title="Recent Kitchen Activity"
            subtitle="Persisted order events · Latest recorded changes"
          >
            <ol className="kitchen-activity">
              {data.recent_activity.map((event) => (
                <li key={event.id}>
                  <span
                    className="kitchen-event-icon"
                    style={{ color: STATUS_COLORS[event.status] }}
                    aria-hidden="true"
                  >
                    {event.status === "READY" ||
                    event.status === "COMPLETED" ? (
                      <CheckCheck size={16} />
                    ) : (
                      <Clock3 size={16} />
                    )}
                  </span>
                  <div>
                    <strong>{event.description}</strong>
                    <span>{orderReference(event)}</span>
                    <time dateTime={event.occurred_at}>
                      {kitchenInstant(event.occurred_at, timezone, true)}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </KitchenPanel>
        )}
      </div>
      <details className="kitchen-methodology">
        <summary>How kitchen metrics are calculated</summary>
        <ul>
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </details>
    </>
  );
}

/** Card for one kitchen order with its items, age and status actions. */
export function KitchenOrderCard({
  order,
  timezone,
  age,
  busy,
  updateOrder,
  disabled,
}) {
  return (
    <article
      className={`kitchen-order-card status-${order.status.toLowerCase()}`}
    >
      <div className="kitchen-row">
        <strong>{orderReference(order)}</strong>
        <StatusBadge status={order.status} />
      </div>
      <p className="kitchen-table-label">
        {order.service_type === "TAKEAWAY"
          ? "Takeaway"
          : tableLabel(order.tables)}
      </p>
      <div className="kitchen-row kitchen-order-time">
        <time dateTime={order.created_at}>
          Received {kitchenInstant(order.created_at, timezone, true)}
        </time>
        <span>
          <Clock3 size={13} />
          {age} ago
        </span>
      </div>
      {order.age_rank === 1 && (
        <span className="kitchen-age-priority">Oldest active order</span>
      )}
      <p className="kitchen-item-count">{order.item_count} items</p>
      <ItemList items={order.items} />
      {order.customer_note && (
        <p className="kitchen-instructions">
          <strong>Preparation instructions:</strong> {order.customer_note}
        </p>
      )}
      <details className="kitchen-order-details">
        <summary>View order details</summary>
        <dl>
          <div>
            <dt>Order reference</dt>
            <dd>{order.id}</dd>
          </div>
          <div>
            <dt>Accepted</dt>
            <dd>
              {order.accepted_at
                ? kitchenInstant(order.accepted_at, timezone, true)
                : "Not recorded"}
            </dd>
          </div>
          <div>
            <dt>Preparation started</dt>
            <dd>
              {order.preparation_started_at
                ? kitchenInstant(order.preparation_started_at, timezone, true)
                : "Not recorded"}
            </dd>
          </div>
          <div>
            <dt>Ready</dt>
            <dd>
              {order.ready_at
                ? kitchenInstant(order.ready_at, timezone, true)
                : "Not recorded"}
            </dd>
          </div>
        </dl>
      </details>
      <div className="kitchen-order-actions">
        {order.allowed_actions.map(
          (action) =>
            KITCHEN_ACTION_LABELS[action] && (
              <button
                type="button"
                key={action}
                disabled={busy || disabled}
                onClick={() => updateOrder(order, action)}
                aria-label={`${KITCHEN_ACTION_LABELS[action]} for ${orderReference(order)}`}
              >
                {busy ? "Updating…" : KITCHEN_ACTION_LABELS[action]}
              </button>
            ),
        )}
        {order.status === "PLACED" && <span>Awaiting manager acceptance</span>}
      </div>
    </article>
  );
}

function KitchenPanel({ title, subtitle, action, children }) {
  return (
    <section className="kitchen-panel">
      <div className="kitchen-panel-heading">
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Kpi({ title, value, detail, icon: Icon, loading = false }) {
  return (
    <article className="kitchen-kpi">
      <div>
        <h3>{loading ? <SkeletonCopy>{title}</SkeletonCopy> : title}</h3>
        {loading ? <Skeleton width={18} height={18} /> : <Icon size={18} />}
      </div>
      <strong>
        {loading ? (
          <Skeleton width="40%" height="1lh" />
        ) : (
          <AnimatedNumber value={value} />
        )}
      </strong>
      <p>{loading ? <SkeletonCopy>{detail}</SkeletonCopy> : detail}</p>
    </article>
  );
}
function StatusBadge({ status }) {
  return (
    <AnimatedStatusBadge
      status={status}
      className={`kitchen-status ${status.toLowerCase()}`}
    >
      <i style={{ background: STATUS_COLORS[status] }} />
      {statusLabel(status)}
    </AnimatedStatusBadge>
  );
}
function ItemList({ items }) {
  return (
    <ul className="kitchen-items">
      {items.map((item, index) => (
        <li key={index}>
          <strong>{item.quantity} ×</strong> {item.food_name}
          {item.variant_name && <span> · {item.variant_name}</span>}
        </li>
      ))}
    </ul>
  );
}
function tableLabel(tables) {
  return tables.length
    ? tables
        .map(
          (table) =>
            `Table ${table.table_number}${table.floor_name ? ` · ${table.floor_name}` : ""}`,
        )
        .join(" / ")
    : "No table assigned";
}

function HourlyVolume({ points }) {
  if (!points.some((point) => point.total > 0))
    return <EmptyState>No orders received today.</EmptyState>;
  const max = Math.max(...points.map((point) => point.total));
  return (
    <div
      className="kitchen-chart-scroll"
      tabIndex={0}
      role="region"
      aria-label="Hourly order volume. Scroll to view all hours."
    >
      <svg
        viewBox="0 0 760 200"
        className="kitchen-hourly-chart"
        role="img"
        aria-label="Orders received by restaurant-local hour"
      >
        {[0, Math.ceil(max / 2), max].map((tick, index) => (
          <g key={index}>
            <line
              x1="40"
              x2="750"
              y1={158 - (tick / max) * 140}
              y2={158 - (tick / max) * 140}
              className="manager-chart-gridline"
            />
            <text x="32" y={162 - (tick / max) * 140} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {points.map((point, index) => (
          <g key={point.date}>
            <rect
              x={46 + index * 29}
              y={158 - (point.total / max) * 140}
              width="17"
              height={(point.total / max) * 140}
              rx="3"
              fill="#7c2d3c"
              tabIndex={0}
              aria-label={`${formatWallTime(point.date.slice(11))}: ${point.total} orders`}
            >
              <title>{`${formatWallTime(point.date.slice(11))} · ${point.total} orders`}</title>
            </rect>
            <text x={54 + index * 29} y="183" textAnchor="middle">
              {point.date.slice(11, 13)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function PreparationChart({ points }) {
  if (!points.some((point) => point.average_minutes != null))
    return (
      <EmptyState>
        No measured preparation times in the last 7 days. Orders need recorded
        start and ready timestamps.
      </EmptyState>
    );
  const max = Math.max(1, ...points.map((point) => point.average_minutes ?? 0));
  return (
    <>
      <div
        className="kitchen-chart-scroll"
        tabIndex={0}
        role="region"
        aria-label="Preparation time by day. Missing measurements are marked unavailable."
      >
        <svg
          viewBox="0 0 500 200"
          className="kitchen-prep-chart"
          role="img"
          aria-label="Average preparation time in minutes over the last 7 days"
        >
          {[0, max / 2, max].map((tick, index) => (
            <g key={index}>
              <line
                x1="60"
                x2="490"
                y1={158 - (tick / max) * 140}
                y2={158 - (tick / max) * 140}
                className="manager-chart-gridline"
              />
              <text x="50" y={162 - (tick / max) * 140} textAnchor="end">
                {Math.round(tick * 10) / 10} min
              </text>
            </g>
          ))}
          {points.map((point, index) => (
            <g key={point.date}>
              {point.average_minutes == null ? (
                <text x={90 + index * 60} y="150" textAnchor="middle">
                  N/A
                  <title>{`${formatLocalDate(point.date)} · No measured preparation times`}</title>
                </text>
              ) : (
                <g
                  tabIndex={0}
                  aria-label={`${formatLocalDate(point.date)}: ${preparationLabel(point.average_minutes)}, ${point.measured_orders} measured orders`}
                >
                  <title>{`${formatLocalDate(point.date)} · ${preparationLabel(point.average_minutes)} · ${point.measured_orders} measured orders`}</title>
                  <rect
                    x={77 + index * 60}
                    y={158 - (point.average_minutes / max) * 140}
                    width="26"
                    height={(point.average_minutes / max) * 140}
                    fill="#ef7917"
                    rx="3"
                  />
                  {point.average_minutes === 0 && (
                    <circle
                      cx={90 + index * 60}
                      cy="158"
                      r="3"
                      fill="#ef7917"
                    />
                  )}
                </g>
              )}
              <text x={90 + index * 60} y="183" textAnchor="middle">
                {point.date.slice(5)}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="kitchen-note">
        N/A means no valid measurement. Days use the order’s ready timestamp.
      </p>
    </>
  );
}
