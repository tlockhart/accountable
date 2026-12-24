import type { Deal } from "../../../shared/api/types";
import { formatDate, isLate } from "../../../shared/lib/dates";
import { LateTag } from "../../../shared/ui/Badges";

/** A close date; late deals show it in Raspberry with the word "Late". */
export function CloseDate({
  deal,
}: {
  deal: Pick<Deal, "stage" | "close_date">;
}) {
  if (!deal.close_date) return null;
  const late = isLate(deal.stage, deal.close_date);
  return (
    <span className={late ? "late-text" : undefined}>
      {formatDate(deal.close_date)}
      {late && <LateTag />}
    </span>
  );
}
