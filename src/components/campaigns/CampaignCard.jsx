/** Card showing a campaign with its discount, code and live countdown. */

import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Info, MapPin, Sparkles } from "lucide-react";
import useServerNow from "../../hooks/useServerNow.js";
import {
  campaignExploreHref,
  campaignPhase,
  discountConditions,
  discountHeadline,
} from "../../lib/campaignCountdown.js";
import CampaignCountdown from "./CampaignCountdown.jsx";
import CampaignCodeChip from "./CampaignCodeChip.jsx";

const PHASE_BADGES = {
  active: "Live now",
  upcoming: "Coming soon",
  expired: "Ended",
  unknown: "Offer",
};

/**
 * One campaign, as the dashboard hero (`variant="hero"`) or a compact card.
 * Re-renders once per second via the shared clock; reports phase changes
 * (upcoming → active → expired) so the list can re-sync with the server.
 */
export default function CampaignCard({
  campaign,
  clockOffsetMs = 0,
  variant = "card",
  onDetails,
  onPhaseChange,
}) {
  const serverNow = useServerNow(clockOffsetMs);
  const phase = campaignPhase(campaign, serverNow);
  const previousPhase = useRef(phase);
  useEffect(() => {
    if (previousPhase.current !== phase) {
      previousPhase.current = phase;
      onPhaseChange?.(campaign.id, phase);
    }
  }, [campaign.id, onPhaseChange, phase]);

  const headline = discountHeadline(campaign);
  const conditions = discountConditions(campaign);
  const hero = variant === "hero";
  const headingId = `campaign-${campaign.id}-title`;
  const Heading = hero ? "h2" : "h3";
  return (
    <article
      className={`campaign-card campaign-card--${variant}`}
      data-phase={phase}
      aria-labelledby={headingId}
      style={
        campaign.banner_image_url
          ? { "--campaign-banner": `url("${campaign.banner_image_url}")` }
          : undefined
      }
    >
      <div className="campaign-card-body">
        <div className="campaign-card-meta">
          <span className={`campaign-phase campaign-phase--${phase}`}>
            {PHASE_BADGES[phase]}
          </span>
          <span className="campaign-audience">
            {campaign.is_global ? (
              <>
                <Sparkles size={12} aria-hidden="true" /> All restaurants
              </>
            ) : (
              <>
                <MapPin size={12} aria-hidden="true" />{" "}
                {campaign.restaurant_name || "Selected restaurant"}
              </>
            )}
          </span>
        </div>
        <Heading id={headingId} className="campaign-card-title">
          {campaign.title}
        </Heading>
        {campaign.description && (
          <p className="campaign-card-description">{campaign.description}</p>
        )}
        {headline && (
          <p className="campaign-card-discount">
            <strong>{headline}</strong>
            {conditions && <span>{conditions}</span>}
          </p>
        )}
        {campaign.coupon_code && phase !== "expired" && (
          <CampaignCodeChip code={campaign.coupon_code} />
        )}
      </div>
      <div className="campaign-card-aside">
        <CampaignCountdown
          campaign={campaign}
          serverNow={serverNow}
          compact={!hero}
        />
        <div className="campaign-card-actions">
          {phase === "active" ? (
            <Link
              className="campaign-cta"
              to={campaignExploreHref(campaign)}
              aria-describedby={headingId}
            >
              Explore offer <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ) : (
            <span className="campaign-cta is-disabled" aria-disabled="true">
              {phase === "upcoming" ? "Not started yet" : "Offer ended"}
            </span>
          )}
          {onDetails && (
            <button
              type="button"
              className="campaign-details-button"
              onClick={() => onDetails(campaign)}
              aria-describedby={headingId}
            >
              <Info size={14} aria-hidden="true" /> Details
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
