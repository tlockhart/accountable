import { useState } from "react";
import type { DeleteImpact } from "../../../shared/api/types";
import { plural } from "../../../shared/lib/validation";
import { DeleteDialog } from "../../../shared/ui/DeleteDialog";
import { dealsApi } from "../api";

export function DealDeleteMessage({
  impact,
}: {
  impact: DeleteImpact["deal"];
}) {
  return (
    <p>
      Deleting {impact.name} also deletes its{" "}
      {plural(impact.activities_count, "activity", "activities")}.
    </p>
  );
}

type Props = { id: number; onClose: () => void; onDeleted?: () => void };

export function DeleteDealDialog({ id, onClose, onDeleted }: Props) {
  const impact = dealsApi.useImpact(id);
  const remove = dealsApi.useDelete();
  const [error, setError] = useState<string | null>(null);

  return (
    <DeleteDialog
      title="Delete deal"
      confirmLabel="Delete deal"
      impact={impact}
      message={(i) => <DealDeleteMessage impact={i} />}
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
