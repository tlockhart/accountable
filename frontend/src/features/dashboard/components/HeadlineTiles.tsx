import type { Dashboard } from "../../../shared/api/types";
import { formatMoney } from "../../../shared/lib/money";
import "../dashboard.css";

export function HeadlineTiles({ data }: { data?: Dashboard }) {
  const tiles = [
    {
      label: "Deals won",
      value: data ? String(data.deals_won) : "",
      className: "tile-won",
    },
    {
      label: "Revenue won",
      value: data ? formatMoney(data.revenue_won_cents) : "",
      className: "tile-revenue",
    },
    {
      label: "Open pipeline value",
      value: data ? formatMoney(data.open_pipeline_value_cents) : "",
      className: "tile-open",
    },
    {
      label: "Expected revenue",
      value: data ? formatMoney(data.expected_revenue_cents) : "",
      className: "tile-expected",
    },
  ];
  return (
    <div className="tiles">
      {tiles.map((t) => (
        <div
          key={t.label}
          className={`tile ${t.className}`}
          role="group"
          aria-label={t.label}
        >
          <span className="tile-label">{t.label}</span>
          <span className="tile-value mono">{data ? t.value : "…"}</span>
        </div>
      ))}
    </div>
  );
}
