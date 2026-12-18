import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mockApi, renderWithProviders } from "../../../test/utils";
import { DealDetailPage } from "./DealDetailPage";

const deal = {
  id: 5,
  name: "Website rebuild",
  organization_id: 2,
  organization_name: "Acme Ltd",
  contact_id: 7,
  contact_name: "Ana Silva",
  stage: "proposal",
  value_cents: 4800000,
  probability: 40,
  close_date: "2999-01-15",
  won_at: null,
  position: 0,
  late: false,
  expected_revenue_cents: 1920000,
};

describe("DealDetailPage", () => {
  it("shows the deal, its links and its timeline", async () => {
    mockApi({
      "GET /deals/5": deal,
      "GET /deals/5/timeline": {
        items: [
          {
            id: 1,
            kind: "stage_change",
            deal_id: 5,
            deal_name: "Website rebuild",
            contact_id: null,
            contact_name: null,
            description: "",
            occurred_at: "2026-03-12T10:00:00Z",
            follow_up_on: null,
            follow_up_done: false,
            follow_up_overdue: false,
            from_stage: "qualified",
            to_stage: "proposal",
          },
        ],
        total: 1,
        page: 1,
        page_size: 50,
      },
    });
    renderWithProviders(<DealDetailPage />, { route: "/deals/5", path: "/deals/:id" });

    expect(await screen.findByRole("heading", { name: "Website rebuild" })).toBeInTheDocument();
    const details = screen.getByRole("region", { name: "Deal details" });
    expect(within(details).getByText("US$48,000")).toBeInTheDocument();
    expect(within(details).getByRole("link", { name: "Acme Ltd" })).toHaveAttribute("href", "/organizations/2");
    expect(within(details).getByRole("link", { name: "Ana Silva" })).toHaveAttribute("href", "/contacts/7");
    expect(await screen.findByText("Moved from Qualified to Proposal")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log activity" })).toBeInTheDocument();
  });

  it("shows a not found state", async () => {
    mockApi({ "GET /deals/5": { status: 404, body: { detail: "Deal not found", fields: {} } } });
    renderWithProviders(<DealDetailPage />, { route: "/deals/5", path: "/deals/:id" });
    expect(await screen.findByText(/couldn't find that deal/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to deals" })).toHaveAttribute("href", "/deals");
  });
});
