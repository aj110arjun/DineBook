/** Dialog with a campaign's full details and terms. */

import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import useServerNow from "../../hooks/useServerNow.js";
import {
  campaignExploreHref,
  campaignPhase,
  discountConditions,
  discountHeadline,
} from "../../lib/campaignCountdown.js";
import { CAMPAIGN_TIMEZONE } from "../../lib/campaignRequests.js";
import CampaignCountdown from "./CampaignCountdown.jsx";
import CampaignCodeChip from "./CampaignCodeChip.jsx";

const validity = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: CAMPAIGN_TIMEZONE,
  }).format(new Date(value));

/** Native modal dialog: focus is trapped and Escape closes it. */
export default function CampaignDetailsDialog({
  campaign,
  clockOffsetMs = 0,
  onClose,
}) {
  const dialogRef = useRef(null);
  const serverNow = useServerNow(clockOffsetMs);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !campaign) return undefined;
    // No close() in cleanup: it fires the "close" event (→ onClose), which under
    // StrictMode's mount/unmount/mount would dismiss the dialog at once. Removing
    // the element on unmount takes it out of the top layer anyway.
    if (!dialog.open) dialog.showModal();
    return undefined;
  }, [campaign]);

  if (!campaign) return null;
  const phase = campaignPhase(campaign, serverNow);
  const headline = discountHeadline(campaign);
  return (
    <dialog
      ref={dialogRef}
      className="campaign-dialog"
      aria-labelledby="campaign-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="campaign-dialog-panel" data-phase={phase}>
        <header>
          <h2 id="campaign-dialog-title">{campaign.title}</h2>
          <button
            type="button"
            className="campaign-dialog-close"
            onClick={onClose}
            aria-label="Close offer details"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {campaign.description && <p>{campaign.description}</p>}
        {headline && (
          <p className="campaign-card-discount">
            <strong>{headline}</strong>
            <span>{discountConditions(campaign)}</span>
          </p>
        )}
        <CampaignCountdown campaign={campaign} serverNow={serverNow} />
        <dl className="campaign-dialog-facts">
          <div>
            <dt>Valid from</dt>
            <dd>{validity(campaign.starts_at)} IST</dd>
          </div>
          <div>
            <dt>Valid until</dt>
            <dd>{validity(campaign.expires_at)} IST</dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>
              {campaign.is_global
                ? "All DineBook restaurants"
                : campaign.restaurant_name || "Selected restaurant"}
            </dd>
          </div>
        </dl>
        {campaign.coupon_code && phase !== "expired" && (
          <CampaignCodeChip code={campaign.coupon_code} />
        )}
        {campaign.terms_and_conditions && (
          <section className="campaign-terms" aria-label="Terms and conditions">
            <h3>Terms &amp; conditions</h3>
            <p>{campaign.terms_and_conditions}</p>
          </section>
        )}
        <footer>
          {phase === "active" && (
            <Link className="campaign-cta" to={campaignExploreHref(campaign)}>
              Explore offer
            </Link>
          )}
          <button
            type="button"
            className="campaign-secondary"
            onClick={onClose}
          >
            Close
          </button>
        </footer>
      </div>
    </dialog>
  );
}
