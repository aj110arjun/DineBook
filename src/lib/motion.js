/**
 * DineBook motion system: one place for timing, easing and animation variants.
 *
 * No animation library is used. Variants are Web Animations API keyframes
 * (transform/opacity only), played by `playVariant`, and mirrored by the CSS
 * tokens and keyframes in `src/assets/css/motion.css`. Every entry point
 * honours `prefers-reduced-motion` and is a safe no-op on the server and in
 * environments without `element.animate`.
 */

/** Durations in ms (keep in sync with the --motion-* tokens in motion.css). */
export const DURATION = Object.freeze({
  micro: 150, // toggles, chips, badges
  card: 200, // buttons, cards, list items
  overlay: 240, // dropdowns, popovers, dialogs
  page: 220, // page and step transitions (same as PageTransition)
  number: 600, // value tweens
});

/** Standard easing curves for animations. */
export const EASING = Object.freeze({
  out: "cubic-bezier(0.2, 0.7, 0.3, 1)",
  in: "cubic-bezier(0.4, 0, 1, 1)",
  standard: "cubic-bezier(0.4, 0, 0.2, 1)",
});

/** Stagger: small steps, capped so long lists never wait on their animation. */
export const STAGGER = Object.freeze({ step: 40, maxItems: 12 });

/** Movement distance (px), smaller on narrow screens. */
export function motionDistance(viewportWidth) {
  const width = Number(viewportWidth);
  if (!Number.isFinite(width) || width <= 0) return 8;
  return width < 640 ? 4 : 8;
}

const fade = (from, to) => [{ opacity: from }, { opacity: to }];
const shift = (dy) => [
  { opacity: 0, transform: `translateY(${dy}px)` },
  { opacity: 1, transform: "translateY(0)" },
];

/**
 * Named variants: `{ keyframes(distance), duration, easing }`.
 * Only opacity and transform are animated (no layout work).
 */
export const variants = Object.freeze({
  fadeIn: {
    keyframes: () => fade(0, 1),
    duration: DURATION.card,
    easing: EASING.out,
  },
  fadeOut: {
    keyframes: () => fade(1, 0),
    duration: DURATION.micro,
    easing: EASING.in,
  },
  slideUp: {
    keyframes: (d) => shift(d),
    duration: DURATION.card,
    easing: EASING.out,
  },
  slideDown: {
    keyframes: (d) => shift(-d),
    duration: DURATION.card,
    easing: EASING.out,
  },
  scaleIn: {
    keyframes: () => [
      { opacity: 0, transform: "scale(0.96)" },
      { opacity: 1, transform: "scale(1)" },
    ],
    duration: DURATION.overlay,
    easing: EASING.out,
  },
  pageTransition: {
    keyframes: (d) => shift(d),
    duration: DURATION.page,
    easing: EASING.out,
  },
  staggerItem: {
    keyframes: (d) => shift(d),
    duration: DURATION.card,
    easing: EASING.out,
  },
  modalTransition: {
    keyframes: (d) => [
      {
        opacity: 0,
        transform: `translateY(${Math.round(d / 2)}px) scale(0.98)`,
      },
      { opacity: 1, transform: "none" },
    ],
    duration: DURATION.overlay,
    easing: EASING.out,
  },
  // A brief emphasis when a value or status changes; ends exactly where it started.
  statusChange: {
    keyframes: () => [
      { transform: "scale(1)" },
      { transform: "scale(1.06)" },
      { transform: "scale(1)" },
    ],
    duration: 320,
    easing: EASING.standard,
  },
});

/** Return true when the user prefers reduced motion. */
export function prefersReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function")
    return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Play a named variant on an element. Returns the Animation (callers cancel it
 * on cleanup) or null when motion is reduced or unsupported. Never awaited by
 * business logic: content is fully usable before, during and after.
 */
export function playVariant(element, name, { delay = 0, duration } = {}) {
  const variant = variants[name];
  if (!variant || !element || typeof element.animate !== "function")
    return null;
  if (prefersReducedMotion()) return null;
  const distance = motionDistance(
    typeof window === "undefined" ? 0 : window.innerWidth,
  );
  return element.animate(variant.keyframes(distance), {
    duration: duration ?? variant.duration,
    easing: variant.easing,
    delay,
    fill: "backwards",
  });
}

/** Delay for the n-th item of a staggered list, or null past the cap (no animation). */
export function staggerDelay(
  index,
  { step = STAGGER.step, maxItems = STAGGER.maxItems } = {},
) {
  const position = Number(index);
  if (!Number.isInteger(position) || position < 0 || position >= maxItems)
    return null;
  return position * step;
}

/** Smooth ease-out cubic used for number tweens (0 → 1). */
export function easeOutCubic(progress) {
  const t = Math.min(1, Math.max(0, Number(progress) || 0));
  return 1 - (1 - t) ** 3;
}

/**
 * Value at `progress` between two numbers. Rounds like the target so the tween
 * never shows more precision than the real value has.
 */
export function tweenValue(from, to, progress) {
  const start = Number(from);
  const end = Number(to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return to;
  if (progress >= 1) return end;
  const value = start + (end - start) * easeOutCubic(progress);
  const decimals = (String(end).split(".")[1] || "").length;
  const factor = 10 ** Math.min(decimals, 4);
  return Math.round(value * factor) / factor;
}
