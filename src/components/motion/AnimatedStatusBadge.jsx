/** Status badge that highlights when its value changes. */

import ChangeHighlight from "./ChangeHighlight.jsx";

/**
 * A status badge whose text always states the status; when the status changes
 * it emphasises the badge briefly and (optionally) announces the new label
 * politely. Motion is never the only signal of a change.
 */
export default function AnimatedStatusBadge({
  status,
  label,
  className = "",
  announce = false,
  children,
}) {
  return (
    <ChangeHighlight
      value={status}
      className={className}
      {...(announce ? { role: "status", "aria-live": "polite" } : {})}
    >
      {children ?? label ?? status}
    </ChangeHighlight>
  );
}
