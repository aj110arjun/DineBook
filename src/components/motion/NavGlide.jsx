/**
 * Gliding active-tab indicator. Place it as a child of a nav: when the
 * `[aria-current="page"]` link changes, a pill in the active link's own colour
 * glides from the old link to the new one, then hands back to the real style.
 */

import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "../../lib/motion.js";

const GLIDE_MS = 340;

export default function NavGlide({ activeKey }) {
  const ref = useRef(null);
  const previous = useRef(null);

  useLayoutEffect(() => {
    const glide = ref.current;
    const host = glide?.parentElement;
    if (!host) return undefined;
    host.classList.add("db-glide-host");
    const active = host.querySelector('[aria-current="page"]');
    const from = previous.current;
    previous.current = active;
    if (
      !active ||
      !from ||
      from === active ||
      !from.isConnected ||
      typeof glide.animate !== "function" ||
      prefersReducedMotion()
    )
      return undefined;

    const hostRect = host.getBoundingClientRect();
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return {
        transform: `translate(${rect.left - hostRect.left + host.scrollLeft}px, ${rect.top - hostRect.top + host.scrollTop}px)`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      };
    };
    const style = getComputedStyle(active);
    glide.style.background = style.backgroundColor;
    glide.style.borderRadius = style.borderRadius;
    host.classList.add("is-gliding");
    const animation = glide.animate(
      [
        { ...box(from), opacity: 1 },
        { ...box(active), opacity: 1 },
      ],
      { duration: GLIDE_MS, easing: "cubic-bezier(0.3, 1.25, 0.5, 1)" },
    );
    const finish = () => host.classList.remove("is-gliding");
    animation.onfinish = finish;
    return () => {
      animation.cancel();
      finish();
    };
  }, [activeKey]);

  return <span ref={ref} className="db-glide" aria-hidden="true" />;
}
