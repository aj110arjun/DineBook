/**
 * One shared "second" clock for every countdown on the page.
 *
 * However many campaign cards are mounted, at most one timer exists. It is a
 * self-rescheduling timeout aligned to the next whole second (so a late tick
 * never accumulates drift), it stops when the last subscriber leaves, and it
 * pauses while the tab is hidden — browsers throttle background timers anyway.
 * When the tab becomes visible again subscribers are notified immediately, and
 * because countdowns are computed from absolute instants they jump straight to
 * the correct remaining time.
 */

export function createSecondClock({
  now = () => Date.now(),
  schedule = (callback, delay) => setTimeout(callback, delay),
  cancel = (handle) => clearTimeout(handle),
  documentRef = typeof document === "undefined" ? null : document,
} = {}) {
  const listeners = new Set();
  let handle = null;
  let current = now();

  const hidden = () => documentRef?.visibilityState === "hidden";

  function stop() {
    if (handle !== null) cancel(handle);
    handle = null;
  }

  function emit() {
    current = now();
    for (const listener of [...listeners]) listener(current);
  }

  function arm() {
    stop();
    if (!listeners.size || hidden()) return;
    // +5 ms lands just after the boundary, so the rendered second is the new one.
    handle = schedule(tick, 1000 - (now() % 1000) + 5);
  }

  function tick() {
    handle = null;
    emit();
    arm();
  }

  function onVisibilityChange() {
    if (hidden()) stop();
    else {
      emit();
      arm();
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        documentRef?.addEventListener?.("visibilitychange", onVisibilityChange);
        current = now();
        arm();
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          stop();
          documentRef?.removeEventListener?.(
            "visibilitychange",
            onVisibilityChange,
          );
        }
      };
    },
    /** Snapshot for useSyncExternalStore: stable between ticks. */
    getSnapshot: () => current,
    /** For tests and diagnostics. */
    get timerActive() {
      return handle !== null;
    },
    get subscriberCount() {
      return listeners.size;
    },
  };
}

/** Shared one-second clock for every campaign countdown. */
export const campaignClock = createSecondClock();
