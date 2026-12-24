import { Link } from "react-router-dom";
import type { DeleteImpact } from "../../../shared/api/types";
import { plural } from "../../../shared/lib/validation";

export function organizationBlocked(
  impact: DeleteImpact["organization"],
): boolean {
  return impact.blocked;
}

export function OrganizationDeleteMessage({
  impact,
}: {
  impact: DeleteImpact["organization"];
}) {
  if (impact.blocked) {
    return (
      <>
        <p>
          {impact.name} has {plural(impact.contacts_count, "contact")}. Move or
          delete them first.
        </p>
        <ul>
          {impact.contacts.map((c) => (
            <li key={c.id}>
              <Link to={`/contacts/${c.id}`}>{c.name}</Link>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <p>
      Deleting {impact.name} clears it from {plural(impact.deals_count, "deal")}
      . Nothing else is deleted.
    </p>
  );
}
