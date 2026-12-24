import { format, parseISO } from "date-fns";
import { OPEN_STAGES, type Stage } from "./stages";

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's local calendar date as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "12 Mar 2026" from a YYYY-MM-DD date. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return format(parseISO(iso), "d MMM yyyy");
}

/** Activity times are UTC on the wire and shown in local time. */
export function formatDateTime(iso: string): string {
  return format(new Date(iso), "d MMM yyyy, HH:mm");
}

/** Value for a datetime-local input, in local time. */
export function toLocalInput(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${todayIso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local value (local time) as a UTC ISO string. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

/** A deal is late when it is open and its close date is before today. */
export function isLate(
  stage: Stage,
  closeDate: string | null,
  today: string = todayIso(),
): boolean {
  return OPEN_STAGES.includes(stage) && !!closeDate && closeDate < today;
}

export function isOverdue(
  followUpOn: string | null,
  done: boolean,
  today: string = todayIso(),
): boolean {
  return !!followUpOn && !done && followUpOn < today;
}
