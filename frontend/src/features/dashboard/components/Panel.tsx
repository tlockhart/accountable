import type { ReactNode } from "react";
import { EmptyState, LoadingState } from "../../../shared/ui/States";
import "../dashboard.css";

type Props = {
  title: string;
  className?: string;
  loading: boolean;
  /** Message shown instead of the content when there is nothing to show. */
  empty?: string | null;
  children: ReactNode;
};

export function Panel({
  title,
  className = "",
  loading,
  empty,
  children,
}: Props) {
  return (
    <section className={`panel dash-panel ${className}`} aria-label={title}>
      <h2>{title}</h2>
      {loading ? (
        <LoadingState />
      ) : empty ? (
        <EmptyState>{empty}</EmptyState>
      ) : (
        children
      )}
    </section>
  );
}
