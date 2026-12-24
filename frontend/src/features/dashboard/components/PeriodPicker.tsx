import type { DashboardPeriod } from "../../../shared/api/types";
import { PERIOD_OPTIONS } from "../api";

export function PeriodPicker({
  value,
  onChange,
}: {
  value: DashboardPeriod;
  onChange: (p: DashboardPeriod) => void;
}) {
  return (
    <select
      className="period-picker"
      aria-label="Period"
      value={value}
      onChange={(e) => onChange(e.target.value as DashboardPeriod)}
    >
      {PERIOD_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
