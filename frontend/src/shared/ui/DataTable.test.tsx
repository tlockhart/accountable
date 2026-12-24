import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { DataTable, type Column } from "./DataTable";
import { pagerLabel } from "./Pager";

type Row = { id: number; name: string };
const columns: Column<Row>[] = [
  { id: "name", header: "Name", sortKey: "name", cell: (r) => r.name },
  { id: "plain", header: "Plain", cell: () => "x" },
];

function setup(
  overrides: Partial<React.ComponentProps<typeof DataTable<Row>>> = {},
) {
  const props = {
    label: "People",
    columns,
    data: [{ id: 1, name: "Ada" }],
    total: 312,
    page: 1,
    pageSize: 50,
    sort: "name",
    order: "asc" as const,
    onSort: vi.fn(),
    onPage: vi.fn(),
    emptyText: "No people yet. Add a person.",
    rowKey: (r: Row) => r.id,
    ...overrides,
  };
  render(
    <MemoryRouter>
      <DataTable {...props} />
    </MemoryRouter>,
  );
  return props;
}

describe("DataTable", () => {
  it("shows the pager label as 1–50 of 312", () => {
    setup();
    expect(screen.getByText("1–50 of 312")).toBeInTheDocument();
    expect(pagerLabel(7, 50, 312)).toBe("301–312 of 312");
  });

  it("sorts by clicking a heading and shows the order", () => {
    const props = setup();
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    fireEvent.click(screen.getByRole("button", { name: /Name/ }));
    expect(props.onSort).toHaveBeenCalledWith("name");
  });

  it("shows a descending arrow when reversed", () => {
    setup({ order: "desc" });
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
  });

  it("does not make columns without a sort key clickable", () => {
    setup();
    expect(
      screen.queryByRole("button", { name: "Plain" }),
    ).not.toBeInTheDocument();
  });

  it("pages with Previous and Next", () => {
    const props = setup({ page: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(props.onPage).toHaveBeenNthCalledWith(1, 3);
    expect(props.onPage).toHaveBeenNthCalledWith(2, 1);
  });

  it("disables Previous on the first page and Next on the last", () => {
    setup({ page: 1, total: 20 });
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("has designed empty, loading and error states", () => {
    setup({ data: [], total: 0 });
    expect(
      screen.getByText("No people yet. Add a person."),
    ).toBeInTheDocument();
  });

  it("shows loading before the first data", () => {
    setup({ data: undefined, loading: true });
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });

  it("shows an error with a way to try again", () => {
    const onRetry = vi.fn();
    setup({ error: "Can't reach the server.", onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Can't reach the server.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });
});
