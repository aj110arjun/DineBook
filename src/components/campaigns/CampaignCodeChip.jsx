/** Copy-to-clipboard chip for a campaign or coupon code. */

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

/** Show a code and copy it to the clipboard on click. */
export default function CampaignCodeChip({ code }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false); // Clipboard can be unavailable (permissions/insecure context); the code stays visible.
    }
  }

  return (
    <p className="campaign-code">
      <span>Use code</span>
      <code>{code}</code>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? `Code ${code} copied` : `Copy code ${code}`}
      >
        {copied ? (
          <Check size={14} aria-hidden="true" />
        ) : (
          <Copy size={14} aria-hidden="true" />
        )}
      </button>
      <span className="ux-sr-only" role="status">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </p>
  );
}
