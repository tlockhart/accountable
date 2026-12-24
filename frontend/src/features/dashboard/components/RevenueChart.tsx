import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const AXIS_TICK = {
  fontSize: 10,
  fontFamily: "JetBrains Mono, monospace",
  fill: "#4f6b76",
};
import type { Dashboard } from "../../../shared/api/types";
import { formatMoney, formatMoneyShort } from "../../../shared/lib/money";
import { animationsOn, monthLabel } from "../motion";
import { Panel } from "./Panel";

export function RevenueChart({ data }: { data?: Dashboard }) {
  const months = data?.revenue_won_by_month ?? [];
  const points = months.map((m) => ({
    label: monthLabel(m.month),
    full: monthLabel(m.month, true),
    value: m.revenue_cents,
  }));
  const summary = months
    .map((m) => `${monthLabel(m.month, true)}: ${formatMoney(m.revenue_cents)}`)
    .join(", ");
  return (
    <Panel
      title="Revenue won by month"
      loading={!data}
      empty={months.length === 0 ? "No months in this period yet." : null}
    >
      <div
        className="chart"
        role="img"
        aria-label={`Revenue won by month. ${summary}`}
      >
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart
            data={points}
            margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
          >
            <CartesianGrid vertical={false} stroke="#e1e9ec" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={AXIS_TICK}
            />
            <YAxis
              tickFormatter={(v: number) => formatMoneyShort(v)}
              tickLine={false}
              axisLine={false}
              width={64}
              tick={AXIS_TICK}
            />
            <Tooltip
              formatter={(v) => [formatMoney(Number(v)), "Revenue won"]}
              labelFormatter={(_, items) => items[0]?.payload?.full ?? ""}
            />
            <Area
              type="linear"
              dataKey="value"
              stroke="#04785B"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "#04785B", stroke: "#04785B" }}
              fill="#06D6A0"
              fillOpacity={0.18}
              isAnimationActive={animationsOn()}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
