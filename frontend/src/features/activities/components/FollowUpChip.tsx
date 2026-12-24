import type { Activity } from "../../../shared/api/types";
import { formatDate, isOverdue } from "../../../shared/lib/dates";
import "../activities.css";

export function FollowUpChip({
  activity,
}: {
  activity: Pick<Activity, "follow_up_on" | "follow_up_done">;
}) {
  if (!activity.follow_up_on) return null;
  if (activity.follow_up_done) return <span className="chip done">Done</span>;
  if (isOverdue(activity.follow_up_on, false)) {
    return (
      <span
        className="chip overdue"
        title={`Follow up was due ${formatDate(activity.follow_up_on)}`}
      >
        Overdue
      </span>
    );
  }
  return (
    <span className="chip">Follow up {formatDate(activity.follow_up_on)}</span>
  );
}
