import { useState } from "react";
import { Link } from "react-router-dom";
import type { Contact } from "../../../shared/api/types";
import { CONTACT_STATUSES, STATUS_LABEL } from "../../../shared/lib/stages";
import { StatusBadge } from "../../../shared/ui/Badges";
import { DataTable, type Column } from "../../../shared/ui/DataTable";
import { useTableState } from "../../../shared/ui/useTableState";
import { contactsApi } from "../api";
import { ContactForm } from "../components/ContactForm";
import { DeleteContactDialog } from "../components/DeleteContactDialog";

const columns: Column<Contact>[] = [
  {
    id: "name",
    header: "Name",
    sortKey: "name",
    cell: (c) => <Link to={`/contacts/${c.id}`}>{c.name}</Link>,
  },
  {
    id: "organization",
    header: "Organization",
    sortKey: "organization_name",
    cell: (c) => (
      <Link to={`/organizations/${c.organization_id}`}>
        {c.organization_name}
      </Link>
    ),
  },
  {
    id: "job_title",
    header: "Job title",
    sortKey: "job_title",
    cell: (c) => c.job_title ?? "",
  },
  {
    id: "email",
    header: "Email",
    sortKey: "email",
    cell: (c) => c.email ?? "",
  },
  {
    id: "phone",
    header: "Phone",
    sortKey: "phone",
    cell: (c) => c.phone ?? "",
  },
  {
    id: "status",
    header: "Status",
    sortKey: "status",
    cell: (c) => <StatusBadge status={c.status} />,
  },
];

export function ContactsPage() {
  const table = useTableState("name");
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const list = contactsApi.useList({
    q: table.q,
    sort: table.sort,
    order: table.order,
    page: table.page,
    status: table.filter,
  });

  return (
    <>
      <div className="page-head">
        <h1>Contacts</h1>
        <button type="button" className="btn" onClick={() => setEditing("new")}>
          Add contact
        </button>
      </div>
      <div className="toolbar">
        <input
          className="search"
          type="search"
          aria-label="Search contacts"
          placeholder="Search by name, email or organization"
          value={table.search}
          onChange={(e) => table.setSearch(e.target.value)}
        />
        <select
          aria-label="Filter by status"
          value={table.filter}
          onChange={(e) => table.setFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {CONTACT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      <DataTable
        label="Contacts"
        columns={columns}
        data={list.data?.items}
        total={list.data?.total ?? 0}
        page={table.page}
        pageSize={list.data?.page_size ?? 50}
        sort={table.sort}
        order={table.order}
        onSort={table.onSort}
        onPage={table.setPage}
        loading={list.isLoading}
        error={list.isError ? list.error.message : null}
        onRetry={() => list.refetch()}
        emptyText={
          table.q || table.filter
            ? "No contacts match those filters."
            : "No contacts yet. Add a contact."
        }
        rowKey={(c) => c.id}
        rowHref={(c) => `/contacts/${c.id}`}
        actions={(c) => (
          <>
            <button
              type="button"
              className="btn link"
              onClick={() => setEditing(c)}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn link danger"
              onClick={() => setDeleting(c.id)}
            >
              Delete
            </button>
          </>
        )}
      />
      {editing && (
        <ContactForm
          contact={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting !== null && (
        <DeleteContactDialog id={deleting} onClose={() => setDeleting(null)} />
      )}
    </>
  );
}
