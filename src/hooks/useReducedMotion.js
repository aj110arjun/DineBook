/** Hook that reports whether the user prefers reduced motion. */

import { useEffect, useState } from "react";
import { prefersReducedMotion } from "../lib/motion.js";

const QUERY = "(prefers-reduced-motion: reduce)";

/** Live `prefers-reduced-motion` value; updates when the OS setting changes. */
export default function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const media = window.matchMedia(QUERY);
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  return reduced;
}
