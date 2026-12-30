/**
 * Horizontal strips: mouse drag-to-scroll with a velocity tilt on the items,
 * and an elastic pull past either edge (mouse and touch) that springs back.
 * Items read `--drag-tilt` / `--elastic-offset` (see interactions.css).
 * `attachKey` re-attaches when a conditionally rendered strip mounts later.
 */

import { useEffect } from "react";
import { prefersReducedMotion } from "../lib/motion.js";
import { dragTilt, rubberBand } from "../lib/interactionMotion.js";

const DRAG_THRESHOLD = 5;

export default function useDragScroll(ref, attachKey) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    el.classList.add("db-drag-scroll");
    let drag = null;
    let suppressClick = false;
    let touch = null;

    const setMotion = (tilt, offset) => {
      const reduced = prefersReducedMotion();
      el.style.setProperty("--drag-tilt", `${reduced ? 0 : tilt}deg`);
      el.style.setProperty("--elastic-offset", `${reduced ? 0 : offset}px`);
    };
    const maxScroll = () => el.scrollWidth - el.clientWidth;
    const release = () => {
      el.classList.remove("is-dragging", "is-pulling");
      setMotion(0, 0);
    };

    function onPointerDown(event) {
      if (event.pointerType === "touch" || event.button !== 0) return;
      drag = {
        x: event.clientX,
        scroll: el.scrollLeft,
        lastX: event.clientX,
        lastT: event.timeStamp,
        moved: false,
        id: event.pointerId,
      };
    }
    function onPointerMove(event) {
      if (!drag) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        drag.moved = true;
        el.setPointerCapture?.(drag.id);
        el.classList.add("is-dragging");
      }
      const target = drag.scroll - dx;
      const clamped = Math.min(maxScroll(), Math.max(0, target));
      el.scrollLeft = clamped;
      const velocity =
        (event.clientX - drag.lastX) /
        Math.max(1, event.timeStamp - drag.lastT);
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
      setMotion(
        dragTilt(velocity),
        -rubberBand(target - clamped, el.clientWidth),
      );
    }
    function onPointerUp() {
      if (!drag) return;
      suppressClick = drag.moved;
      drag = null;
      release();
    }
    function onClick(event) {
      // A drag ending over a tile must not also select it.
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }
    function onTouchStart(event) {
      touch = { x: event.touches[0].clientX };
    }
    function onTouchMove(event) {
      if (!touch) return;
      const dx = event.touches[0].clientX - touch.x;
      const atStart = el.scrollLeft <= 0 && dx > 0;
      const atEnd = el.scrollLeft >= maxScroll() - 1 && dx < 0;
      if (!atStart && !atEnd) {
        touch.x = event.touches[0].clientX;
        if (el.classList.contains("is-pulling")) release();
        return;
      }
      el.classList.add("is-pulling");
      setMotion(0, rubberBand(dx, el.clientWidth));
    }
    function onTouchEnd() {
      touch = null;
      release();
    }

    const listeners = [
      ["pointerdown", onPointerDown],
      ["pointermove", onPointerMove],
      ["pointerup", onPointerUp],
      ["pointercancel", onPointerUp],
      ["click", onClick, true],
      ["touchstart", onTouchStart, { passive: true }],
      ["touchmove", onTouchMove, { passive: true }],
      ["touchend", onTouchEnd],
      ["touchcancel", onTouchEnd],
    ];
    for (const [type, handler, options] of listeners)
      el.addEventListener(type, handler, options);
    return () => {
      for (const [type, handler, options] of listeners)
        el.removeEventListener(type, handler, options);
    };
  }, [ref, attachKey]);
}
