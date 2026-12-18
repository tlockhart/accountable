import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { KeyboardEvent, PointerEvent } from "react";
import { Link } from "react-router-dom";
import type { Deal } from "../../../shared/api/types";
import { formatMoney } from "../../../shared/lib/money";
import {
  STAGES,
  STAGE_COLOR,
  STAGE_LABEL,
  type Stage,
} from "../../../shared/lib/stages";
import { CloseDate } from "../../deals";
import "../pipeline.css";

type CardViewProps = {
  deal: Deal;
  onMove?: (stage: Stage) => void;
  overlay?: boolean;
};

const keepOutOfDrag = {
  onPointerDown: (e: PointerEvent) => e.stopPropagation(),
  onKeyDown: (e: KeyboardEvent) => e.stopPropagation(),
};

export function CardView({ deal, onMove, overlay }: CardViewProps) {
  return (
    <>
      <div
        className="deal-name"
        id={`deal-name-${deal.id}${overlay ? "-overlay" : ""}`}
      >
        {overlay ? (
          deal.name
        ) : (
          <Link to={`/deals/${deal.id}`}>{deal.name}</Link>
        )}
      </div>
      {deal.organization_name && (
        <div className="deal-org">{deal.organization_name}</div>
      )}
      <div className="deal-row">
        <span className="mono">{formatMoney(deal.value_cents)}</span>
        <span className="mono">{deal.probability}%</span>
      </div>
      {deal.close_date && (
        <div className="deal-row">
          <CloseDate deal={deal} />
        </div>
      )}
      {onMove && (
        <select
          className="move-stage"
          aria-label={`Move ${deal.name} to stage`}
          value=""
          onChange={(e) => e.target.value && onMove(e.target.value as Stage)}
          {...keepOutOfDrag}
        >
          <option value="">Move to stage</option>
          {STAGES.filter((s) => s !== deal.stage).map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

export function Card({
  deal,
  onMove,
}: {
  deal: Deal;
  onMove: (stage: Stage) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: deal.id,
    data: { stage: deal.stage },
  });
  return (
    <li
      style={{ transform: CSS.Transform.toString(transform), transition }}
      ref={setNodeRef}
    >
      <article
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        role="article"
        aria-roledescription="sortable deal"
        aria-labelledby={`deal-name-${deal.id}`}
        className={`deal-card${isDragging ? " is-dragging" : ""}`}
        style={{ "--c": STAGE_COLOR[deal.stage] } as React.CSSProperties}
      >
        <CardView deal={deal} onMove={onMove} />
      </article>
    </li>
  );
}
