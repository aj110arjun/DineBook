/** Search icon that unrolls into a field; Enter submits, Escape or an empty blur rolls it back. */

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

export default function SearchUnroll({
  label = "Search",
  placeholder = "Search",
  onSubmit,
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const input = useRef(null);
  const toggle = useRef(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  function close({ refocus = false } = {}) {
    setOpen(false);
    setValue("");
    if (refocus) toggle.current?.focus();
  }

  return (
    <form
      role="search"
      className={`db-search-unroll${open ? " is-open" : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.(value.trim());
        close();
      }}
    >
      <label className="db-search-unroll__field">
        <span className="db-sr-only">{label}</span>
        <input
          ref={input}
          type="search"
          value={value}
          placeholder={placeholder}
          maxLength={100}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") close({ refocus: true });
          }}
          onBlur={(event) => {
            if (!value && event.relatedTarget !== toggle.current) close();
          }}
        />
      </label>
      <button
        ref={toggle}
        type="button"
        className="db-search-unroll__toggle"
        aria-label={open ? "Close search" : label}
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {open ? <X size={16} /> : <Search size={16} />}
      </button>
    </form>
  );
}
