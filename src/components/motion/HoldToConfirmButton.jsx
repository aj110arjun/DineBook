/**
 * Press-and-hold button for destructive actions: a fill sweeps across while held
 * and the action runs only when it completes. Releasing early cancels.
 * Assistive-tech clicks (no pointer/key press) confirm directly, because the
 * button already sits inside a confirmation dialog.
 */

import { useEffect, useRef, useState } from "react";
import { HOLD_DURATION } from "../../lib/interactionMotion.js";

export default function HoldToConfirmButton({
  onConfirm,
  disabled = false,
  duration = HOLD_DURATION,
  className = "",
  holdingLabel = "Keep holding…",
  children,
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(null);
  const pressed = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  function start() {
    if (disabled || timer.current) return;
    pressed.current = true;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onConfirm?.();
    }, duration);
  }

  function stop() {
    clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  }

  const isHoldKey = (event) => event.key === " " || event.key === "Enter";

  return (
    <button
      type="button"
      className={`db-hold-button ${className}${holding ? " is-holding" : ""}`}
      style={{ "--db-hold-duration": `${duration}ms` }}
      disabled={disabled}
      aria-describedby="db-hold-hint"
      onPointerDown={(event) => {
        if (event.button === 0) start();
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (!isHoldKey(event)) return;
        event.preventDefault();
        if (!event.repeat) start();
      }}
      onKeyUp={(event) => {
        if (!isHoldKey(event)) return;
        event.preventDefault();
        stop();
      }}
      onClick={() => {
        // A real press is handled by the hold; only AT/virtual clicks get here unpressed.
        if (pressed.current) {
          pressed.current = false;
          return;
        }
        if (!disabled) onConfirm?.();
      }}
    >
      <span className="db-hold-button__fill" aria-hidden="true" />
      <span className="db-hold-button__label">
        {holding ? holdingLabel : children}
      </span>
      <span id="db-hold-hint" className="db-sr-only">
        Press and hold to confirm.
      </span>
    </button>
  );
}
