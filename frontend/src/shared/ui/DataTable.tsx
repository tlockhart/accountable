import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useNavigate } from "react-router-dom";
import type { ReactNode } from "react";
import { Pager } from "./Pager";
import { EmptyState, ErrorState, LoadingState } from "./States";

export type Column<T> = {
  id: string;
  header: string;
  /** API sort key; leave out for columns that can't be sorted. */
  sortKey?: string;
  numeric?: boolean;
  cell: (row: T) => ReactNode;
};

type DataTableProps<T> = {
  label: string;
  columns: Column<T>[];
  data: T[] | undefined;
  total: number;
  page: number;
  pageSize: number;
  sort: string;
  order: "asc" | "desc";
  onSort: (key: string) => void;
  onPage: (page: number) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyText: ReactNode;
  rowKey: (row: T) => number;
  /** Where a click on the row goes. */
  rowHref?: (row: T) => string;
  actions?: (row: T) => ReactNode;
};

export function DataTable<T>(props: DataTableProps<T>) {
  const {
    label,
    columns,
    data,
    total,
    page,
    pageSize,
    sort,
    order,
    onSort,
    onPage,
  } = props;
  const navigate = useNavigate();

  const defs: ColumnDef<T>[] = columns.map((c) => ({
    id: c.id,
    header: c.header,
    cell: (ctx) => c.cell(ctx.row.original),
    meta: c,
  }));
  const table = useReactTable({
    data: data ?? [],
    columns: defs,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    state: { sorting: [{ id: sort, desc: order === "desc" }] },
  });

  if (props.error)
    return <ErrorState message={props.error} onRetry={props.onRetry} />;
  if (props.loading && !data) return <LoadingState />;

  const rows = table.getRowModel().rows;
  return (
    <div className="table-wrap">
      {rows.length === 0 ? (
        <EmptyState>{props.emptyText}</EmptyState>
      ) : (
        <table className="data" aria-label={label} aria-busy={props.loading}>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const col = header.column.columnDef.meta as Column<T>;
                  const active = col.sortKey === sort;
                  return (
                    <th
                      key={header.id}
                      className={col.numeric ? "num" : undefined}
                      aria-sort={
                        active
                          ? order === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      {col.sortKey ? (
                        <button
                          type="button"
                          onClick={() => onSort(col.sortKey!)}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          <span aria-hidden="true">
                            {active ? (order === "asc" ? "▲" : "▼") : ""}
                          </span>
                        </button>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )
                      )}
                    </th>
                  );
                })}
                {props.actions && <th aria-label="Actions" />}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={props.rowKey(row.original)}
                onClick={(e) => {
                  if (
                    !props.rowHref ||
                    (e.target as HTMLElement).closest("a, button")
                  )
                    return;
                  navigate(props.rowHref(row.original));
                }}
                style={props.rowHref ? { cursor: "pointer" } : undefined}
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={
                      (cell.column.columnDef.meta as Column<T>).numeric
                        ? "num"
                        : undefined
                    }
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
                {props.actions && (
                  <td>
                    <div className="row-actions">
                      {props.actions(row.original)}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {total > 0 && (
        <Pager page={page} pageSize={pageSize} total={total} onPage={onPage} />
      )}
    </div>
  );
}
