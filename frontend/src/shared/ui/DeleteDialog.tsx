import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ConfirmDialog } from "./ConfirmDialog";
import { ErrorState, LoadingState } from "./States";

type DeleteDialogProps<I> = {
  title: string;
  impact: UseQueryResult<I>;
  /** What deleting does, from the counts the server sent. */
  message: (impact: I) => ReactNode;
  /** Return true when the delete isn't allowed; the dialog then only offers "Close". */
  blocked?: (impact: I) => boolean;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
  error?: string | null;
};

export function DeleteDialog<I>(props: DeleteDialogProps<I>) {
  const { impact } = props;
  if (impact.isError) {
    return (
      <ConfirmDialog title={props.title} onCancel={props.onClose}>
        <ErrorState
          message={impact.error.message}
          onRetry={() => impact.refetch()}
        />
      </ConfirmDialog>
    );
  }
  if (!impact.data) {
    return (
      <ConfirmDialog title={props.title} onCancel={props.onClose}>
        <LoadingState />
      </ConfirmDialog>
    );
  }
  const blocked = props.blocked?.(impact.data) ?? false;
  return (
    <ConfirmDialog
      title={props.title}
      confirmLabel={props.confirmLabel}
      onConfirm={blocked ? undefined : props.onConfirm}
      onCancel={props.onClose}
      busy={props.busy}
      error={props.error}
    >
      {props.message(impact.data)}
    </ConfirmDialog>
  );
}
