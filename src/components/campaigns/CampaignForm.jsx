/** Create and edit form for promotional campaigns, with a live card preview. */

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import {
  CAMPAIGN_TIMEZONE_LABEL,
  CAMPAIGN_TYPES,
  campaignFormPayload,
  campaignToForm,
  emptyCampaignForm,
  validateCampaignForm,
  wallTimeToIso,
} from "../../lib/campaignRequests.js";
import {
  removeCampaignBanner,
  saveCampaign,
  uploadCampaignBanner,
} from "../../features/shared/api/campaignManagementApi.js";
import CampaignCard from "./CampaignCard.jsx";

function Field({ label, error, hint, children, wide = false }) {
  const id = useId();
  return (
    <div className={`campaign-field${wide ? " is-wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        "aria-invalid": error ? "true" : undefined,
        "aria-describedby": error || hint ? `${id}-note` : undefined,
      })}
      {(error || hint) && (
        <small id={`${id}-note`} className={error ? "is-error" : ""}>
          {error || hint}
        </small>
      )}
    </div>
  );
}

/**
 * Create/edit dialog shared by the admin and manager portals. Admins choose the
 * audience (platform-wide or one restaurant); managers' campaigns are always
 * their own restaurant's — the backend enforces it either way.
 */
export default function CampaignForm({
  scope,
  campaign,
  restaurants = [],
  onClose,
  onSaved,
}) {
  const dialogRef = useRef(null);
  const isNew = !campaign?.id;
  const [form, setForm] = useState(() =>
    campaign?.id ? campaignToForm(campaign) : emptyCampaignForm(),
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [current, setCurrent] = useState(campaign || null);

  useEffect(() => {
    const dialog = dialogRef.current;
    // See CampaignDetailsDialog: closing in cleanup would trigger onClose.
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const update = (field) => (event) => {
    const value =
      event.target.type === "checkbox"
        ? event.target.checked
        : event.target.value;
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  async function submit(event) {
    event.preventDefault();
    const found = validateCampaignForm(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setMessage("Fix the highlighted fields.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const saved = await saveCampaign(
        scope,
        current?.id,
        campaignFormPayload(form, { scope, isNew: !current?.id }),
      );
      setCurrent(saved);
      onSaved?.(saved);
      setMessage(
        isNew && !current?.id
          ? "Campaign created. You can add a banner below."
          : "Changes saved.",
      );
    } catch (reason) {
      setMessage(reason.message);
    } finally {
      setSaving(false);
    }
  }

  async function changeBanner(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !current?.id) return;
    setSaving(true);
    setMessage("");
    try {
      const saved = await uploadCampaignBanner(scope, current.id, file);
      setCurrent(saved);
      onSaved?.(saved);
      setMessage("Banner updated.");
    } catch (reason) {
      setMessage(reason.message);
    } finally {
      setSaving(false);
    }
  }

  async function dropBanner() {
    setSaving(true);
    try {
      const saved = await removeCampaignBanner(scope, current.id);
      setCurrent(saved);
      onSaved?.(saved);
      setMessage("Banner removed.");
    } catch (reason) {
      setMessage(reason.message);
    } finally {
      setSaving(false);
    }
  }

  const hasDiscount = form.discount_type !== "NONE";
  const preview = {
    id: current?.id || "preview",
    title: form.title || "Campaign title",
    description: form.description,
    banner_image_url: current?.banner_image_url || null,
    discount_type: hasDiscount ? form.discount_type : null,
    discount_value: hasDiscount ? form.discount_value : null,
    max_discount: form.max_discount || null,
    minimum_booking_amount: form.minimum_booking_amount || 0,
    coupon_code: form.coupon_code.trim().toUpperCase() || null,
    starts_at: wallTimeToIso(form.starts_at),
    expires_at: wallTimeToIso(form.expires_at),
    status: form.is_active ? "ACTIVE" : "INACTIVE",
    is_global: scope === "admin" && !form.restaurant_id,
    restaurant_name:
      restaurants.find((item) => item.id === form.restaurant_id)?.name ||
      current?.restaurant_name ||
      null,
  };
  return (
    <dialog
      ref={dialogRef}
      className="campaign-form-dialog"
      aria-labelledby="campaign-form-title"
      onClose={onClose}
    >
      <form className="campaign-form" onSubmit={submit} noValidate>
        <header>
          <h2 id="campaign-form-title">
            {current?.id ? "Edit campaign" : "New campaign"}
          </h2>
          <button
            type="button"
            className="campaign-dialog-close"
            onClick={onClose}
            aria-label="Close campaign form"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="campaign-form-grid">
          <Field label="Title" error={errors.title} wide>
            {(props) => (
              <input
                {...props}
                value={form.title}
                onChange={update("title")}
                maxLength={120}
                required
              />
            )}
          </Field>
          <Field label="Description" wide>
            {(props) => (
              <textarea
                {...props}
                rows={2}
                value={form.description}
                onChange={update("description")}
                maxLength={2000}
              />
            )}
          </Field>
          <Field label="Campaign type">
            {(props) => (
              <select
                {...props}
                value={form.campaign_type}
                onChange={update("campaign_type")}
              >
                {CAMPAIGN_TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {scope === "admin" && (
            <Field
              label="Audience"
              hint={
                current?.redemptions
                  ? "Redeemed campaigns keep their audience."
                  : undefined
              }
            >
              {(props) => (
                <select
                  {...props}
                  value={form.restaurant_id}
                  onChange={update("restaurant_id")}
                  disabled={Boolean(current?.redemptions)}
                >
                  <option value="">All restaurants (platform-wide)</option>
                  {restaurants.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Field
            label="Starts"
            error={errors.starts_at}
            hint={CAMPAIGN_TIMEZONE_LABEL}
          >
            {(props) => (
              <input
                {...props}
                type="datetime-local"
                value={form.starts_at}
                onChange={update("starts_at")}
                required
              />
            )}
          </Field>
          <Field
            label="Ends"
            error={errors.expires_at}
            hint={CAMPAIGN_TIMEZONE_LABEL}
          >
            {(props) => (
              <input
                {...props}
                type="datetime-local"
                value={form.expires_at}
                onChange={update("expires_at")}
                required
              />
            )}
          </Field>
          <Field label="Discount on reservation fee">
            {(props) => (
              <select
                {...props}
                value={form.discount_type}
                onChange={update("discount_type")}
              >
                <option value="PERCENTAGE">Percentage</option>
                <option value="FIXED">Fixed amount (₹)</option>
                <option value="NONE">No discount (promotion only)</option>
              </select>
            )}
          </Field>
          {hasDiscount && (
            <Field label="Discount value" error={errors.discount_value}>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={form.discount_type === "PERCENTAGE" ? 100 : undefined}
                  inputMode="decimal"
                  value={form.discount_value}
                  onChange={update("discount_value")}
                />
              )}
            </Field>
          )}
          {hasDiscount && form.discount_type === "PERCENTAGE" && (
            <Field
              label="Maximum discount (₹)"
              error={errors.max_discount}
              hint="Optional cap"
            >
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={form.max_discount}
                  onChange={update("max_discount")}
                />
              )}
            </Field>
          )}
          {hasDiscount && (
            <Field
              label="Minimum booking amount (₹)"
              error={errors.minimum_booking_amount}
              hint="Optional"
            >
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.minimum_booking_amount}
                  onChange={update("minimum_booking_amount")}
                />
              )}
            </Field>
          )}
          <Field
            label="Campaign code"
            error={errors.coupon_code}
            hint="Optional. Customers enter it at checkout."
          >
            {(props) => (
              <input
                {...props}
                value={form.coupon_code}
                onChange={update("coupon_code")}
                maxLength={40}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </Field>
          {hasDiscount && (
            <Field
              label="Total redemptions"
              error={errors.max_redemptions}
              hint="Optional limit"
            >
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min="1"
                  step="1"
                  value={form.max_redemptions}
                  onChange={update("max_redemptions")}
                />
              )}
            </Field>
          )}
          {hasDiscount && (
            <Field
              label="Per customer"
              error={errors.per_customer_limit}
              hint="Optional limit"
            >
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min="1"
                  step="1"
                  value={form.per_customer_limit}
                  onChange={update("per_customer_limit")}
                />
              )}
            </Field>
          )}
          <Field label="Terms and conditions" wide>
            {(props) => (
              <textarea
                {...props}
                rows={3}
                value={form.terms_and_conditions}
                onChange={update("terms_and_conditions")}
                maxLength={5000}
              />
            )}
          </Field>
          <label className="campaign-toggle is-wide">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={update("is_active")}
            />
            <span>
              Active — visible to customers between the start and end times
            </span>
          </label>
        </div>

        <section className="campaign-banner-editor" aria-label="Banner">
          <strong>Banner image</strong>
          {current?.id ? (
            <div className="campaign-banner-actions">
              <label className="campaign-secondary">
                <ImagePlus size={15} aria-hidden="true" />
                {current.banner_image_url ? "Replace banner" : "Upload banner"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={changeBanner}
                  disabled={saving}
                  className="ux-sr-only"
                />
              </label>
              {current.banner_image_url && (
                <button
                  type="button"
                  className="campaign-secondary"
                  onClick={dropBanner}
                  disabled={saving}
                >
                  <Trash2 size={15} aria-hidden="true" /> Remove
                </button>
              )}
              <small>
                JPEG, PNG or WebP up to 5 MB. Wide images work best.
              </small>
            </div>
          ) : (
            <small>Save the campaign first, then add a banner.</small>
          )}
        </section>

        {preview.starts_at && preview.expires_at && (
          <section className="campaign-form-preview" aria-label="Preview">
            <strong>Customer preview</strong>
            <CampaignCard campaign={preview} variant="hero" />
          </section>
        )}

        <footer>
          <p role="status" aria-live="polite">
            {message}
          </p>
          <button
            type="button"
            className="campaign-secondary"
            onClick={onClose}
          >
            Close
          </button>
          <button type="submit" className="campaign-cta" disabled={saving}>
            {saving
              ? "Saving…"
              : current?.id
                ? "Save changes"
                : "Create campaign"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
