import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTableState } from "./useTableState";

describe("useTableState", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("toggles the order when the same heading is clicked again, and resets to page 1", () => {
    const { result } = renderHook(() => useTableState("name"));
    act(() => result.current.setPage(3));
    act(() => result.current.onSort("name"));
    expect(result.current.order).toBe("desc");
    expect(result.current.page).toBe(1);
    act(() => result.current.onSort("industry"));
    expect(result.current.sort).toBe("industry");
    expect(result.current.order).toBe("asc");
  });

  it("sends the search text after a pause and goes back to page 1", () => {
    const { result } = renderHook(() => useTableState("name", 100));
    act(() => result.current.setPage(4));
    act(() => result.current.setSearch("acme"));
    expect(result.current.q).toBe("");
    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(result.current.q).toBe("acme");
    expect(result.current.page).toBe(1);
  });

  it("changing the filter goes back to page 1", () => {
    const { result } = renderHook(() => useTableState("name"));
    act(() => result.current.setPage(2));
    act(() => result.current.setFilter("won"));
    expect(result.current.filter).toBe("won");
    expect(result.current.page).toBe(1);
  });
});
