/** Campaign management table and actions for managers and admins. */

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import {
  campaignManagementKeys,
  deleteCampaign,
  listCampaignRestaurants,
  listManagedCampaigns,
  setCampaignActive,
} from "../../features/shared/api/campaignManagementApi.js";
import { confirmAction } from "../../lib/confirmDialog.js";
import {
  CAMPAIGN_STATUSES,
  CAMPAIGN_TIMEZONE,
} from "../../lib/campaignRequests.js";
import { discountHeadline } from "../../lib/campaignCountdown.js";
import { queryKeys } from "../../services/queryKeys.js";
import LoadingState from "../ui/LoadingState.jsx";
import CampaignForm from "./CampaignForm.jsx";
import "../../assets/css/CampaignOffers.css";
import "../../assets/css/CampaignManager.css";

const PAGE_SIZE = 20;
const STATUS_LABELS = {
  SCHEDULED: "Scheduled",
  ACTIVE: "Active",
  EXPIRED: "Expired",
  INACTIVE: "Inactive",
};

const when = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: CAMPAIGN_TIMEZONE,
  }).format(new Date(value));

/** Pure table so it can be rendered in tests without a query client. */
export function CampaignTable({ scope, rows, onEdit, onToggle, onDelete }) {
  if (!rows.length)
    return (
      <p className="campaign-manager-empty">
        No campaigns match these filters yet.
      </p>
    );
  return (
    <div className="campaign-table-wrap">
      <table className="campaign-table">
        <caption className="ux-sr-only">Promotional campaigns</caption>
        <thead>
          <tr>
            <th scope="col">Campaign</th>
            {scope === "admin" && <th scope="col">Audience</th>}
            <th scope="col">Discount</th>
            <th scope="col">Runs (IST)</th>
            <th scope="col">Status</th>
            <th scope="col">Used</th>
            <th scope="col">
              <span className="ux-sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td data-label="Campaign">
                <strong>{row.title}</strong>
                <small>
                  {row.campaign_type.replace("_", " ").toLowerCase()}
                  {row.coupon_code ? ` · ${row.coupon_code}` : ""}
                </small>
              </td>
              {scope === "admin" && (
                <td data-label="Audience">
                  {row.is_global ? "Platform-wide" : row.restaurant_name}
                </td>
              )}
              <td data-label="Discount">
                {discountHeadline(row) || "Promotion only"}
              </td>
              <td data-label="Runs (IST)">
                {when(row.starts_at)} – {when(row.expires_at)}
              </td>
              <td data-label="Status">
                <span
                  className={`campaign-status campaign-status--${row.status.toLowerCase()}`}
                >
                  {STATUS_LABELS[row.status] || row.status}
                </span>
              </td>
              <td data-label="Used">
                {row.redemptions}
                {row.max_redemptions ? ` / ${row.max_redemptions}` : ""}
              </td>
              <td className="campaign-row-actions">
                <button
                  type="button"
                  onClick={() => onEdit(row)}
                  aria-label={`Edit ${row.title}`}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggle(row)}
                  aria-label={`${row.is_active ? "Deactivate" : "Activate"} ${row.title}`}
                  aria-pressed={row.is_active}
                >
                  <Power size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(row)}
                  aria-label={`Delete ${row.title}`}
                  disabled={row.redemptions > 0}
                  title={
                    row.redemptions > 0
                      ? "Used campaigns can be deactivated, not deleted."
                      : undefined
                  }
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Campaign management for `scope` = "admin" (all) or "manager" (own restaurant). */
export default function CampaignManager({ scope }) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({
    status: "",
    search: "",
    audience: "ALL",
    page: 1,
    pageSize: PAGE_SIZE,
  });
  const [editing, setEditing] = useState(null);
  const [actionError, setActionError] = useState("");
  const list = useQuery({
    queryKey: campaignManagementKeys.list(scope, filters),
    queryFn: ({ signal }) => listManagedCampaigns(scope, filters, { signal }),
    placeholderData: (previous) => previous,
  });
  const restaurants = useQuery({
    queryKey: queryKeys.restaurants.list({
      portal: "admin",
      purpose: "campaigns",
    }),
    queryFn: ({ signal }) => listCampaignRestaurants({ signal }),
    enabled: scope === "admin",
    staleTime: 5 * 60_000,
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: campaignManagementKeys.all });
  const setFilter = (field, value) =>
    setFilters((previous) => ({ ...previous, [field]: value, page: 1 }));

  async function toggle(row) {
    const turningOff = row.is_active;
    if (
      turningOff &&
      !(await confirmAction(
        `Deactivate “${row.title}”? Customers will stop seeing it and it can no longer be applied.`,
      ))
    )
      return;
    setActionError("");
    try {
      await setCampaignActive(scope, row.id, !row.is_active);
      refresh();
    } catch (reason) {
      setActionError(reason.message);
    }
  }

  async function remove(row) {
    if (
      !(await confirmAction(
        `Delete “${row.title}” permanently? This cannot be undone.`,
      ))
    )
      return;
    setActionError("");
    try {
      await deleteCampaign(scope, row.id);
      refresh();
    } catch (reason) {
      setActionError(reason.message);
    }
  }

  const data = list.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  return (
    <section
      className="campaign-manager"
      aria-labelledby="campaign-manager-title"
    >
      <header className="campaign-manager-heading">
        <div>
          <span>
            {scope === "admin"
              ? "PLATFORM MARKETING"
              : "PROMOTE YOUR RESTAURANT"}
          </span>
          <h2 id="campaign-manager-title">Promotional campaigns</h2>
          <p>
            Time-limited offers shown to customers with a live countdown. A
            discount applies to the reservation fee and is checked on the server
            at booking time.
          </p>
        </div>
        <button
          type="button"
          className="campaign-cta"
          onClick={() => setEditing({})}
        >
          <Plus size={16} aria-hidden="true" /> New campaign
        </button>
      </header>
      <div className="campaign-manager-toolbar">
        <label>
          <Search size={15} aria-hidden="true" />
          <span className="ux-sr-only">Search campaigns</span>
          <input
            placeholder="Search title or code"
            value={filters.search}
            onChange={(event) => setFilter("search", event.target.value)}
          />
        </label>
        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(event) => setFilter("status", event.target.value)}
        >
          <option value="">All statuses</option>
          {CAMPAIGN_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        {scope === "admin" && (
          <select
            aria-label="Filter by audience"
            value={filters.audience}
            onChange={(event) => setFilter("audience", event.target.value)}
          >
            <option value="ALL">All audiences</option>
            <option value="GLOBAL">Platform-wide</option>
            <option value="RESTAURANT">Restaurant-specific</option>
          </select>
        )}
      </div>
      {actionError && (
        <p className="campaign-manager-alert" role="alert">
          {actionError}
        </p>
      )}
      {list.isPending ? (
        <LoadingState label="Loading campaigns…" />
      ) : list.error ? (
        <LoadingState error={list.error} onRetry={() => list.refetch()} />
      ) : (
        <CampaignTable
          scope={scope}
          rows={data.items}
          onEdit={setEditing}
          onToggle={toggle}
          onDelete={remove}
        />
      )}
      {data && data.total > PAGE_SIZE && (
        <nav className="campaign-pagination" aria-label="Campaign pages">
          <button
            type="button"
            disabled={filters.page <= 1}
            onClick={() =>
              setFilters((previous) => ({
                ...previous,
                page: previous.page - 1,
              }))
            }
          >
            Previous
          </button>
          <span>
            Page {filters.page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={filters.page >= totalPages}
            onClick={() =>
              setFilters((previous) => ({
                ...previous,
                page: previous.page + 1,
              }))
            }
          >
            Next
          </button>
        </nav>
      )}
      {editing && (
        <CampaignForm
          scope={scope}
          campaign={editing}
          restaurants={restaurants.data || []}
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      )}
    </section>
  );
}
