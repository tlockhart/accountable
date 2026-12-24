import { useState } from "react";
import { Link } from "react-router-dom";
import type { Activity, ActivityKind } from "../../../shared/api/types";
import { formatDateTime } from "../../../shared/lib/dates";
import { STAGE_LABEL } from "../../../shared/lib/stages";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../../shared/ui/States";
import { Pager } from "../../../shared/ui/Pager";
import { useDeleteActivity, useTimeline, type TimelineKind } from "../api";
import "../activities.css";
import { ActivityDrawer } from "./ActivityDrawer";
import { FollowUpChip } from "./FollowUpChip";

const KIND_LABEL: Record<ActivityKind, string> = {
  note: "Note",
  call: "Call",
  email: "Email",
  stage_change: "Stage change",
};

const ICON_PATH: Record<ActivityKind, string> = {
  note: "M5 4h14v16H5zM8 9h8M8 13h8M8 17h5",
  call: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z",
  email: "M3 6h18v12H3zM3 7l9 7 9-7",
  stage_change: "M4 12h14M13 6l6 6-6 6",
};

export function ActivityIcon({ kind }: { kind: ActivityKind }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={KIND_LABEL[kind]}
    >
      <path d={ICON_PATH[kind]} />
    </svg>
  );
}

type Props = {
  kind: TimelineKind;
  id: number;
  /** Organization of the record, used to limit the contact choice when editing deal activity. */
  organizationId?: number | null;
};

export function Timeline({ kind, id, organizationId = null }: Props) {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const timeline = useTimeline(kind, id, page);
  const remove = useDeleteActivity();

  if (timeline.isError)
    return (
      <ErrorState
        message={timeline.error.message}
        onRetry={() => timeline.refetch()}
      />
    );
  if (!timeline.data) return <LoadingState label="Loading activity…" />;
  const { items, total, page_size } = timeline.data;

  return (
    <>
      {items.length === 0 ? (
        <EmptyState>
          No activity yet. Use Log activity to add the first entry.
        </EmptyState>
      ) : (
        <ul className="timeline" aria-label="Timeline">
          {items.map((a) => (
            <li key={a.id} className="timeline-entry">
              <span className="timeline-icon">
                <ActivityIcon kind={a.kind} />
              </span>
              <div className="timeline-body">
                <p>
                  {a.kind === "stage_change" && a.from_stage && a.to_stage
                    ? `Moved from ${STAGE_LABEL[a.from_stage]} to ${STAGE_LABEL[a.to_stage]}`
                    : a.description}
                </p>
                <div className="timeline-meta">
                  <time dateTime={a.occurred_at}>
                    {formatDateTime(a.occurred_at)}
                  </time>
                  {a.deal_id && (
                    <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>
                  )}
                  {a.contact_id && (
                    <Link to={`/contacts/${a.contact_id}`}>
                      {a.contact_name}
                    </Link>
                  )}
                  <FollowUpChip activity={a} />
                </div>
                {a.kind !== "stage_change" && (
                  <div className="timeline-actions">
                    <button
                      type="button"
                      className="btn link"
                      onClick={() => setEditing(a)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn link danger"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleting(a);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {total > page_size && (
        <Pager
          page={page}
          pageSize={page_size}
          total={total}
          onPage={setPage}
        />
      )}
      {editing && (
        <ActivityDrawer
          activity={editing}
          organizationId={organizationId}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete activity"
          confirmLabel="Delete activity"
          busy={remove.isPending}
          error={deleteError}
          onCancel={() => setDeleting(null)}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => setDeleting(null),
              onError: (e) => setDeleteError(e.message),
            })
          }
        >
          <p>This removes the entry from the timeline. It can't be undone.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
