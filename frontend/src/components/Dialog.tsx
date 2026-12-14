import { useEffect } from "react";
import type { ReactNode } from "react";
import Icon from "./Icon";

// Confirmation / information dialog of the UI mock-up (Escape or the backdrop closes it).
export default function Dialog({ tone = "info", title, children, confirmLabel, confirmClass = "btn--primary",
  busy = false, onConfirm, onClose, cancelLabel = "Cancel", extra }: {
  tone?: "danger" | "warn" | "info";
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  confirmClass?: string;
  busy?: boolean;
  onConfirm?: () => void;
  onClose: () => void;
  cancelLabel?: string;
  extra?: ReactNode; // more buttons (e.g. "Unpublish instead")
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal__body">
          <span className={`modal__icon modal__icon--${tone}`}>
            <Icon name={tone === "danger" ? "trash" : tone === "warn" ? "alert" : "info"} />
          </span>
          <div>
            <h2 id="dialog-title">{title}</h2>
            <div className="modal__text">{children}</div>
          </div>
        </div>
        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy} autoFocus={!onConfirm}>
            {onConfirm ? cancelLabel : "Close"}
          </button>
          {extra}
          {onConfirm && confirmLabel && (
            <button type="button" className={`btn ${confirmClass}`} onClick={onConfirm} disabled={busy} autoFocus>
              {busy && <span className="spinner" />} {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
