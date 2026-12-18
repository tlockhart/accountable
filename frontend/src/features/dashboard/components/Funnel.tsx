import type { Dashboard } from "../../../shared/api/types";
import { formatMoney } from "../../../shared/lib/money";
import { STAGE_COLOR, STAGE_LABEL } from "../../../shared/lib/stages";
import { Panel } from "./Panel";

const DARK_TEXT = new Set(["qualified", "proposal", "negotiation"]);

export function Funnel({ data }: { data?: Dashboard }) {
  const rows = data?.value_reaching_stage ?? [];
  const empty = data && rows.every((r) => r.count === 0) ? "No deals yet." : null;
  return (
    <Panel title="Value reaching each stage" loading={!data} empty={empty}>
      <ol className="funnel">
        {rows.map((r, i) => (
          <li
            key={r.stage}
            className="funnel-segment"
            style={{
              width: `${100 - i * 14}%`,
              background: STAGE_COLOR[r.stage],
              color: DARK_TEXT.has(r.stage) ? "var(--ink)" : "#fff",
            }}
          >
            <span>{STAGE_LABEL[r.stage]}</span>
            <span className="mono">{formatMoney(r.value_cents)}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
