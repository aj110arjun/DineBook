/**
 * Skeleton handoff: when a skeleton unmounts because content arrived, a copy of
 * it stays in place for a moment and dissolves over the real content, so the
 * swap reads as a crossfade instead of a jump.
 */

import { useLayoutEffect } from "react";
import { EASING, prefersReducedMotion } from "../lib/motion.js";

const HANDOFF_MS = 320;
// StrictMode remounts immediately in dev; only hand off skeletons that were really shown.
const MIN_VISIBLE_MS = 120;

export default function useSkeletonHandoff(ref) {
  useLayoutEffect(() => {
    const node = ref.current;
    const mountedAt = performance.now();
    return () => {
      if (
        !node?.isConnected ||
        performance.now() - mountedAt < MIN_VISIBLE_MS ||
        prefersReducedMotion()
      )
        return;
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (rect.bottom < 0 || rect.top > window.innerHeight) return;
      const ghost = node.cloneNode(true);
      if (typeof ghost.animate !== "function") return;
      ghost.removeAttribute("role");
      ghost.removeAttribute("aria-label");
      ghost.setAttribute("aria-hidden", "true");
      ghost.classList.add("db-skeleton-ghost");
      Object.assign(ghost.style, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      document.body.appendChild(ghost);
      const animation = ghost.animate(
        [
          { opacity: 1, filter: "blur(0)" },
          { opacity: 0, filter: "blur(3px)" },
        ],
        { duration: HANDOFF_MS, easing: EASING.out, fill: "forwards" },
      );
      animation.onfinish = () => ghost.remove();
      animation.oncancel = () => ghost.remove();
    };
  }, [ref]);
}
