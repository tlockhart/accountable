import {
  STAGE_COLOR,
  STAGE_LABEL,
  STATUS_LABEL,
  type ContactStatus,
  type Stage,
} from "../lib/stages";

export function StageBadge({ stage }: { stage: Stage }) {
  const darkText =
    stage === "qualified" ||
    stage === "proposal" ||
    stage === "negotiation" ||
    stage === "lost";
  return (
    <span
      className={`badge stage-${stage}`}
      style={{
        background: STAGE_COLOR[stage],
        color: darkText ? "var(--ink)" : "#fff",
      }}
    >
      {STAGE_LABEL[stage]}
    </span>
  );
}

export function StatusBadge({ status }: { status: ContactStatus }) {
  return (
    <span className={`badge status-${status}`}>{STATUS_LABEL[status]}</span>
  );
}

/** The word "Late" next to a date, so color is never the only signal. */
export function LateTag() {
  return <span className="late-tag">Late</span>;
}
