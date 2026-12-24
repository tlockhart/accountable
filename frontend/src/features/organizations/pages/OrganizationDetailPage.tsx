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
import { Timeline } from "../../activities";
import { ContactForm } from "../../contacts";
import { CloseDate, DealForm } from "../../deals";
import { organizationsApi } from "../api";
import { DeleteOrganizationDialog } from "../components/DeleteOrganizationDialog";
import { OrganizationForm } from "../components/OrganizationForm";

export function OrganizationDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const organization = organizationsApi.useDetail(id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingContact, setAddingContact] = useState(false);
  const [addingDeal, setAddingDeal] = useState(false);

  if (organization.isError) {
    if (
      organization.error instanceof ApiError &&
      organization.error.status === 404
    ) {
      return (
        <NotFoundState
          what="organization"
          to="/organizations"
          back="Back to organizations"
        />
      );
    }
    return (
      <ErrorState
        message={organization.error.message}
        onRetry={() => organization.refetch()}
      />
    );
  }
  if (!organization.data) return <LoadingState />;
  const o = organization.data;
  const self = { id: o.id, name: o.name };

  return (
    <>
      <div className="page-head">
        <h1>{o.name}</h1>
        <div className="head-actions">
          <button
            type="button"
            className="btn"
            onClick={() => setAddingContact(true)}
          >
            Add contact
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setAddingDeal(true)}
          >
            Add deal
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => setEditing(true)}
          >
            Edit organization
          </button>
          <button
            type="button"
            className="btn ghost danger"
            onClick={() => setDeleting(true)}
          >
            Delete organization
          </button>
        </div>
      </div>
      <div className="detail-grid">
        <div className="stack">
          <section className="panel" aria-label="Organization details">
            <h2>Details</h2>
            <dl className="facts">
              <dt>Website</dt>
              <dd>
                {o.website ? (
                  <a href={o.website} target="_blank" rel="noreferrer">
                    {o.website}
                  </a>
                ) : (
                  "Not set"
                )}
              </dd>
              <dt>Industry</dt>
              <dd>{o.industry || "Not set"}</dd>
              <dt>Notes</dt>
              <dd>{o.notes || "None"}</dd>
            </dl>
          </section>
          <section className="panel" aria-label="Contacts">
            <h2>Contacts</h2>
            {o.contacts.length === 0 ? (
              <EmptyState>
                No contacts yet. Use Add contact to create one.
              </EmptyState>
            ) : (
              <ul className="mini-list">
                {o.contacts.map((c) => (
                  <li key={c.id}>
                    <span>
                      <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                      {c.job_title && <> · {c.job_title}</>}
                    </span>
                    <StatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel" aria-label="Deals">
            <h2>Deals</h2>
            {o.deals.length === 0 ? (
              <EmptyState>No deals yet. Use Add deal to create one.</EmptyState>
            ) : (
              <ul className="mini-list">
                {o.deals.map((d) => (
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
          <Timeline key={id} kind="organizations" id={id} organizationId={id} />
        </section>
      </div>
      {editing && (
        <OrganizationForm organization={o} onClose={() => setEditing(false)} />
      )}
      {addingContact && (
        <ContactForm
          defaultOrganization={self}
          onClose={() => setAddingContact(false)}
        />
      )}
      {addingDeal && (
        <DealForm
          defaults={{ organization: self }}
          onClose={() => setAddingDeal(false)}
        />
      )}
      {deleting && (
        <DeleteOrganizationDialog
          id={id}
          onClose={() => setDeleting(false)}
          onDeleted={() => navigate("/organizations")}
        />
      )}
    </>
  );
}
