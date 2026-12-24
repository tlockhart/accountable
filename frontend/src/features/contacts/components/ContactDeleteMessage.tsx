import type { DeleteImpact } from "../../../shared/api/types";
import { plural } from "../../../shared/lib/validation";

export function ContactDeleteMessage({
  impact,
}: {
  impact: DeleteImpact["contact"];
}) {
  return (
    <>
      <p>
        Deleting {impact.name} clears them from{" "}
        {plural(impact.deals_count, "deal")}
        {impact.activities_cleared_count > 0 && (
          <>
            {" "}
            and{" "}
            {plural(impact.activities_cleared_count, "activity", "activities")}
          </>
        )}
        .
      </p>
      {impact.activities_deleted_count > 0 && (
        <p>
          It also deletes{" "}
          {plural(impact.activities_deleted_count, "activity", "activities")}{" "}
          that belong only to them.
        </p>
      )}
    </>
  );
}
