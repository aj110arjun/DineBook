/**
 * Button that turns into a progress bar while `busy`: the fill eases towards
 * ~90% during the wait and completes when the request settles.
 */

import { useEffect, useRef, useState } from "react";
import { simulatedProgress } from "../../lib/interactionMotion.js";

const TICK_MS = 200;
const COMPLETE_MS = 450;

export default function ProgressButton({
  busy = false,
  className = "",
  children,
  ...props
}) {
  const [progress, setProgress] = useState(0);
  const [complete, setComplete] = useState(false);
  const wasBusy = useRef(false);

  useEffect(() => {
    if (busy) {
      wasBusy.current = true;
      setComplete(false);
      const started = Date.now();
      const tick = () =>
        setProgress(Math.max(0.06, simulatedProgress(Date.now() - started)));
      tick();
      const id = setInterval(tick, TICK_MS);
      return () => clearInterval(id);
    }
    if (!wasBusy.current) return undefined;
    wasBusy.current = false;
    setProgress(1);
    setComplete(true);
    const id = setTimeout(() => {
      setComplete(false);
      setProgress(0);
    }, COMPLETE_MS);
    return () => clearTimeout(id);
  }, [busy]);

  return (
    <button
      {...props}
      className={`db-progress-button ${className}${complete ? " is-complete" : ""}`}
      aria-busy={busy}
    >
      <span
        className="db-progress-button__fill"
        aria-hidden="true"
        style={{
          transform: `scaleX(${progress})`,
          opacity: progress > 0 && !complete ? 1 : 0,
        }}
      />
      <span className="db-progress-button__label">{children}</span>
    </button>
  );
}
