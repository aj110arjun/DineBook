/** Helper that adds staggered entrance delays to list items. */

import { staggerDelay } from "../../lib/motion.js";

/**
 * Props for the n-th item of a staggered list (`.db-stagger-item` in
 * motion.css). Items past the cap get no animation at all, so long lists
 * appear immediately. The animation runs once when the item mounts; later
 * re-renders never replay it.
 */
export function staggerProps(index, className = "") {
  const delay = staggerDelay(index);
  if (delay === null) return className ? { className } : {};
  return {
    className: `${className} db-stagger-item`.trim(),
    style: { "--db-stagger-delay": `${delay}ms` },
  };
}
