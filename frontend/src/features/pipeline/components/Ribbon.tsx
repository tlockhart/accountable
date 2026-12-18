import "../pipeline.css";
import type { BoardTotals } from "../../../shared/api/types";
import { formatMoney, formatMoneyShort } from "../../../shared/lib/money";
import { STAGES, STAGE_COLOR, STAGE_LABEL } from "../../../shared/lib/stages";

export function Ribbon({ totals }: { totals: BoardTotals }) {
  const sum = totals.columns.reduce((acc, c) => acc + c.total_value, 0);
  return (
    <>
      <div
        className="pipeline-ribbon"
        role="img"
        aria-label="Share of total value by stage"
      >
        {STAGES.map((stage) => {
          const column = totals.columns.find((c) => c.stage === stage);
          const value = column?.total_value ?? 0;
          return (
            <div
              key={stage}
              className={stage === "won" ? "on-dark" : undefined}
              style={{
                flex: `${sum ? Math.max(value / sum, 0.07) : 1} 1 0`,
                background: STAGE_COLOR[stage],
              }}
            >
              {STAGE_LABEL[stage]}
              <span className="mono">{formatMoneyShort(value)}</span>
            </div>
          );
        })}
      </div>
      <div className="pipeline-legend">
        <span>
          Open deals value <b>{formatMoney(totals.open_total_value)}</b>
        </span>
        <span>
          Open expected revenue{" "}
          <b>{formatMoney(totals.open_expected_revenue)}</b>
        </span>
      </div>
    </>
  );
}
