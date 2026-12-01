import useLoadingPhase from "../../hooks/useLoadingPhase.js";
import LoadingState, {
  RefreshIndicator,
} from "../../components/ui/LoadingState.jsx";
import { usePageState } from "../../state/usePageState.js";
import { formatLocalDateTime } from "../../lib/localDate.js";
import { confirmAction } from "../../lib/confirmDialog.js";
import CustomForm from "../../components/forms/CustomForm.jsx";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { Tag, Plus, Search, RefreshCw, MoreVertical } from "lucide-react";
import ManagerLayout from "../../components/manager/ManagerLayout.jsx";
import CustomDatePicker from "../../components/CustomDatePicker.jsx";
import { requestJson } from "../../lib/authApi.js";

const blank = {
  title: "",
  description: "",
  code: "",
  application_mode: "AUTOMATIC",
  discount_type: "PERCENTAGE",
  discount_percent: "",
  minimum_subtotal: "0",
  max_discount: "",
  max_uses: "",
  per_customer_limit: "",
  starts_at: "",
  ends_at: "",
  applicability: "RESTAURANT",
  eligible_food_ids: [],
  eligible_category_ids: [],
};
const money = (n) => `₹${Number(n || 0).toFixed(2)}`;
const localDateToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const localDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function ManagerOffersPage() {
  const [
    {
      offers,
      menu,
      form,
      query,
      status,
      redemptionView,
      sort,
      discountFilter,
      scopeFilter,
      validFrom,
      validTo,
      loading,
      busy,
      error,
      formError,
      notice,
      page,
      total,
    },
    {
      offers: setOffers,
      menu: setMenu,
      form: setForm,
      query: setQuery,
      status: setStatus,
      redemptionView: setRedemptionView,
      sort: setSort,
      discountFilter: setDiscountFilter,
      scopeFilter: setScopeFilter,
      validFrom: setValidFrom,
      validTo: setValidTo,
      loading: setLoading,
      busy: setBusy,
      error: setError,
      formError: setFormError,
      notice: setNotice,
      page: setPage,
      total: setTotal,
    },
  ] = usePageState("ManagerOffersPage", () => ({
    offers: [],
    menu: [],
    form: null,
    query: "",
    status: "ALL",
    redemptionView: null,
    sort: "created_at",
    discountFilter: "ALL",
    scopeFilter: "ALL",
    validFrom: "",
    validTo: "",
    loading: true,
    busy: false,
    error: "",
    formError: "",
    notice: "",
    page: 0,
    total: 0,
  }));
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        offset: String(page * 20),
        limit: "20",
        sort,
      });
      if (query.trim()) params.set("search", query.trim());
      if (status !== "ALL") params.set("status", status);
      if (discountFilter !== "ALL") params.set("discount_type", discountFilter);
      if (scopeFilter !== "ALL") params.set("applicability", scopeFilter);
      if (validFrom)
        params.set(
          "valid_from",
          new Date(`${validFrom}T00:00:00`).toISOString(),
        );
      if (validTo)
        params.set("valid_to", new Date(`${validTo}T23:59:59`).toISOString());
      const [data, menuData] = await Promise.all([
        requestJson(`/api/manager/orders/offers?${params}`),
        requestJson("/api/manager/menu"),
      ]);
      setOffers(data.items || []);
      setTotal(data.total || 0);
      setMenu(menuData);
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    query,
    status,
    sort,
    discountFilter,
    scopeFilter,
    validFrom,
    validTo,
  ]);
  const [{ actionMenu }, { actionMenu: setActionMenu }] = usePageState(
    "ManagerOffersPage",
    () => ({
      actionMenu: null,
    }),
  );
  const actionMenuRef = useRef(null);
  const formErrorRef = useRef(null);

  const { initialLoading, refreshing } = useLoadingPhase(
    loading,
    offers.length,
    error,
  );

  useEffect(() => {
    if (form && formError) {
      formErrorRef.current?.focus();
      formErrorRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [formError, Boolean(form)]);

  function openActions(event, offer) {
    const trigger = event.currentTarget;

    if (actionMenu?.offer.id === offer.id) {
      setActionMenu(null);
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const width = 180;
    const height = 150;

    setActionMenu({
      offer,
      trigger,
      left: Math.max(
        8,
        Math.min(rect.right - width, window.innerWidth - width - 8),
      ),
      top:
        rect.bottom + height + 8 > window.innerHeight
          ? Math.max(8, rect.top - height - 8)
          : rect.bottom + 8,
    });
  }

  function runAction(callback) {
    if (!actionMenu) return;

    const { offer, trigger } = actionMenu;
    trigger.focus();
    setActionMenu(null);
    callback(offer);
  }

  useEffect(() => {
    if (!actionMenu) return;

    actionMenuRef.current?.querySelector("button")?.focus();

    function closeOutside(event) {
      if (
        !actionMenuRef.current?.contains(event.target) &&
        !actionMenu.trigger.contains(event.target)
      ) {
        setActionMenu(null);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        setActionMenu(null);
        actionMenu.trigger.focus();
      }
    }

    function closeMenu() {
      setActionMenu(null);
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);

    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("resize", closeMenu);
    };
  }, [actionMenu]);
  useEffect(() => {
    load();
  }, [load]);
  const foods = useMemo(
    () =>
      menu.flatMap((c) =>
        (c.foods || []).map((f) => ({ ...f, category_name: c.name })),
      ),
    [menu],
  );
  const filtered = offers;
  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  async function save(event) {
    event.preventDefault();
    if (busy) return;

    setFormError("");
    setNotice("");

    if (!form.starts_at) {
      setFormError("Start date is required");
      return;
    }

    if (!form.ends_at) {
      setFormError("End date is required");
      return;
    }

    if (form.starts_at && form.starts_at < localDateToday()) {
      setFormError("Start date cannot be in the past.");
      return;
    }

    if (form.ends_at && form.ends_at < localDateToday()) {
      setFormError("End date cannot be in the past.");
      return;
    }
    if (form.starts_at && form.ends_at && form.ends_at < form.starts_at) {
      setFormError("End date cannot be before start date.");
      return;
    }

    setBusy(true);

    try {
      const body = {
        ...form,
        code: form.code.trim() || null,
        discount_percent: Number(form.discount_percent),
        minimum_subtotal: Number(form.minimum_subtotal),
        max_discount: form.max_discount ? Number(form.max_discount) : null,
        max_uses: form.max_uses ? Number(form.max_uses) : null,
        per_customer_limit: form.per_customer_limit
          ? Number(form.per_customer_limit)
          : null,
        starts_at: form.starts_at
          ? new Date(`${form.starts_at}T00:00:00`).toISOString()
          : null,
        ends_at: form.ends_at
          ? new Date(`${form.ends_at}T23:59:59`).toISOString()
          : null,
        timezone_name: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      await requestJson(
        form.id
          ? `/api/manager/orders/offers/${form.id}`
          : `/api/manager/orders/offers`,
        {
          method: form.id ? "PUT" : "POST",
          body: JSON.stringify(body),
        },
      );
      setForm(null);
      setNotice(
        `${form.application_mode === "COUPON" ? "Coupon" : "Offer"} ${form.id ? "updated" : "created"} successfully.`,
      );
      await load();
    } catch (reason) {
      setFormError(reason?.message || "Failed to save offer.");
    } finally {
      setBusy(false);
    }
  }
  async function toggle(offer) {
    const action = offer.is_active ? "deactivate" : "activate";
    if (
      !(await confirmAction(
        `${action[0].toUpperCase()}${action.slice(1)} ${offer.title}?`,
      ))
    )
      return;
    try {
      await requestJson(
        `/api/manager/orders/offers/${offer.id}?is_active=${!offer.is_active}`,
        { method: "PATCH" },
      );
      await load();
    } catch (e) {
      setError(e?.message || "Failed to toggle offer.");
    }
  }
  async function showRedemptions(offer) {
    try {
      const data = await requestJson(
        `/api/manager/orders/offers/${offer.id}/redemptions?limit=100`,
      );
      setRedemptionView({ offer, rows: data.items || [] });
    } catch (e) {
      setError(e?.message || "Failed to fetch redemptions.");
    }
  }
  function edit(o) {
    setFormError("");
    setForm({
      ...blank,
      ...o,
      discount_percent: o.discount_percent,
      minimum_subtotal: o.minimum_subtotal,
      max_discount: o.max_discount || "",
      max_uses: o.max_uses || "",
      per_customer_limit: o.per_customer_limit || "",
      starts_at: localDateInput(o.starts_at),
      ends_at: localDateInput(o.ends_at),
    });
  }
  return (
    <ManagerLayout title="Offers">
      <section className="offers-page">
        <div className="offers-heading">
          <div>
            <span>GROW REPEAT VISITS</span>
            <h2>Offers & coupons</h2>
            <p>
              Each item receives its best eligible offer automatically. Create
              coupon codes for promotions. Offers never stack on the same item.
            </p>
          </div>
          <button
            onClick={() => {
              setFormError("");
              setForm({ ...blank });
            }}
          >
            <Plus size={17} /> Create offer
          </button>
          <button
            onClick={() => {
              setFormError("");
              setForm({ ...blank, application_mode: "COUPON" });
            }}
          >
            <Tag size={17} /> Create coupon
          </button>
        </div>
        {error && (
          <p role="alert" className="offer-alert">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="offer-notice">
            {notice}
          </p>
        )}
        <div className="offers-toolbar">
          <label>
            <Search size={16} />
            <input
              placeholder="Search title or code"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="ALL">All statuses</option>
            {["ACTIVE", "SCHEDULED", "EXPIRED", "EXHAUSTED", "INACTIVE"].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
          <select
            aria-label="Filter discount type"
            value={discountFilter}
            onChange={(e) => {
              setDiscountFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="ALL">All discount types</option>
            <option value="PERCENTAGE">Percentage</option>
            <option value="FIXED">Fixed</option>
          </select>
          <select
            aria-label="Filter applicability"
            value={scopeFilter}
            onChange={(e) => {
              setScopeFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="ALL">All scopes</option>
            <option value="RESTAURANT">Restaurant</option>
            <option value="ITEMS">Items</option>
            <option value="CATEGORIES">Categories</option>
          </select>
          <input
            aria-label="Valid from"
            type="date"
            value={validFrom}
            onChange={(e) => {
              setValidFrom(e.target.value);
              setPage(0);
            }}
          />
          <input
            aria-label="Valid to"
            type="date"
            value={validTo}
            onChange={(e) => {
              setValidTo(e.target.value);
              setPage(0);
            }}
          />
          <select
            aria-label="Sort offers"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(0);
            }}
          >
            <option value="created_at">Creation date</option>
            <option value="discount_value">Discount value</option>
            <option value="starts_at">Start date</option>
            <option value="ends_at">Expiry date</option>
          </select>
          <button onClick={load} aria-label="Refresh">
            <RefreshCw size={16} />
          </button>
        </div>
        {refreshing && <RefreshIndicator active />}
        {initialLoading ? (
          <LoadingState variant="list" label="Loading offers…" />
        ) : filtered.length === 0 ? (
          <div className="offers-empty">
            <Tag />
            <h3>No offers found</h3>
            <p>Create an offer to give customers a reason to come back.</p>
          </div>
        ) : (
          <div className="offers-table-wrap">
            <table className="offers-table">
              <thead>
                <tr>
                  <th>Offer</th>
                  <th>Discount</th>
                  <th>Applies to</th>
                  <th>Redemptions</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <b>{o.title}</b>
                      <small>
                        {o.application_mode === "COUPON"
                          ? `Coupon · ${o.code}`
                          : "Automatic offer"}{" "}
                        · {o.description}
                      </small>
                    </td>
                    <td>
                      {o.discount_type === "PERCENTAGE"
                        ? `${o.discount_percent}%${o.max_discount ? ` up to ${money(o.max_discount)}` : ""}`
                        : money(o.discount_percent)}
                      <small>Min. {money(o.minimum_subtotal)}</small>
                    </td>
                    <td>
                      {o.applicability === "ITEMS"
                        ? `${o.eligible_food_ids.length} selected items`
                        : o.applicability === "CATEGORIES"
                          ? `${o.eligible_category_ids.length} categories`
                          : "Entire order"}
                    </td>
                    <td>
                      {o.uses}
                      {o.max_uses ? ` / ${o.max_uses}` : " / ∞"}
                    </td>
                    <td>
                      <span
                        className={`offer-status ${o.status.toLowerCase()}`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="offer-actions-trigger"
                        aria-label={`Actions for ${o.title}`}
                        aria-expanded={actionMenu?.offer.id === o.id}
                        aria-controls={
                          actionMenu?.offer.id === o.id
                            ? "offer-actions-dropdown"
                            : undefined
                        }
                        onClick={(event) => openActions(event, o)}
                      >
                        <MoreVertical size={19} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && total > 20 && (
          <div className="offers-pagination">
            <span>
              {page * 20 + 1}–{Math.min((page + 1) * 20, total)} of {total}
            </span>
            <button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <button
              disabled={(page + 1) * 20 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
      {actionMenu &&
        createPortal(
          <div
            id="offer-actions-dropdown"
            className="offer-actions-dropdown"
            role="group"
            aria-label={`Actions for ${actionMenu.offer.title}`}
            ref={actionMenuRef}
            style={{
              top: actionMenu.top,
              left: actionMenu.left,
            }}
          >
            <button type="button" onClick={() => runAction(edit)}>
              Edit offer
            </button>

            <button type="button" onClick={() => runAction(showRedemptions)}>
              View history
            </button>

            <button type="button" onClick={() => runAction(toggle)}>
              {actionMenu.offer.is_active
                ? "Deactivate offer"
                : "Activate offer"}
            </button>
          </div>,
          document.body,
        )}
      {form && (
        <div
          className="offer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="offer-form-title"
        >
          <CustomForm className="offer-form" onSubmit={save}>
            <h2 id="offer-form-title">
              {form.id ? "Edit" : "Create"}{" "}
              {form.application_mode === "COUPON" ? "coupon" : "offer"}
            </h2>
            <div className="offer-form-grid">
              <label>
                Title
                <input
                  required
                  maxLength="120"
                  value={form.title}
                  onChange={(e) => update("title", e.target.value)}
                />
              </label>
              <label>
                Apply discount
                <select
                  value={form.application_mode || "AUTOMATIC"}
                  onChange={(e) => update("application_mode", e.target.value)}
                >
                  <option value="AUTOMATIC">Automatically at checkout</option>
                  <option value="COUPON">With a coupon code</option>
                </select>
              </label>
              {form.application_mode === "COUPON" && (
                <label>
                  Coupon code
                  <input
                    required
                    pattern="[A-Za-z0-9_-]{3,40}"
                    value={form.code}
                    onChange={(e) =>
                      update("code", e.target.value.toUpperCase())
                    }
                  />
                </label>
              )}
              <label>
                Description
                <input
                  value={form.description || ""}
                  onChange={(e) => update("description", e.target.value)}
                />
              </label>
              <label>
                Discount type
                <select
                  value={form.discount_type}
                  onChange={(e) => update("discount_type", e.target.value)}
                >
                  <option value="PERCENTAGE">Percentage</option>
                  <option value="FIXED">Fixed amount</option>
                </select>
              </label>
              <label>
                {form.discount_type === "PERCENTAGE"
                  ? "Discount (%)"
                  : "Discount amount (₹)"}
                <input
                  type="number"
                  min="0.01"
                  max={form.discount_type === "PERCENTAGE" ? "100" : undefined}
                  step="0.01"
                  required
                  value={form.discount_percent}
                  onChange={(e) => update("discount_percent", e.target.value)}
                />
              </label>
              <label>
                Minimum eligible subtotal (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.minimum_subtotal}
                  onChange={(e) => update("minimum_subtotal", e.target.value)}
                />
              </label>
              {form.discount_type === "PERCENTAGE" && (
                <label>
                  Maximum discount (₹)
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.max_discount}
                    onChange={(e) => update("max_discount", e.target.value)}
                  />
                </label>
              )}
              <label>
                Total redemptions
                <input
                  type="number"
                  min="1"
                  value={form.max_uses}
                  onChange={(e) => update("max_uses", e.target.value)}
                />
              </label>
              <label>
                Per customer limit
                <input
                  type="number"
                  min="1"
                  value={form.per_customer_limit}
                  onChange={(e) => update("per_customer_limit", e.target.value)}
                />
              </label>
              <label>
                Start date
                <CustomDatePicker
                  label="Choose offer start date"
                  value={form.starts_at}
                  minDate={localDateToday()}
                  required
                  onChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      starts_at: value,
                      ends_at:
                        current.ends_at && current.ends_at < value
                          ? ""
                          : current.ends_at,
                    }))
                  }
                />
              </label>
              <label>
                End date
                <CustomDatePicker
                  required
                  label="Choose offer end date"
                  value={form.ends_at}
                  minDate={form.starts_at || localDateToday()}
                  onChange={(value) => update("ends_at", value)}
                />
              </label>
              <label>
                Applicability
                <select
                  value={form.applicability}
                  onChange={(e) =>
                    setForm((current) => ({
                      ...current,
                      applicability: e.target.value,
                      eligible_food_ids: [],
                      eligible_category_ids: [],
                    }))
                  }
                >
                  <option value="RESTAURANT">Entire restaurant order</option>
                  <option value="ITEMS">Specific items</option>
                  <option value="CATEGORIES">Specific categories</option>
                </select>
              </label>
            </div>
            {form.applicability === "ITEMS" && (
              <fieldset>
                <legend>Eligible items</legend>
                {foods.map((food) => (
                  <label className="offer-check" key={food.id}>
                    <input
                      type="checkbox"
                      checked={form.eligible_food_ids?.includes(food.id)}
                      onChange={(e) =>
                        update(
                          "eligible_food_ids",
                          e.target.checked
                            ? [...form.eligible_food_ids, food.id]
                            : form.eligible_food_ids.filter(
                                (id) => id !== food.id,
                              ),
                        )
                      }
                    />
                    {food.name}
                    <small>{food.category_name}</small>
                  </label>
                ))}
              </fieldset>
            )}
            {form.applicability === "CATEGORIES" && (
              <fieldset>
                <legend>Eligible categories</legend>
                {form.application_mode !== "COUPON" && (
                  <p>
                    Each category can have one automatic offer on a given date.
                    Choose separate date ranges to schedule upcoming offers.
                  </p>
                )}
                {menu.map((c) => (
                  <label className="offer-check" key={c.id}>
                    <input
                      type="checkbox"
                      checked={form.eligible_category_ids?.includes(c.id)}
                      onChange={(e) =>
                        update(
                          "eligible_category_ids",
                          e.target.checked
                            ? [...form.eligible_category_ids, c.id]
                            : form.eligible_category_ids.filter(
                                (id) => id !== c.id,
                              ),
                        )
                      }
                    />
                    {c.name}
                  </label>
                ))}
              </fieldset>
            )}
            {formError && (
              <p
                className="offer-alert"
                role="alert"
                tabIndex={-1}
                ref={formErrorRef}
              >
                {formError}
              </p>
            )}
            <div className="offer-form-actions">
              <button type="button" onClick={() => setForm(null)}>
                Cancel
              </button>
              <button disabled={busy}>
                {busy
                  ? "Saving…"
                  : form.application_mode === "COUPON"
                    ? "Save coupon"
                    : "Save offer"}
              </button>
            </div>
          </CustomForm>
        </div>
      )}
      {redemptionView && (
        <div
          className="offer-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRedemptionView(null);
          }}
        >
          <section className="offer-form">
            <h2>Redemption history · {redemptionView.offer.title}</h2>
            {redemptionView.rows.length ? (
              <div className="offers-table-wrap">
                <table className="offers-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer ref</th>
                      <th>Discount</th>
                      <th>Status</th>
                      <th>Redeemed at</th>
                    </tr>
                  </thead>
                  <tbody>
                    {redemptionView.rows.map((r) => (
                      <tr key={r.id}>
                        <td>{r.order_id}</td>
                        <td>{r.customer_id || "Guest"}</td>
                        <td>{money(r.discount_amount)}</td>
                        <td>{r.status}</td>
                        <td>
                          {formatLocalDateTime(r.created_at, {
                            timeStyle: "medium",
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No redemptions yet.</p>
            )}
            <div className="offer-form-actions">
              <button type="button" onClick={() => setRedemptionView(null)}>
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </ManagerLayout>
  );
}
