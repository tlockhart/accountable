import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="state" role="status">
      {label}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="state">{children}</div>;
}

export function ErrorState({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="state error" role="alert">
      {message || "Something went wrong."}
      {onRetry && (
        <button type="button" className="btn ghost" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function NotFoundState({
  what,
  to,
  back,
}: {
  what: string;
  to: string;
  back: string;
}) {
  return (
    <div className="state">
      We couldn't find that {what}. <Link to={to}>{back}</Link>.
    </div>
  );
}
