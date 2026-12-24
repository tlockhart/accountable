import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Dashboard } from "../../../shared/api/types";
import { animationsOn, monthLabel } from "../motion";
import { Panel } from "./Panel";

export function DealsWonChart({ data }: { data?: Dashboard }) {
  const months = data?.revenue_won_by_month ?? [];
  const points = months.map((m) => ({
    label: monthLabel(m.month),
    full: monthLabel(m.month, true),
    deals: m.deals_won,
  }));
  const summary = months
    .map((m) => `${monthLabel(m.month, true)}: ${m.deals_won}`)
    .join(", ");
  return (
    <Panel
      title="Deals won by month"
      loading={!data}
      empty={months.length === 0 ? "No months in this period yet." : null}
    >
      <div
        className="chart"
        role="img"
        aria-label={`Deals won by month. ${summary}`}
      >
        <ResponsiveContainer width="100%" height={200}>
          <BarChart
            data={points}
            margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
          >
            <CartesianGrid vertical={false} stroke="#e1e9ec" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval={0}
              tickFormatter={(v: string) => String(v).slice(0, 1)}
              tick={{ fontSize: 9, fill: "#4f6b76" }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 10, fill: "#4f6b76" }}
            />
            <Tooltip
              cursor={{ fill: "#f0f4f5" }}
              formatter={(v) => [String(v), "Deals won"]}
              labelFormatter={(_, items) => items[0]?.payload?.full ?? ""}
            />
            <Bar
              dataKey="deals"
              fill="#118AB2"
              radius={[4, 4, 0, 0]}
              isAnimationActive={animationsOn()}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
