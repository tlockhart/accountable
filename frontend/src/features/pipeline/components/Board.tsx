import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  keepPreviousData,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import type { Deal } from "../../../shared/api/types";
import {
  STAGES,
  STAGE_COLOR,
  STAGE_LABEL,
  type Stage,
} from "../../../shared/lib/stages";
import { ErrorState } from "../../../shared/ui/States";
import { ApiError } from "../../../shared/api/client";
import { cardsQuery, boardQuery, useMoveDeal } from "../api";
import { dropNeighbours } from "../board";
import "../pipeline.css";
import { CardView } from "./Card";
import { Column } from "./Column";
import { Ribbon } from "./Ribbon";

const isColumnId = (id: unknown): id is string =>
  typeof id === "string" && id.startsWith("column:");

// Pointer drops prefer the card under the pointer; keyboard moves fall back to the nearest target.
const collisions: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (hits.length > 0) return [hits.find((h) => !isColumnId(h.id)) ?? hits[0]];
  return closestCenter(args).slice(0, 1);
};

const instructions = {
  draggable:
    "To pick up a deal, press Space. Use the arrow keys to move it between and within stages, Space to drop it, Escape to cancel.",
};

export function Board() {
  const client = useQueryClient();
  const board = useQuery(boardQuery(client));
  const move = useMoveDeal();
  const [pages, setPages] = useState<Record<Stage, number>>(
    () =>
      Object.fromEntries(STAGES.map((s) => [s, 1])) as Record<Stage, number>,
  );
  const [activeId, setActiveId] = useState<number | null>(null);

  const columns = useQueries({
    queries: STAGES.map((stage) => ({
      ...cardsQuery(stage, pages[stage]),
      placeholderData: keepPreviousData,
      enabled: board.isSuccess,
    })),
  });
  const cardsByStage = Object.fromEntries(
    STAGES.map((s, i) => [s, columns[i].data]),
  ) as Record<Stage, (typeof columns)[number]["data"]>;
  const allDeals = STAGES.flatMap((s) => cardsByStage[s]?.items ?? []);
  const activeDeal = allDeals.find((d) => d.id === activeId);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const nameOf = (id: unknown) =>
    allDeals.find((d) => d.id === id)?.name ?? "deal";
  const placeOf = (id: unknown): string => {
    if (isColumnId(id)) return `${STAGE_LABEL[id.slice(7) as Stage]} column`;
    const deal = allDeals.find((d) => d.id === id);
    return deal ? `${deal.name} in ${STAGE_LABEL[deal.stage]}` : "a card";
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} is over ${placeOf(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${nameOf(active.id)} on ${placeOf(over.id)}.`
        : `${nameOf(active.id)} was dropped.`,
    onDragCancel: ({ active }) =>
      `Move cancelled. ${nameOf(active.id)} is back where it was.`,
  };

  const moveTo = (
    deal: Deal,
    stage: Stage,
    neighbours: { after_id?: number; before_id?: number } = {},
  ) => move.mutate({ deal, stage, destPage: pages[stage], ...neighbours });

  const onDragStart = ({ active }: DragStartEvent) =>
    setActiveId(Number(active.id));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    const deal = allDeals.find((d) => d.id === active.id);
    if (!deal || !over || over.id === active.id) return;
    const stage = (
      isColumnId(over.id) ? over.id.slice(7) : over.data.current?.stage
    ) as Stage | undefined;
    if (!stage) return;
    const columnIds = (cardsByStage[stage]?.items ?? []).map((d) => d.id);
    const activeRect = active.rect.current.translated;
    const below =
      !!activeRect &&
      activeRect.top + activeRect.height / 2 >
        over.rect.top + over.rect.height / 2;
    const overId = isColumnId(over.id) ? null : Number(over.id);
    moveTo(deal, stage, dropNeighbours(columnIds, deal.id, overId, below));
  };

  if (board.isPending) {
    return (
      <div
        className="board-skeleton"
        role="status"
        aria-label="Loading pipeline"
      />
    );
  }
  if (board.isError) {
    const message =
      board.error instanceof ApiError ? board.error.message : undefined;
    return (
      <ErrorState
        message={message || "Couldn't load the pipeline."}
        onRetry={() => board.refetch()}
      />
    );
  }

  return (
    <>
      <Ribbon totals={board.data} />
      <DndContext
        sensors={sensors}
        collisionDetection={collisions}
        accessibility={{
          announcements,
          screenReaderInstructions: instructions,
        }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="board">
          {STAGES.map((stage, i) => (
            <Column
              key={stage}
              stage={stage}
              totals={board.data.columns.find((c) => c.stage === stage)!}
              cards={cardsByStage[stage]}
              failed={columns[i].isError}
              onRetry={() => columns[i].refetch()}
              page={pages[stage]}
              onPage={(page) => setPages((p) => ({ ...p, [stage]: page }))}
              onMove={(deal, target) => moveTo(deal, target)}
            />
          ))}
        </div>
        <DragOverlay>
          {activeDeal && (
            <article
              className="deal-card is-overlay"
              style={
                { "--c": STAGE_COLOR[activeDeal.stage] } as React.CSSProperties
              }
            >
              <CardView deal={activeDeal} overlay />
            </article>
          )}
        </DragOverlay>
      </DndContext>
    </>
  );
}
