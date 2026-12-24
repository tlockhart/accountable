import type {
  Activity,
  ActivityKind,
  Dashboard,
} from "../../../shared/api/types";
import { formatDateTime } from "../../../shared/lib/dates";
import { STAGE_LABEL } from "../../../shared/lib/stages";
import { relatedTo } from "./FollowUpList";
import { Panel } from "./Panel";

const KIND: Record<ActivityKind, { label: string; icon: string }> = {
  note: { label: "Note", icon: "✎" },
  call: { label: "Call", icon: "☎" },
  email: { label: "Email", icon: "✉" },
  stage_change: { label: "Stage change", icon: "➜" },
};

function text(a: Activity) {
  if (a.kind === "stage_change" && a.from_stage && a.to_stage) {
    return `Moved from ${STAGE_LABEL[a.from_stage]} to ${STAGE_LABEL[a.to_stage]}`;
  }
  return a.description;
}

export function RecentActivity({ data }: { data?: Dashboard }) {
  const items = data?.recent_activity ?? [];
  return (
    <Panel
      title="Recent activity"
      loading={!data}
      empty={data && items.length === 0 ? "No activity yet." : null}
    >
      <ul className="recent-list">
        {items.map((a) => (
          <li key={a.id}>
            <span className={`kind-icon kind-${a.kind}`} aria-hidden="true">
              {KIND[a.kind].icon}
            </span>
            <div className="recent-text">
              <span>
                <span className="kind-label">{KIND[a.kind].label}</span>{" "}
                {text(a)}
              </span>
              <span className="small muted">
                {relatedTo(a)}
                {relatedTo(a) && " · "}
                {formatDateTime(a.occurred_at)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
