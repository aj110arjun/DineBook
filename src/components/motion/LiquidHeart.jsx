/** Heart icon that fills with a rising liquid wave when `filled`, and drains when cleared. */

import { useId } from "react";

// Same outline as lucide-react's Heart so it matches the rest of the UI.
const HEART =
  "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z";
// Two wavelengths wider than the icon so it can slide one wavelength (12) and loop.
const WAVE = "M0 3 Q3 1 6 3 T12 3 T18 3 T24 3 T30 3 T36 3 V26 H0 Z";

export default function LiquidHeart({ filled = false, size = 18 }) {
  const clipId = `db-heart-${useId().replace(/:/g, "")}`;
  return (
    <svg
      className={`db-liquid-heart${filled ? " is-filled" : ""}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={HEART} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <g className="db-liquid-heart__level">
          <path className="db-liquid-heart__wave" d={WAVE} />
        </g>
      </g>
      <path
        d={HEART}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
