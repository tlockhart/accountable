import { useState } from "react";
import { Link } from "react-router-dom";
import { formatMoney } from "../../../shared/lib/money";
import { DataTable, type Column } from "../../../shared/ui/DataTable";
import { useTableState } from "../../../shared/ui/useTableState";
import type { Organization } from "../../../shared/api/types";
import { organizationsApi } from "../api";
import { DeleteOrganizationDialog } from "../components/DeleteOrganizationDialog";
import { OrganizationForm } from "../components/OrganizationForm";

const columns: Column<Organization>[] = [
  {
    id: "name",
    header: "Name",
    sortKey: "name",
    cell: (o) => <Link to={`/organizations/${o.id}`}>{o.name}</Link>,
  },
  {
    id: "industry",
    header: "Industry",
    sortKey: "industry",
    cell: (o) => o.industry ?? "",
  },
  {
    id: "website",
    header: "Website",
    sortKey: "website",
    cell: (o) => o.website ?? "",
  },
  {
    id: "contacts",
    header: "Contacts",
    sortKey: "contacts_count",
    numeric: true,
    cell: (o) => o.contacts_count,
  },
  {
    id: "open_deals",
    header: "Open deals",
    sortKey: "open_deals_count",
    numeric: true,
    cell: (o) => o.open_deals_count,
  },
  {
    id: "open_value",
    header: "Open value",
    sortKey: "open_value_cents",
    numeric: true,
    cell: (o) => formatMoney(o.open_value_cents),
  },
];

export function OrganizationsPage() {
  const table = useTableState("name");
  const [editing, setEditing] = useState<Organization | "new" | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const list = organizationsApi.useList({
    q: table.q,
    sort: table.sort,
    order: table.order,
    page: table.page,
  });

  return (
    <>
      <div className="page-head">
        <h1>Organizations</h1>
        <button type="button" className="btn" onClick={() => setEditing("new")}>
          Add organization
        </button>
      </div>
      <div className="toolbar">
        <input
          className="search"
          type="search"
          aria-label="Search organizations"
          placeholder="Search by name or industry"
          value={table.search}
          onChange={(e) => table.setSearch(e.target.value)}
        />
      </div>
      <DataTable
        label="Organizations"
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
          table.q
            ? "No organizations match that search."
            : "No organizations yet. Add an organization."
        }
        rowKey={(o) => o.id}
        rowHref={(o) => `/organizations/${o.id}`}
        actions={(o) => (
          <>
            <button
              type="button"
              className="btn link"
              onClick={() => setEditing(o)}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn link danger"
              onClick={() => setDeleting(o.id)}
            >
              Delete
            </button>
          </>
        )}
      />
      {editing && (
        <OrganizationForm
          organization={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting !== null && (
        <DeleteOrganizationDialog
          id={deleting}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
