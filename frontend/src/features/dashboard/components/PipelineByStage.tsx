import type { Dashboard } from "../../../shared/api/types";
import { formatMoney } from "../../../shared/lib/money";
import { plural } from "../../../shared/lib/validation";
import { STAGE_COLOR, STAGE_LABEL } from "../../../shared/lib/stages";
import { Panel } from "./Panel";

export function PipelineByStage({ data }: { data?: Dashboard }) {
  const rows = data?.open_pipeline_by_stage ?? [];
  const max = Math.max(1, ...rows.map((r) => r.value_cents));
  const empty =
    data && rows.every((r) => r.count === 0) ? "No open deals." : null;
  return (
    <Panel title="Open pipeline by stage" loading={!data} empty={empty}>
      <ul className="stage-bars">
        {rows.map((r) => (
          <li key={r.stage}>
            <div className="stage-bar-head">
              <span>{STAGE_LABEL[r.stage]}</span>
              <span className="muted">{plural(r.count, "deal")}</span>
            </div>
            <div className="stage-bar-track">
              <div
                className="stage-bar-fill"
                style={{
                  width: `${(r.value_cents / max) * 100}%`,
                  background: STAGE_COLOR[r.stage],
                }}
              />
            </div>
            <div className="stage-bar-value mono">
              {formatMoney(r.value_cents)}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
