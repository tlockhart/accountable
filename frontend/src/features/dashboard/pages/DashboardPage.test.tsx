import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Activity, Dashboard } from "../../../shared/api/types";
import { mockApi, renderWithProviders } from "../../../test/utils";
import { DashboardPage } from "./DashboardPage";

const activity = (over: Partial<Activity>): Activity => ({
  id: 1,
  kind: "call",
  deal_id: null,
  deal_name: null,
  contact_id: null,
  contact_name: null,
  description: "",
  occurred_at: "2026-03-10T14:00:00Z",
  follow_up_on: null,
  follow_up_done: false,
  follow_up_overdue: false,
  from_stage: null,
  to_stage: null,
  ...over,
});

const overdue = activity({
  id: 11,
  description: "Send revised quote",
  deal_id: 3,
  deal_name: "Acme renewal",
  follow_up_on: "2026-03-01",
  follow_up_overdue: true,
});
const comingUp = activity({
  id: 12,
  description: "Call back about contract",
  contact_id: 4,
  contact_name: "Ana Diaz",
  follow_up_on: "2099-01-05",
});

const sample: Dashboard = {
  period: "this_year",
  range: { start: "2026-01-01", end: "2026-12-31" },
  revenue_won_by_month: [
    { month: "2026-01", revenue_cents: 0, deals_won: 0 },
    { month: "2026-02", revenue_cents: 4800000, deals_won: 2 },
    { month: "2026-03", revenue_cents: 1200000, deals_won: 1 },
  ],
  deals_won: 3,
  revenue_won_cents: 6000000,
  open_pipeline_value_cents: 9500000,
  expected_revenue_cents: 3100000,
  open_pipeline_by_stage: [
    { stage: "new", count: 2, value_cents: 1000000 },
    { stage: "qualified", count: 1, value_cents: 2000000 },
    { stage: "proposal", count: 1, value_cents: 2500000 },
    { stage: "negotiation", count: 1, value_cents: 4000000 },
  ],
  value_reaching_stage: [
    { stage: "new", count: 8, value_cents: 15500000 },
    { stage: "qualified", count: 6, value_cents: 14500000 },
    { stage: "proposal", count: 5, value_cents: 12500000 },
    { stage: "negotiation", count: 4, value_cents: 10000000 },
    { stage: "won", count: 3, value_cents: 6000000 },
  ],
  follow_ups: { overdue: [overdue], coming_up: [comingUp] },
  recent_activity: [
    activity({
      id: 21,
      kind: "stage_change",
      deal_id: 3,
      deal_name: "Acme renewal",
      from_stage: "proposal",
      to_stage: "negotiation",
      description: "",
    }),
    activity({
      id: 22,
      kind: "note",
      description: "Left a voicemail",
      contact_id: 4,
      contact_name: "Ana Diaz",
    }),
  ],
};

const empty: Dashboard = {
  ...sample,
  follow_ups: { overdue: [], coming_up: [] },
};

describe("DashboardPage", () => {
  it("shows the headline figures, stage panels and activity", async () => {
    mockApi({ "GET /dashboard": sample });
    renderWithProviders(<DashboardPage />);

    const tile = (name: string) => within(screen.getByRole("group", { name }));
    await screen.findByText("US$60,000", { selector: ".tile-value" });
    expect(tile("Deals won").getByText("3")).toBeInTheDocument();
    expect(tile("Revenue won").getByText("US$60,000")).toBeInTheDocument();
    expect(
      tile("Open pipeline value").getByText("US$95,000"),
    ).toBeInTheDocument();
    expect(tile("Expected revenue").getByText("US$31,000")).toBeInTheDocument();

    const pipeline = within(
      screen.getByRole("region", { name: "Open pipeline by stage" }),
    );
    expect(pipeline.getByText("US$40,000")).toBeInTheDocument();
    expect(pipeline.getByText("2 deals")).toBeInTheDocument();

    const funnel = within(
      screen.getByRole("region", { name: "Value reaching each stage" }),
    );
    expect(funnel.getByText("US$155,000")).toBeInTheDocument();
    expect(funnel.getByText("Won")).toBeInTheDocument();
    expect(funnel.getByText("US$60,000")).toBeInTheDocument();

    expect(
      screen.getByRole("img", {
        name: /Revenue won by month.*Feb 2026: US\$48,000/,
      }),
    ).toBeInTheDocument();

    const recent = within(
      screen.getByRole("region", { name: "Recent activity" }),
    );
    expect(
      recent.getByText(/Moved from Proposal to Negotiation/),
    ).toBeInTheDocument();
    expect(recent.getByText(/Left a voicemail/)).toBeInTheDocument();
  });

  it("lists overdue and coming up follow-ups separately", async () => {
    mockApi({ "GET /dashboard": sample });
    renderWithProviders(<DashboardPage />);
    const panel = within(
      await screen.findByRole("region", { name: "Follow-ups" }),
    );
    await panel.findByText("Send revised quote");
    expect(panel.getByRole("heading", { name: "Overdue" })).toBeInTheDocument();
    expect(
      panel.getByRole("heading", { name: "Coming up" }),
    ).toBeInTheDocument();
    expect(
      panel.getByText(/Overdue/, { selector: "strong" }),
    ).toBeInTheDocument();
    expect(panel.getByText("Call back about contract")).toBeInTheDocument();
  });

  it("requests another period when the picker changes", async () => {
    const { calls } = mockApi({ "GET /dashboard": sample });
    renderWithProviders(<DashboardPage />);
    await screen.findByRole("group", { name: "Deals won" });
    expect(calls[0].path).toBe("/dashboard?period=this_year");
    await userEvent.selectOptions(screen.getByLabelText("Period"), "last_year");
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/dashboard?period=last_year")).toBe(
        true,
      ),
    );
  });

  it("marks a follow-up done and drops the row after the refetch", async () => {
    let gets = 0;
    const { calls } = mockApi({
      "GET /dashboard": () =>
        ++gets === 1
          ? sample
          : { ...sample, follow_ups: { overdue: [], coming_up: [comingUp] } },
      "PATCH /activities/11": { ...overdue, follow_up_done: true },
    });
    renderWithProviders(<DashboardPage />);
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Mark follow-up done: Send revised quote",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Send revised quote")).not.toBeInTheDocument(),
    );
    const patch = calls.find((c) => c.method === "PATCH");
    expect(patch).toMatchObject({
      path: "/activities/11",
      body: { follow_up_done: true },
    });
    expect(screen.getByText("Call back about contract")).toBeInTheDocument();
  });

  it("shows a plain empty state with no follow-ups", async () => {
    mockApi({ "GET /dashboard": empty });
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText("No follow-ups due.")).toBeInTheDocument();
  });

  it("shows an error with a way to retry", async () => {
    let gets = 0;
    mockApi({
      "GET /dashboard": () =>
        ++gets === 1
          ? { status: 500, body: { detail: "Boom", fields: {} } }
          : sample,
    });
    renderWithProviders(<DashboardPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Try again" }),
    );
    expect(
      await screen.findByRole("group", { name: "Revenue won" }),
    ).toBeInTheDocument();
  });
});
