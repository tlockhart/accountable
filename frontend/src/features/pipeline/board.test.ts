import { describe, expect, it } from "vitest";
import type { BoardColumnTotals, Deal, Page } from "../../shared/api/types";
import { STAGES, type Stage } from "../../shared/lib/stages";
import {
  applyMove,
  dropNeighbours,
  emptyPages,
  moveBody,
  withOpenTotals,
  type BoardState,
} from "./board";

function makeDeal(id: number, stage: Stage, over: Partial<Deal> = {}): Deal {
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Acme",
    contact_id: null,
    contact_name: null,
    stage,
    value_cents: 100_000,
    probability: {
      new: 5,
      qualified: 20,
      proposal: 40,
      negotiation: 70,
      won: 100,
      lost: 0,
    }[stage],
    close_date: "2030-01-01",
    won_at: null,
    position: id,
    late: false,
    expected_revenue_cents: 0,
    ...over,
  };
}

function stateOf(byStage: Partial<Record<Stage, Deal[]>>): BoardState {
  const pages = emptyPages();
  const columns: BoardColumnTotals[] = STAGES.map((stage) => {
    const items = byStage[stage] ?? [];
    pages[stage] = {
      1: { items, total: items.length, page: 1, page_size: 50 } as Page<Deal>,
    };
    return {
      stage,
      count: items.length,
      total_value: items.reduce((s, d) => s + d.value_cents, 0),
      expected_revenue: items.reduce(
        (s, d) => s + Math.round((d.value_cents * d.probability) / 100),
        0,
      ),
    };
  });
  return { totals: withOpenTotals(columns), pages };
}

const col = (s: BoardState, stage: Stage) =>
  s.totals.columns.find((c) => c.stage === stage)!;
const ids = (s: BoardState, stage: Stage) =>
  s.pages[stage][1].items.map((d) => d.id);

describe("applyMove", () => {
  const a = makeDeal(1, "new");
  const b = makeDeal(2, "new");
  const c = makeDeal(3, "qualified");
  const d = makeDeal(4, "qualified");

  it("moves a card across columns and updates both columns and the open totals", () => {
    const state = stateOf({ new: [a, b], qualified: [c, d] });
    const next = applyMove(state, {
      deal: a,
      stage: "qualified",
      after_id: 3,
      before_id: 4,
      destPage: 1,
    });
    expect(ids(next, "new")).toEqual([2]);
    expect(ids(next, "qualified")).toEqual([3, 1, 4]);
    expect(next.pages.qualified[1].items[1]).toMatchObject({
      stage: "qualified",
      probability: 20,
    });
    expect(col(next, "new")).toMatchObject({
      count: 1,
      total_value: 100_000,
      expected_revenue: 5_000,
    });
    expect(col(next, "qualified")).toMatchObject({
      count: 3,
      total_value: 300_000,
      expected_revenue: 60_000,
    });
    expect(next.pages.qualified[1].total).toBe(3);
    expect(next.totals.open_count).toBe(4);
    expect(next.totals.open_total_value).toBe(400_000);
    expect(next.totals.open_expected_revenue).toBe(5_000 + 60_000 + 0);
    expect(state.pages.new[1].items).toHaveLength(2);
  });

  it("keeps totals when reordering inside a column", () => {
    const state = stateOf({ new: [a, b] });
    const next = applyMove(state, {
      deal: a,
      stage: "new",
      after_id: 2,
      destPage: 1,
    });
    expect(ids(next, "new")).toEqual([2, 1]);
    expect(next.totals).toEqual(state.totals);
  });

  it("puts the card first, last or into an empty column", () => {
    const state = stateOf({ new: [a], qualified: [c, d] });
    expect(
      ids(
        applyMove(state, {
          deal: a,
          stage: "qualified",
          before_id: 3,
          destPage: 1,
        }),
        "qualified",
      ),
    ).toEqual([1, 3, 4]);
    expect(
      ids(
        applyMove(state, { deal: a, stage: "qualified", destPage: 1 }),
        "qualified",
      ),
    ).toEqual([3, 4, 1]);
    const empty = applyMove(state, { deal: a, stage: "proposal", destPage: 1 });
    expect(ids(empty, "proposal")).toEqual([1]);
    expect(col(empty, "proposal").count).toBe(1);
  });

  it("fills a blank close date when a deal is won or lost, and keeps open totals without it", () => {
    const open = makeDeal(5, "negotiation", { close_date: null });
    const state = stateOf({ negotiation: [open] });
    const won = applyMove(
      state,
      { deal: open, stage: "won", destPage: 1 },
      "2026-03-12",
    );
    expect(won.pages.won[1].items[0]).toMatchObject({
      close_date: "2026-03-12",
      probability: 100,
    });
    expect(won.totals.open_count).toBe(0);
    expect(col(won, "won").expected_revenue).toBe(100_000);
    const lost = applyMove(
      state,
      { deal: open, stage: "lost", destPage: 1 },
      "2026-03-12",
    );
    expect(lost.pages.lost[1].items[0]).toMatchObject({
      close_date: "2026-03-12",
      probability: 0,
    });
  });

  it("does not insert at the end of a page that is not the last one", () => {
    const state = stateOf({ new: [a], qualified: [c] });
    state.pages.qualified[1].page_size = 1;
    state.totals.columns.find((x) => x.stage === "qualified")!.count = 120;
    const next = applyMove(state, { deal: a, stage: "qualified", destPage: 1 });
    expect(ids(next, "qualified")).toEqual([3]);
    expect(col(next, "qualified").count).toBe(121);
  });
});

describe("dropNeighbours", () => {
  const column = [10, 11, 12];

  it("drops between cards of another column", () => {
    expect(dropNeighbours(column, 99, 11, false)).toEqual({
      after_id: 10,
      before_id: 11,
    });
    expect(dropNeighbours(column, 99, 11, true)).toEqual({
      after_id: 11,
      before_id: 12,
    });
  });

  it("drops first and last", () => {
    expect(dropNeighbours(column, 99, 10, false)).toEqual({ before_id: 10 });
    expect(dropNeighbours(column, 99, 12, true)).toEqual({ after_id: 12 });
    expect(dropNeighbours(column, 99, null, false)).toEqual({ after_id: 12 });
  });

  it("drops into an empty column", () => {
    expect(dropNeighbours([], 99, null, false)).toEqual({});
  });

  it("reorders inside the same column like an array move", () => {
    expect(dropNeighbours(column, 10, 12, false)).toEqual({ after_id: 12 });
    expect(dropNeighbours(column, 12, 10, true)).toEqual({ before_id: 10 });
    expect(dropNeighbours(column, 10, 11, true)).toEqual({
      after_id: 11,
      before_id: 12,
    });
  });
});

describe("moveBody", () => {
  it("omits missing neighbours", () => {
    expect(moveBody({ stage: "won", after_id: 3 })).toEqual({
      stage: "won",
      after_id: 3,
    });
  });
});
