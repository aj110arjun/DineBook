/** Hook that flags a value as recently changed so the UI can highlight it. */

import { useEffect, useRef, useState } from "react";

/**
 * True for `duration` ms after `value` changes in a way `shouldFlag(previous,
 * next)` accepts (never on first render). Drives short CSS feedback such as a
 * table that was just taken or a notification bell that just received news.
 * The timer is cleared on unmount and on every new change.
 */
export default function useChangeFlag(value, shouldFlag, duration = 1200) {
  const previous = useRef(value);
  const predicate = useRef(shouldFlag);
  predicate.current = shouldFlag;
  const [flagged, setFlagged] = useState(false);
  useEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (Object.is(before, value) || !predicate.current(before, value))
      return undefined;
    setFlagged(true);
    const timer = window.setTimeout(() => setFlagged(false), duration);
    return () => window.clearTimeout(timer);
  }, [value, duration]);
  return flagged;
}
