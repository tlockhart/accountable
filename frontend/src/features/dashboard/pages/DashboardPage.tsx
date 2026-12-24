import { useState } from "react";
import type { DashboardPeriod } from "../../../shared/api/types";
import { ErrorState } from "../../../shared/ui/States";
import { useDashboard } from "../api";
import { DealsWonChart } from "../components/DealsWonChart";
import { FollowUps } from "../components/FollowUps";
import { Funnel } from "../components/Funnel";
import { HeadlineTiles } from "../components/HeadlineTiles";
import { PeriodPicker } from "../components/PeriodPicker";
import { PipelineByStage } from "../components/PipelineByStage";
import { RecentActivity } from "../components/RecentActivity";
import { RevenueChart } from "../components/RevenueChart";
import "../dashboard.css";

export function DashboardPage() {
  const [period, setPeriod] = useState<DashboardPeriod>("this_year");
  const query = useDashboard(period);
  const data = query.data;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <span className="accent">Where the business stands today</span>
        </div>
        <PeriodPicker value={period} onChange={setPeriod} />
      </div>
      {query.isError && !data ? (
        <section className="panel">
          <ErrorState
            message="Could not load the dashboard."
            onRetry={() => query.refetch()}
          />
        </section>
      ) : (
        <div className="dash-grid">
          <div className="dash-main">
            <RevenueChart data={data} />
            <HeadlineTiles data={data} />
            <div className="dash-row">
              <DealsWonChart data={data} />
              <PipelineByStage data={data} />
              <Funnel data={data} />
            </div>
          </div>
          <aside className="dash-side">
            <FollowUps data={data} />
            <RecentActivity data={data} />
          </aside>
        </div>
      )}
    </>
  );
}
