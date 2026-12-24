import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../../../shared/api/client";
import { formatMoney } from "../../../shared/lib/money";
import { StageBadge, StatusBadge } from "../../../shared/ui/Badges";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NotFoundState,
} from "../../../shared/ui/States";
import { ActivityDrawer, Timeline } from "../../activities";
import { CloseDate } from "../../deals";
import { contactsApi } from "../api";
import { ContactForm } from "../components/ContactForm";
import { DeleteContactDialog } from "../components/DeleteContactDialog";

export function ContactDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const contact = contactsApi.useDetail(id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [logging, setLogging] = useState(false);

  if (contact.isError) {
    if (contact.error instanceof ApiError && contact.error.status === 404) {
      return (
        <NotFoundState what="contact" to="/contacts" back="Back to contacts" />
      );
    }
    return (
      <ErrorState
        message={contact.error.message}
        onRetry={() => contact.refetch()}
      />
    );
  }
  if (!contact.data) return <LoadingState />;
  const c = contact.data;

  return (
    <>
      <div className="page-head">
        <h1>{c.name}</h1>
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
            Edit contact
          </button>
          <button
            type="button"
            className="btn ghost danger"
            onClick={() => setDeleting(true)}
          >
            Delete contact
          </button>
        </div>
      </div>
      <div className="detail-grid">
        <div className="stack">
          <section className="panel" aria-label="Contact details">
            <h2>Details</h2>
            <dl className="facts">
              <dt>Organization</dt>
              <dd>
                <Link to={`/organizations/${c.organization_id}`}>
                  {c.organization_name}
                </Link>
              </dd>
              <dt>Job title</dt>
              <dd>{c.job_title || "Not set"}</dd>
              <dt>Status</dt>
              <dd>
                <StatusBadge status={c.status} />
              </dd>
              <dt>Email</dt>
              <dd>
                {c.email ? (
                  <a href={`mailto:${c.email}`}>{c.email}</a>
                ) : (
                  "Not set"
                )}
              </dd>
              <dt>Phone</dt>
              <dd>{c.phone || "Not set"}</dd>
            </dl>
          </section>
          <section className="panel" aria-label="Deals">
            <h2>Deals</h2>
            {c.deals.length === 0 ? (
              <EmptyState>
                This contact isn't the main contact on any deal.
              </EmptyState>
            ) : (
              <ul className="mini-list">
                {c.deals.map((d) => (
                  <li key={d.id}>
                    <Link to={`/deals/${d.id}`}>{d.name}</Link>
                    <span>
                      <StageBadge stage={d.stage} />{" "}
                      {formatMoney(d.value_cents)} <CloseDate deal={d} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <section className="panel" aria-label="Timeline">
          <h2>Timeline</h2>
          <Timeline key={id} kind="contacts" id={id} />
        </section>
      </div>
      {editing && <ContactForm contact={c} onClose={() => setEditing(false)} />}
      {logging && (
        <ActivityDrawer contact={c} onClose={() => setLogging(false)} />
      )}
      {deleting && (
        <DeleteContactDialog
          id={id}
          onClose={() => setDeleting(false)}
          onDeleted={() => navigate("/contacts")}
        />
      )}
    </>
  );
}
