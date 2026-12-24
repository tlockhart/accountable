import { useEffect, useRef, type ReactNode } from "react";

type ConfirmDialogProps = {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  /** Leave out when the action is blocked; the dialog then only offers "Close". */
  onConfirm?: () => void;
  onCancel: () => void;
  busy?: boolean;
  error?: string | null;
};

export function ConfirmDialog({
  title,
  children,
  confirmLabel = "Delete",
  onConfirm,
  onCancel,
  busy,
  error,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);

  useEffect(() => {
    cancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      className="overlay dialog-overlay"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
        tabIndex={-1}
      >
        <h2>{title}</h2>
        <div>{children}</div>
        {error && <p className="form-error">{error}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onCancel}>
            {onConfirm ? "Cancel" : "Close"}
          </button>
          {onConfirm && (
            <button
              type="button"
              className="btn danger"
              onClick={onConfirm}
              disabled={busy}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
