/** Number that animates between values. */

import { useEffect, useRef, useState } from "react";
import {
  DURATION,
  prefersReducedMotion,
  tweenValue,
} from "../../lib/motion.js";

/**
 * A number that eases from its previous value to a new one.
 *
 * * The first render shows the real value at once (no count-up from zero, so a
 *   statistic is never shown with a value it never had while loading).
 * * Only later changes tween, and the last frame is always the exact value.
 * * Screen readers get the real formatted value; the moving digits are hidden.
 * * Non-numeric values (null, "—") are rendered as given, without animation.
 */
export default function AnimatedNumber({
  value,
  format = (number) => String(number),
  duration = DURATION.number,
  className,
}) {
  const numeric = typeof value === "number" && Number.isFinite(value);
  const [shown, setShown] = useState(value);
  const previous = useRef(value);
  const frame = useRef(0);

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    const animatable =
      numeric &&
      typeof from === "number" &&
      Number.isFinite(from) &&
      from !== value &&
      typeof window !== "undefined" &&
      typeof window.requestAnimationFrame === "function" &&
      !prefersReducedMotion();
    if (!animatable) {
      setShown(value);
      return undefined;
    }
    const started = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - started) / duration);
      setShown(tweenValue(from, value, progress));
      if (progress < 1) frame.current = window.requestAnimationFrame(tick);
    };
    frame.current = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame.current);
  }, [value, numeric, duration]);

  if (!numeric) return <span className={className}>{format(value)}</span>;
  const finalText = format(value);
  const shownText = format(shown);
  if (shownText === finalText)
    return <span className={className}>{finalText}</span>;
  return (
    <span className={className}>
      <span className="db-sr-only">{finalText}</span>
      <span aria-hidden="true" className="db-animated-number">
        {shownText}
      </span>
    </span>
  );
}
