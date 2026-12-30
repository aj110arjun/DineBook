/**
 * Pure maths behind the interactive motion (drag tilt, elastic pull, simulated
 * progress). Kept DOM-free so it is testable from Node.
 */

/** Hold-to-confirm duration (ms) for destructive actions. */
export const HOLD_DURATION = 1200;

/**
 * Rubber-band resistance: the further you pull past an edge, the less it moves.
 * Returns the visual offset (same sign as `distance`), never more than `dimension`.
 */
export function rubberBand(distance, dimension, constant = 0.55) {
  const value = Number(distance);
  const size = Number(dimension);
  if (!Number.isFinite(value) || !Number.isFinite(size) || size <= 0) return 0;
  const magnitude = (1 - 1 / ((Math.abs(value) * constant) / size + 1)) * size;
  return Math.sign(value) * magnitude;
}

/** Tilt (degrees) for a drag moving at `velocity` px/ms, clamped to ±max. */
export function dragTilt(velocity, max = 4, gain = 6) {
  const value = Number(velocity);
  if (!Number.isFinite(value)) return 0;
  const tilt = Math.max(-max, Math.min(max, value * gain));
  return Math.round(tilt * 100) / 100 || 0;
}

/**
 * Progress (0..cap) for a wait of unknown length: fast at first, then slowing
 * so it never claims to be finished before the server answers.
 */
export function simulatedProgress(elapsedMs, { tau = 2500, cap = 0.92 } = {}) {
  const elapsed = Number(elapsedMs);
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;
  return cap * (1 - Math.exp(-elapsed / tau));
}
