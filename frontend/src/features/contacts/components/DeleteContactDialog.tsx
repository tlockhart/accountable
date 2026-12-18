import { useState } from "react";
import { DeleteDialog } from "../../../shared/ui/DeleteDialog";
import { contactsApi } from "../api";
import { ContactDeleteMessage } from "./ContactDeleteMessage";

type Props = { id: number; onClose: () => void; onDeleted?: () => void };

export function DeleteContactDialog({ id, onClose, onDeleted }: Props) {
  const impact = contactsApi.useImpact(id);
  const remove = contactsApi.useDelete();
  const [error, setError] = useState<string | null>(null);

  return (
    <DeleteDialog
      title="Delete contact"
      confirmLabel="Delete contact"
      impact={impact}
      message={(i) => <ContactDeleteMessage impact={i} />}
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
