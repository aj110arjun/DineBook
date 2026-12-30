/**
 * Toggle squash: whenever a visible button switches between enabled and
 * disabled, it squashes and springs back, so the change of state is noticed.
 * One app-wide observer; uses the `scale` property so existing transforms stay.
 */

import { prefersReducedMotion } from "./motion.js";

// A busy table can toggle dozens of row buttons at once; only animate a few.
const MAX_PER_BATCH = 6;

const ENABLE = [
  { scale: "1 1" },
  { scale: "1.07 0.9" },
  { scale: "0.97 1.04" },
  { scale: "1 1" },
];
const DISABLE = [{ scale: "1 1" }, { scale: "1.04 0.9" }, { scale: "1 1" }];

export function installButtonSquash(root = document.body) {
  if (typeof MutationObserver === "undefined" || !root) return () => {};
  const observer = new MutationObserver((records) => {
    if (prefersReducedMotion()) return;
    let played = 0;
    for (const record of records) {
      const button = record.target;
      if (played >= MAX_PER_BATCH) break;
      if (button.tagName !== "BUTTON" || typeof button.animate !== "function")
        continue;
      if ((record.oldValue !== null) === button.disabled) continue;
      const rect = button.getBoundingClientRect();
      if (!rect.width || rect.bottom < 0 || rect.top > window.innerHeight)
        continue;
      button.animate(button.disabled ? DISABLE : ENABLE, {
        duration: button.disabled ? 260 : 420,
        easing: "cubic-bezier(0.3, 1.3, 0.5, 1)",
      });
      played += 1;
    }
  });
  observer.observe(root, {
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled"],
    attributeOldValue: true,
  });
  return () => observer.disconnect();
}
