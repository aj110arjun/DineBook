/** Campaign selection and code entry inside the reservation checkout. */

import { useEffect, useRef, useState } from "react";
import { BadgePercent, Check, X } from "lucide-react";
import useCampaigns from "../../hooks/useCampaigns.js";
import { quoteCampaign } from "../../features/customer/api/campaignsApi.js";
import { isAbortError } from "../../lib/authApi.js";
import { discountHeadline } from "../../lib/campaignCountdown.js";
import "../../assets/css/CampaignOffers.css";

/**
 * Checkout widget: pick one of the restaurant's live campaigns or type a code.
 * Every choice is priced by POST /api/customer/campaigns/quote (server-side fee
 * and eligibility); the booking request re-validates it under row locks, so the
 * figure shown here is a preview, never an authorisation.
 */
export default function CampaignBookingOffer({
  restaurantId,
  tableIds,
  durationMinutes,
  initialCampaignId = null,
  onChange,
}) {
  const { campaigns } = useCampaigns({ restaurantId, status: "ACTIVE" });
  const discounted = campaigns.filter((campaign) => campaign.discount_type);
  const [selection, setSelection] = useState(
    initialCampaignId ? { campaignId: initialCampaignId } : null,
  );
  const [code, setCode] = useState("");
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const tableKey = (tableIds || []).join(",");

  // Re-quote whenever the selection or the priced booking (tables/duration) changes.
  useEffect(() => {
    if (!selection || !tableKey) {
      setQuote(null);
      onChangeRef.current?.(null);
      return undefined;
    }
    const controller = new AbortController();
    setBusy(true);
    setError("");
    quoteCampaign(
      {
        restaurantId,
        tableIds: tableKey.split(","),
        durationMinutes,
        campaignId: selection.campaignId,
        campaignCode: selection.campaignCode,
      },
      { signal: controller.signal },
    )
      .then((result) => {
        const applied = {
          ...result,
          campaignId: selection.campaignId || result.campaign?.id || null,
          campaignCode: selection.campaignCode || null,
        };
        setQuote(applied);
        onChangeRef.current?.(result.valid ? applied : null);
      })
      .catch((reason) => {
        if (isAbortError(reason)) return;
        setQuote(null);
        setError(reason.message);
        onChangeRef.current?.(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [selection, restaurantId, tableKey, durationMinutes]);

  function applyCode(event) {
    event.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setSelection({ campaignCode: trimmed });
  }

  function clear() {
    setSelection(null);
    setCode("");
    setError("");
  }

  const appliedTitle = quote?.campaign?.title;
  return (
    <section
      className="campaign-booking"
      aria-labelledby="campaign-booking-title"
    >
      <div className="campaign-booking-heading">
        <BadgePercent size={18} aria-hidden="true" />
        <h3 id="campaign-booking-title">Offers on your reservation fee</h3>
      </div>
      {discounted.length > 0 && (
        <div
          className="campaign-booking-options"
          role="group"
          aria-label="Available offers"
        >
          {discounted.map((campaign) => {
            const selected = quote?.valid && quote.campaign?.id === campaign.id;
            return (
              <button
                key={campaign.id}
                type="button"
                className={`campaign-booking-option${selected ? " selected" : ""}`}
                aria-pressed={selected}
                onClick={() =>
                  setSelection(
                    campaign.coupon_code
                      ? {
                          campaignId: campaign.id,
                          campaignCode: campaign.coupon_code,
                        }
                      : { campaignId: campaign.id },
                  )
                }
              >
                <strong>{discountHeadline(campaign)}</strong>
                <span>{campaign.title}</span>
              </button>
            );
          })}
        </div>
      )}
      <form className="campaign-booking-code" onSubmit={applyCode}>
        <label htmlFor="campaign-code-input">Campaign code</label>
        <input
          id="campaign-code-input"
          value={code}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. DIWALI20"
          onChange={(event) => setCode(event.target.value)}
        />
        <button type="submit" disabled={busy || !code.trim()}>
          Apply
        </button>
      </form>
      <div role="status" aria-live="polite" className="campaign-booking-status">
        {busy && <p>Checking offer…</p>}
        {!busy && quote?.valid && (
          <p className="is-success">
            <Check size={15} aria-hidden="true" />
            <span>
              {appliedTitle} applied — you save ₹
              {Number(quote.discount_amount).toFixed(2)}
            </span>
            <button type="button" onClick={clear} aria-label="Remove offer">
              <X size={14} aria-hidden="true" />
            </button>
          </p>
        )}
        {!busy && quote && !quote.valid && (
          <p className="is-error">{quote.reason}</p>
        )}
        {!busy && error && <p className="is-error">{error}</p>}
      </div>
    </section>
  );
}
