import { useState } from "react";
import { DeleteDialog } from "../../../shared/ui/DeleteDialog";
import { organizationsApi } from "../api";
import {
  OrganizationDeleteMessage,
  organizationBlocked,
} from "./OrganizationDeleteMessage";

type Props = { id: number; onClose: () => void; onDeleted?: () => void };

export function DeleteOrganizationDialog({ id, onClose, onDeleted }: Props) {
  const impact = organizationsApi.useImpact(id);
  const remove = organizationsApi.useDelete();
  const [error, setError] = useState<string | null>(null);

  return (
    <DeleteDialog
      title="Delete organization"
      confirmLabel="Delete organization"
      impact={impact}
      blocked={organizationBlocked}
      message={(i) => <OrganizationDeleteMessage impact={i} />}
      busy={remove.isPending}
      error={error}
      onClose={onClose}
      onConfirm={() =>
        remove.mutate(id, {
          onSuccess: () => (onDeleted ?? onClose)(),
          onError: (e) => setError(e.message),
        })
      }
    />
  );
}
