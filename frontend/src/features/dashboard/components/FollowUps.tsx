import type { Dashboard } from "../../../shared/api/types";
import { FollowUpList } from "./FollowUpList";
import { Panel } from "./Panel";

export function FollowUps({ data }: { data?: Dashboard }) {
  const overdue = data?.follow_ups.overdue ?? [];
  const comingUp = data?.follow_ups.coming_up ?? [];
  const empty =
    data && overdue.length === 0 && comingUp.length === 0
      ? "No follow-ups due."
      : null;
  return (
    <Panel title="Follow-ups" loading={!data} empty={empty}>
      <FollowUpList
        title="Overdue"
        items={overdue}
        overdue
        empty="Nothing overdue."
      />
      <FollowUpList
        title="Coming up"
        items={comingUp}
        empty="Nothing coming up."
      />
    </Panel>
  );
}
