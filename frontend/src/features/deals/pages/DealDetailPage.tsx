import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../../../shared/api/client";
import { formatMoney } from "../../../shared/lib/money";
import { StageBadge } from "../../../shared/ui/Badges";
import {
  ErrorState,
  LoadingState,
  NotFoundState,
} from "../../../shared/ui/States";
import { ActivityDrawer, Timeline } from "../../activities";
import { dealsApi } from "../api";
import { CloseDate } from "../components/CloseDate";
import { DealForm } from "../components/DealForm";
import { DeleteDealDialog } from "../components/DeleteDealDialog";

export function DealDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const deal = dealsApi.useDetail(id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [logging, setLogging] = useState(false);

  if (deal.isError) {
    if (deal.error instanceof ApiError && deal.error.status === 404) {
      return <NotFoundState what="deal" to="/deals" back="Back to deals" />;
    }
    return (
      <ErrorState message={deal.error.message} onRetry={() => deal.refetch()} />
    );
  }
  if (!deal.data) return <LoadingState />;
  const d = deal.data;

  return (
    <>
      <div className="page-head">
        <h1>{d.name}</h1>
        <div className="head-actions">
          <button
            type="button"
            className="btn"
            onClick={() => setLogging(true)}
          >
            Log activity
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => setEditing(true)}
          >
            Edit deal
          </button>
          <button
            type="button"
            className="btn ghost danger"
            onClick={() => setDeleting(true)}
          >
            Delete deal
          </button>
        </div>
      </div>
      <div className="detail-grid">
        <section className="panel" aria-label="Deal details">
          <h2>Details</h2>
          <dl className="facts">
            <dt>Stage</dt>
            <dd>
              <StageBadge stage={d.stage} />
            </dd>
            <dt>Value</dt>
            <dd>{formatMoney(d.value_cents)}</dd>
            <dt>Probability</dt>
            <dd>{d.probability}%</dd>
            <dt>Expected revenue</dt>
            <dd>{formatMoney(d.expected_revenue_cents)}</dd>
            <dt>Close date</dt>
            <dd>{d.close_date ? <CloseDate deal={d} /> : "Not set"}</dd>
            <dt>Organization</dt>
            <dd>
              {d.organization_id ? (
                <Link to={`/organizations/${d.organization_id}`}>
                  {d.organization_name}
                </Link>
              ) : (
                "None"
              )}
            </dd>
            <dt>Contact</dt>
            <dd>
              {d.contact_id ? (
                <Link to={`/contacts/${d.contact_id}`}>{d.contact_name}</Link>
              ) : (
                "None"
              )}
            </dd>
          </dl>
        </section>
        <section className="panel" aria-label="Timeline">
          <h2>Timeline</h2>
          <Timeline
            key={id}
            kind="deals"
            id={id}
            organizationId={d.organization_id}
          />
        </section>
      </div>
      {editing && <DealForm deal={d} onClose={() => setEditing(false)} />}
      {logging && <ActivityDrawer deal={d} onClose={() => setLogging(false)} />}
      {deleting && (
        <DeleteDealDialog
          id={id}
          onClose={() => setDeleting(false)}
          onDeleted={() => navigate("/deals")}
        />
      )}
    </>
  );
}
