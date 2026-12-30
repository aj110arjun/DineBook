/** Accessible confirmation dialog for destructive or important actions. */

import { useEffect, useRef, useState } from "react";
import useAnimatedDismiss from "../hooks/useAnimatedDismiss.js";
import HoldToConfirmButton from "./motion/HoldToConfirmButton.jsx";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";

const actionDefaults = {
  confirm: {
    title: "Confirm action",
    button: "Confirm",
    icon: AlertTriangle,
    tone: "danger",
    explanation: "Please confirm to continue.",
  },
  delete: {
    title: "Delete this item?",
    button: "Delete",
    icon: Trash2,
    tone: "danger",
    explanation:
      "This item will be moved out of active use. Related history will be preserved.",
  },
  remove: {
    title: "Remove this image?",
    button: "Remove image",
    icon: Trash2,
    tone: "danger",
    explanation: "This image will be removed from the item.",
  },
  deactivate: {
    title: "Deactivate this item?",
    button: "Deactivate",
    icon: Ban,
    tone: "danger",
    explanation: "This item will no longer be available in active workflows.",
  },
  suspend: {
    title: "Suspend this account?",
    button: "Suspend",
    icon: ShieldAlert,
    tone: "danger",
    explanation:
      "Access will be restricted according to the existing suspension rules.",
  },
  resume: {
    title: "Resume this account?",
    button: "Resume",
    icon: RotateCcw,
    tone: "success",
    explanation:
      "Access will be restored according to the existing account rules.",
  },
  approve: {
    title: "Approve this request?",
    button: "Approve",
    icon: CheckCircle2,
    tone: "success",
    explanation:
      "This request will be approved using the existing approval workflow.",
  },
  reject: {
    title: "Reject this request?",
    button: "Reject",
    icon: XCircle,
    tone: "danger",
    explanation:
      "This request will be rejected using the existing review workflow.",
  },
  cancel: {
    title: "Cancel this booking?",
    button: "Cancel booking",
    icon: XCircle,
    tone: "danger",
    explanation:
      "This booking will be cancelled according to the current cancellation and refund policy.",
  },
};

/** Ask the user to confirm an action on a named resource; returns focus when it closes. */
export default function ConfirmActionDialog({
  action = "delete",
  resourceType = "item",
  resourceName,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  busy = false,
  requireReason = false,
  showReason = requireReason,
  reasonLabel = "Reason",
  reason = "",
  onReasonChange,
  onConfirm,
  onCancel,
  holdToConfirm = action === "cancel",
}) {
  const config = actionDefaults[action] || actionDefaults.delete;
  const Icon = config.icon;
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const { closing, dismiss } = useAnimatedDismiss(onCancel);
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const busyRef = useRef(false);
  const previousFocus = useRef(null);
  const onCancelRef = useRef(dismiss);
  onCancelRef.current = dismiss;
  const isBusy = busy || submitting || closing;
  busyRef.current = isBusy;

  useEffect(() => {
    previousFocus.current = document.activeElement;
    cancelRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === "Escape" && !busyRef.current) onCancelRef.current?.();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll(
        "button:not(:disabled), textarea:not(:disabled), input:not(:disabled)",
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus.current?.focus?.();
    };
  }, []);

  async function confirm() {
    if (isBusy || (requireReason && !reason.trim())) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      await onConfirm?.(reason.trim());
    } catch (error) {
      setSubmitError(
        error?.message ||
          "This action couldn’t be completed. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={`action-confirm-backdrop${closing ? " is-closing" : ""}`}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) dismiss();
      }}
    >
      <section
        ref={dialogRef}
        className="action-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-busy={isBusy}
        aria-labelledby="action-confirm-title"
        aria-describedby="action-confirm-description"
      >
        <div className={`action-confirm-icon ${config.tone}`}>
          <Icon size={20} />
        </div>
        <h2 id="action-confirm-title">
          {title ||
            config.title.replace(
              /this (item|request|account|booking)/,
              `this ${resourceType}`,
            )}
        </h2>
        <p id="action-confirm-description">
          {description || (
            <>
              {config.explanation}{" "}
              {resourceName && (
                <>
                  <br />
                  <strong>{resourceName}</strong>
                </>
              )}
            </>
          )}
        </p>
        {showReason && (
          <label className="action-confirm-reason">
            {reasonLabel}
            <textarea
              value={reason}
              onChange={(event) => onReasonChange?.(event.target.value)}
              maxLength={500}
              required={requireReason}
            />
          </label>
        )}
        {submitError && (
          <p className="ux-dialog-error" role="alert">
            {submitError}
          </p>
        )}
        <div className="action-confirm-actions">
          <button
            type="button"
            ref={cancelRef}
            className="action-confirm-cancel"
            onClick={dismiss}
            disabled={isBusy}
          >
            {cancelLabel}
          </button>
          {holdToConfirm ? (
            <HoldToConfirmButton
              className={`action-confirm-submit ${config.tone}`}
              onConfirm={confirm}
              disabled={isBusy || (requireReason && !reason.trim())}
            >
              {isBusy
                ? "Processing…"
                : `Hold to ${(confirmLabel || config.button).toLowerCase()}`}
            </HoldToConfirmButton>
          ) : (
            <button
              type="button"
              className={`action-confirm-submit ${config.tone}`}
              onClick={confirm}
              disabled={isBusy || (requireReason && !reason.trim())}
            >
              {isBusy ? "Processing…" : confirmLabel || config.button}
            </button>
          )}
        </div>
        {holdToConfirm && !isBusy && (
          <p className="db-hold-hint" aria-hidden="true">
            Press and hold the button to confirm.
          </p>
        )}
      </section>
    </div>
  );
}
