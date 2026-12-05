/** Landing-page section listing live and upcoming campaigns. */

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import useCampaigns from "../../hooks/useCampaigns.js";
import {
  campaignPhase,
  sortCampaignsForDisplay,
} from "../../lib/campaignCountdown.js";
import CampaignCard from "./CampaignCard.jsx";
import CampaignDetailsDialog from "./CampaignDetailsDialog.jsx";
import "../../assets/css/CampaignOffers.css";

const COLLAPSED_CARDS = 3;

/**
 * Pure view (no data fetching) so it can be rendered in tests: a hero for the
 * leading live campaign and compact cards for the rest. Renders nothing when
 * there are no campaigns, so the dashboard is never padded with empty UI.
 */
export function CampaignOffersView({
  campaigns,
  clockOffsetMs = 0,
  loading = false,
  error = null,
  onRetry,
  onPhaseChange,
  now = Date.now(),
}) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(null);
  if (loading)
    return (
      <section
        className="content-section campaign-section"
        aria-label="Offers"
        aria-busy="true"
      >
        <div className="campaign-skeleton" role="status">
          <span className="ux-sr-only">Loading offers…</span>
        </div>
      </section>
    );
  if (error)
    return (
      <section className="content-section campaign-section" aria-label="Offers">
        <p className="campaign-error" role="alert">
          {error.message || "Offers could not be loaded right now."}
          {onRetry && (
            <button type="button" onClick={() => onRetry()}>
              <RefreshCw size={13} aria-hidden="true" /> Try again
            </button>
          )}
        </p>
      </section>
    );
  // Order once per list (stable while the user reads); phases update per second inside cards.
  const ordered = sortCampaignsForDisplay(campaigns, now + clockOffsetMs);
  if (!ordered.length) return null;
  const [lead, ...rest] = ordered;
  const leadIsHero = campaignPhase(lead, now + clockOffsetMs) === "active";
  const cards = leadIsHero ? rest : ordered;
  const visible = expanded ? cards : cards.slice(0, COLLAPSED_CARDS);
  return (
    <section
      className="content-section campaign-section"
      id="offers"
      aria-labelledby="campaign-section-title"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">LIMITED-TIME OFFERS</span>
          <h2 id="campaign-section-title">Dine for less, while it lasts</h2>
        </div>
      </div>
      {leadIsHero && (
        <CampaignCard
          campaign={lead}
          clockOffsetMs={clockOffsetMs}
          variant="hero"
          onDetails={setSelected}
          onPhaseChange={onPhaseChange}
        />
      )}
      {visible.length > 0 && (
        <div className="campaign-grid">
          {visible.map((campaign) => (
            <CampaignCard
              key={campaign.id}
              campaign={campaign}
              clockOffsetMs={clockOffsetMs}
              onDetails={setSelected}
              onPhaseChange={onPhaseChange}
            />
          ))}
        </div>
      )}
      {cards.length > COLLAPSED_CARDS && (
        <button
          type="button"
          className="campaign-more"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? "Show fewer offers"
            : `Show all ${cards.length + (leadIsHero ? 1 : 0)} offers`}
        </button>
      )}
      {selected && (
        <CampaignDetailsDialog
          campaign={selected}
          clockOffsetMs={clockOffsetMs}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}

/** Customer dashboard section: fetches once, counts down client-side. */
export default function CampaignOffersSection({ restaurantId } = {}) {
  const { campaigns, clockOffsetMs, loading, error, refetch } = useCampaigns({
    restaurantId,
  });
  const resync = useRef(null);
  useEffect(() => () => window.clearTimeout(resync.current), []);
  // A campaign crossed a boundary on the client: re-sync statuses and the
  // clock with the server shortly after (debounced, at most one request).
  const onPhaseChange = useCallback(() => {
    window.clearTimeout(resync.current);
    resync.current = window.setTimeout(() => refetch(), 1500);
  }, [refetch]);
  return (
    <CampaignOffersView
      campaigns={campaigns}
      clockOffsetMs={clockOffsetMs}
      loading={loading}
      error={error}
      onRetry={refetch}
      onPhaseChange={onPhaseChange}
    />
  );
}
