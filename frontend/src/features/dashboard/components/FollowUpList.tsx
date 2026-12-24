import { Link } from "react-router-dom";
import type { Activity } from "../../../shared/api/types";
import { formatDate } from "../../../shared/lib/dates";
import { useMarkFollowUpDone } from "../api";

export function relatedTo(a: Activity) {
  const parts = [];
  if (a.deal_id && a.deal_name)
    parts.push(
      <Link key="deal" to={`/deals/${a.deal_id}`}>
        {a.deal_name}
      </Link>,
    );
  if (a.contact_id && a.contact_name)
    parts.push(
      <Link key="contact" to={`/contacts/${a.contact_id}`}>
        {a.contact_name}
      </Link>,
    );
  return parts.length === 0 ? null : (
    <span className="related">
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && ", "}
          {p}
        </span>
      ))}
    </span>
  );
}

type Props = {
  title: string;
  items: Activity[];
  overdue?: boolean;
  empty: string;
};

export function FollowUpList({ title, items, overdue = false, empty }: Props) {
  const done = useMarkFollowUpDone();
  return (
    <div className="followup-group">
      <h3 className={overdue ? "overdue-title" : undefined}>{title}</h3>
      {items.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <ul className="followup-list">
          {items.map((a) => (
            <li key={a.id}>
              <div className="followup-text">
                <span>{a.description}</span>
                <span className="small muted">{relatedTo(a)}</span>
              </div>
              <span
                className={`followup-due small${overdue ? " overdue-tag" : " muted"}`}
              >
                {overdue && <strong>Overdue · </strong>}
                {a.follow_up_on && formatDate(a.follow_up_on)}
              </span>
              <button
                type="button"
                className="btn ghost"
                aria-label={`Mark follow-up done: ${a.description}`}
                disabled={done.isPending && done.variables === a.id}
                onClick={() => done.mutate(a.id)}
              >
                Done
              </button>
            </li>
          ))}
        </ul>
      )}
      {done.isError && (
        <p className="error-text small" role="alert">
          Could not mark the follow-up done. Try again.
        </p>
      )}
    </div>
  );
}
