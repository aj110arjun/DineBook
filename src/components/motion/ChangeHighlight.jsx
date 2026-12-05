/** Wrapper that briefly highlights its content when a value changes. */

import { useEffect, useRef } from "react";
import { playVariant } from "../../lib/motion.js";

/**
 * Briefly emphasises its content when `value` changes (never on first render).
 * The content itself is the information; the motion only draws the eye.
 */
export default function ChangeHighlight({
  value,
  as: Element = "span",
  className = "",
  children,
  ...props
}) {
  const element = useRef(null);
  const previous = useRef(value);
  useEffect(() => {
    if (Object.is(previous.current, value)) return undefined;
    previous.current = value;
    const animation = playVariant(element.current, "statusChange");
    return () => animation?.cancel();
  }, [value]);
  return (
    <Element
      {...props}
      ref={element}
      className={`db-change-highlight ${className || "is-inline"}`.trim()}
    >
      {children}
    </Element>
  );
}
