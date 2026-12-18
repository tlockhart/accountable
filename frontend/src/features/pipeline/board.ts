import type {
  BoardColumnTotals,
  BoardTotals,
  Deal,
  Page,
} from "../../shared/api/types";
import { todayIso } from "../../shared/lib/dates";
import {
  OPEN_STAGES,
  STAGES,
  STAGE_PROBABILITY,
  type Stage,
} from "../../shared/lib/stages";

/** The cached board: column totals plus the cards of every page loaded so far, by stage and page number. */
export type BoardState = {
  totals: BoardTotals;
  pages: Record<Stage, Record<number, Page<Deal>>>;
};

export type MoveRequest = {
  stage: Stage;
  before_id?: number;
  after_id?: number;
};

export type MoveInput = MoveRequest & {
  deal: Deal;
  /** The page the destination column is showing; the card lands on it. */
  destPage: number;
};

export function expectedRevenue(
  valueCents: number,
  probability: number,
): number {
  return Math.round((valueCents * probability) / 100);
}

/** The deal as it will look after a move to `stage`. */
export function movedDeal(
  deal: Deal,
  stage: Stage,
  today: string = todayIso(),
): Deal {
  if (stage === deal.stage) return deal;
  const probability = STAGE_PROBABILITY[stage];
  const closing = stage === "won" || stage === "lost";
  return {
    ...deal,
    stage,
    probability,
    close_date: closing && !deal.close_date ? today : deal.close_date,
    expected_revenue_cents: expectedRevenue(deal.value_cents, probability),
  };
}

/**
 * Neighbours for a drop into a column. `columnIds` is the column's card order,
 * `overId` the card dropped on (null for the empty space of a column, meaning the end) and
 * `below` whether the dragged card sits in the lower half of that card.
 * `after_id` is the card that ends up directly above, `before_id` the one directly below.
 */
export function dropNeighbours(
  columnIds: number[],
  activeId: number,
  overId: number | null,
  below: boolean,
): { after_id?: number; before_id?: number } {
  const activeIndex = columnIds.indexOf(activeId);
  const rest = columnIds.filter((id) => id !== activeId);
  let index = rest.length;
  if (overId !== null && overId !== activeId) {
    const overIndex = rest.indexOf(overId);
    if (overIndex >= 0) {
      const placeAfter =
        activeIndex >= 0 ? activeIndex < columnIds.indexOf(overId) : below;
      index = overIndex + (placeAfter ? 1 : 0);
    }
  } else if (overId === activeId) {
    index = activeIndex >= 0 ? activeIndex : rest.length;
  }
  const result: { after_id?: number; before_id?: number } = {};
  if (index > 0) result.after_id = rest[index - 1];
  if (index < rest.length) result.before_id = rest[index];
  return result;
}

/** The request body for `POST /deals/{id}/move`. */
export function moveBody({
  stage,
  before_id,
  after_id,
}: MoveRequest): MoveRequest {
  const body: MoveRequest = { stage };
  if (before_id !== undefined) body.before_id = before_id;
  if (after_id !== undefined) body.after_id = after_id;
  return body;
}

function sumOpen(
  columns: BoardColumnTotals[],
  field: "count" | "total_value" | "expected_revenue",
): number {
  return columns
    .filter((c) => OPEN_STAGES.includes(c.stage))
    .reduce((sum, c) => sum + c[field], 0);
}

export function withOpenTotals(columns: BoardColumnTotals[]): BoardTotals {
  return {
    columns,
    open_count: sumOpen(columns, "count"),
    open_total_value: sumOpen(columns, "total_value"),
    open_expected_revenue: sumOpen(columns, "expected_revenue"),
  };
}

function removeFromColumn(
  pages: Record<number, Page<Deal>> | undefined,
  dealId: number,
  newTotal: number,
) {
  const next: Record<number, Page<Deal>> = {};
  for (const [key, page] of Object.entries(pages ?? {})) {
    next[Number(key)] = {
      ...page,
      items: page.items.filter((d) => d.id !== dealId),
      total: newTotal,
    };
  }
  return next;
}

/** Applies a move to the cached board without touching the originals. */
export function applyMove(
  state: BoardState,
  move: MoveInput,
  today: string = todayIso(),
): BoardState {
  const { deal } = move;
  const target = move.stage;
  const source = deal.stage;
  const updated = movedDeal(deal, target, today);
  const sameColumn = source === target;

  const columns = state.totals.columns.map((column) => {
    if (sameColumn) return column;
    if (column.stage === source) {
      return {
        ...column,
        count: column.count - 1,
        total_value: column.total_value - deal.value_cents,
        expected_revenue:
          column.expected_revenue -
          expectedRevenue(deal.value_cents, deal.probability),
      };
    }
    if (column.stage === target) {
      return {
        ...column,
        count: column.count + 1,
        total_value: column.total_value + updated.value_cents,
        expected_revenue:
          column.expected_revenue + updated.expected_revenue_cents,
      };
    }
    return column;
  });
  const countOf = (stage: Stage) =>
    columns.find((c) => c.stage === stage)?.count ?? 0;

  const pages = { ...state.pages };
  pages[source] = removeFromColumn(
    state.pages[source],
    deal.id,
    countOf(source),
  );
  const targetPages = sameColumn
    ? pages[target]
    : removeFromColumn(state.pages[target], deal.id, countOf(target));

  const neighbourId = move.after_id ?? move.before_id;
  let pageNumber = move.destPage;
  if (neighbourId !== undefined) {
    const holder = Object.entries(targetPages).find(([, p]) =>
      p.items.some((d) => d.id === neighbourId),
    );
    if (holder) pageNumber = Number(holder[0]);
  }
  const page = targetPages[pageNumber];
  const isLastPage = !!page && pageNumber * page.page_size >= countOf(target);
  if (
    page &&
    (neighbourId !== undefined
      ? page.items.some((d) => d.id === neighbourId)
      : isLastPage)
  ) {
    const items = [...page.items];
    let index = items.length;
    if (
      move.after_id !== undefined &&
      items.some((d) => d.id === move.after_id)
    ) {
      index = items.findIndex((d) => d.id === move.after_id) + 1;
    } else if (
      move.before_id !== undefined &&
      items.some((d) => d.id === move.before_id)
    ) {
      index = items.findIndex((d) => d.id === move.before_id);
    }
    items.splice(index, 0, updated);
    pages[target] = { ...targetPages, [pageNumber]: { ...page, items } };
  } else {
    pages[target] = targetPages;
  }

  return { totals: withOpenTotals(columns), pages };
}

export function emptyPages(): BoardState["pages"] {
  return Object.fromEntries(STAGES.map((s) => [s, {}])) as BoardState["pages"];
}
