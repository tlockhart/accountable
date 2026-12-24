import { useEffect, useState } from "react";

export type TableState = {
  search: string;
  setSearch: (text: string) => void;
  /** Search text after a short pause, sent to the server. */
  q: string;
  sort: string;
  order: "asc" | "desc";
  page: number;
  setPage: (page: number) => void;
  filter: string;
  setFilter: (value: string) => void;
  onSort: (sortKey: string) => void;
};

/** Search, sort, filter and page for a table. Any change but paging goes back to page 1. */
export function useTableState(
  defaultSort: string,
  debounceMs = 250,
): TableState {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(defaultSort);
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [filter, setFilterState] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ((current) => {
        if (current !== search) setPage(1);
        return search;
      });
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [search, debounceMs]);

  return {
    search,
    setSearch,
    q,
    sort,
    order,
    page,
    setPage,
    filter,
    setFilter: (value) => {
      setFilterState(value);
      setPage(1);
    },
    onSort: (key) => {
      if (key === sort) setOrder(order === "asc" ? "desc" : "asc");
      else {
        setSort(key);
        setOrder("asc");
      }
      setPage(1);
    },
  };
}
