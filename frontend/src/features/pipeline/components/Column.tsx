import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useState } from "react";
import type { BoardColumnTotals, Deal, Page } from "../../../shared/api/types";
import { formatMoney } from "../../../shared/lib/money";
import {
  STAGE_COLOR,
  STAGE_LABEL,
  type Stage,
} from "../../../shared/lib/stages";
import { Pager } from "../../../shared/ui/Pager";
import { ErrorState } from "../../../shared/ui/States";
import { DealForm } from "../../deals";
import "../pipeline.css";
import { Card } from "./Card";

type Props = {
  stage: Stage;
  totals: BoardColumnTotals;
  cards: Page<Deal> | undefined;
  failed: boolean;
  onRetry: () => void;
  page: number;
  onPage: (page: number) => void;
  onMove: (deal: Deal, stage: Stage) => void;
};

export const columnDropId = (stage: Stage) => `column:${stage}`;

export function Column({
  stage,
  totals,
  cards,
  failed,
  onRetry,
  page,
  onPage,
  onMove,
}: Props) {
  const [adding, setAdding] = useState(false);
  const { setNodeRef, isOver } = useDroppable({
    id: columnDropId(stage),
    data: { stage },
  });
  const label = STAGE_LABEL[stage];
  const items = cards?.items ?? [];

  return (
    <>
      <section
        ref={setNodeRef}
        role="region"
        aria-label={label}
        className={`board-col${isOver ? " is-over" : ""}`}
        style={{ "--c": STAGE_COLOR[stage] } as React.CSSProperties}
      >
        <h2>
          <i aria-hidden="true" />
          {label}
          <span className="count" aria-label={`${totals.count} deals`}>
            {totals.count}
          </span>
        </h2>
        <div className="totals">
          <div>Total {formatMoney(totals.total_value)}</div>
          <div>Expected {formatMoney(totals.expected_revenue)}</div>
        </div>
        <button
          type="button"
          className="add-deal"
          aria-label={`Add deal to ${label}`}
          onClick={() => setAdding(true)}
        >
          + Add deal
        </button>
        <SortableContext
          items={items.map((d) => d.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="cards" aria-label={`${label} deals`}>
            {items.map((deal) => (
              <Card
                key={deal.id}
                deal={deal}
                onMove={(target) => onMove(deal, target)}
              />
            ))}
          </ul>
        </SortableContext>
        {failed && !cards && (
          <ErrorState message="Couldn't load these deals." onRetry={onRetry} />
        )}
        {!failed && !cards && <div className="cards-empty">Loading…</div>}
        {cards && items.length === 0 && (
          <div className="cards-empty">No deals here.</div>
        )}
        <Pager
          page={page}
          pageSize={cards?.page_size ?? 50}
          total={totals.count}
          onPage={onPage}
        />
      </section>
      {adding && (
        <DealForm defaults={{ stage }} onClose={() => setAdding(false)} />
      )}
    </>
  );
}
