import { useState } from "react";
import { Link } from "react-router-dom";
import type { Deal } from "../../../shared/api/types";
import { formatMoney } from "../../../shared/lib/money";
import { STAGES, STAGE_LABEL } from "../../../shared/lib/stages";
import { StageBadge } from "../../../shared/ui/Badges";
import { DataTable, type Column } from "../../../shared/ui/DataTable";
import { useTableState } from "../../../shared/ui/useTableState";
import { dealsApi } from "../api";
import { CloseDate } from "../components/CloseDate";
import { DealForm } from "../components/DealForm";
import { DeleteDealDialog } from "../components/DeleteDealDialog";

export const dealColumns: Column<Deal>[] = [
  {
    id: "name",
    header: "Name",
    sortKey: "name",
    cell: (d) => <Link to={`/deals/${d.id}`}>{d.name}</Link>,
  },
  {
    id: "organization",
    header: "Organization",
    sortKey: "organization_name",
    cell: (d) =>
      d.organization_id ? (
        <Link to={`/organizations/${d.organization_id}`}>
          {d.organization_name}
        </Link>
      ) : (
        ""
      ),
  },
  {
    id: "contact",
    header: "Contact",
    sortKey: "contact_name",
    cell: (d) =>
      d.contact_id ? (
        <Link to={`/contacts/${d.contact_id}`}>{d.contact_name}</Link>
      ) : (
        ""
      ),
  },
  {
    id: "stage",
    header: "Stage",
    sortKey: "stage",
    cell: (d) => <StageBadge stage={d.stage} />,
  },
  {
    id: "value",
    header: "Value",
    sortKey: "value_cents",
    numeric: true,
    cell: (d) => formatMoney(d.value_cents),
  },
  {
    id: "probability",
    header: "Probability",
    sortKey: "probability",
    numeric: true,
    cell: (d) => `${d.probability}%`,
  },
  {
    id: "close",
    header: "Close date",
    sortKey: "close_date",
    cell: (d) => <CloseDate deal={d} />,
  },
];

export function DealsPage() {
  const table = useTableState("name");
  const [editing, setEditing] = useState<Deal | "new" | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const list = dealsApi.useList({
    q: table.q,
    sort: table.sort,
    order: table.order,
    page: table.page,
    stage: table.filter,
  });

  return (
    <>
      <div className="page-head">
        <h1>Deals</h1>
        <button type="button" className="btn" onClick={() => setEditing("new")}>
          Add deal
        </button>
      </div>
      <div className="toolbar">
        <input
          className="search"
          type="search"
          aria-label="Search deals"
          placeholder="Search by deal, organization or contact"
          value={table.search}
          onChange={(e) => table.setSearch(e.target.value)}
        />
        <select
          aria-label="Filter by stage"
          value={table.filter}
          onChange={(e) => table.setFilter(e.target.value)}
        >
          <option value="">All stages</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      <DataTable
        label="Deals"
        columns={dealColumns}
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
            ? "No deals match those filters."
            : "No deals yet. Add a deal."
        }
        rowKey={(d) => d.id}
        rowHref={(d) => `/deals/${d.id}`}
        actions={(d) => (
          <>
            <button
              type="button"
              className="btn link"
              onClick={() => setEditing(d)}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn link danger"
              onClick={() => setDeleting(d.id)}
            >
              Delete
            </button>
          </>
        )}
      />
      {editing && (
        <DealForm
          deal={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting !== null && (
        <DeleteDealDialog id={deleting} onClose={() => setDeleting(null)} />
      )}
    </>
  );
}
