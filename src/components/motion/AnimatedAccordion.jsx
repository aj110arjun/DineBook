/** Disclosure section with an animated height transition. */

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { playVariant } from "../../lib/motion.js";

/**
 * Disclosure section: a real button (aria-expanded/aria-controls) and a region
 * that slides in when opened. Content is unmounted when closed, so hidden
 * controls never receive keyboard focus.
 */
export default function AnimatedAccordion({
  title,
  defaultOpen = false,
  className = "",
  children,
}) {
  const [open, setOpen] = useState(defaultOpen);
  const region = useRef(null);
  const opened = useRef(false);
  const id = useId();
  useEffect(() => {
    if (!open) {
      opened.current = true;
      return undefined;
    }
    if (!opened.current) {
      opened.current = true;
      return undefined; // initially open: no entrance animation
    }
    const animation = playVariant(region.current, "slideDown");
    return () => animation?.cancel();
  }, [open]);
  return (
    <section
      className={`db-accordion ${open ? "is-open" : ""} ${className}`.trim()}
    >
      <button
        type="button"
        className="db-accordion__trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{title}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="db-accordion__icon"
        />
      </button>
      {open && (
        <div id={id} ref={region} className="db-accordion__region">
          {children}
        </div>
      )}
    </section>
  );
}
