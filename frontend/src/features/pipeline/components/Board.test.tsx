import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Deal } from "../../../shared/api/types";
import {
  STAGES,
  STAGE_PROBABILITY,
  type Stage,
} from "../../../shared/lib/stages";
import { mockApi, renderWithProviders } from "../../../test/utils";
import { PipelinePage } from "../pages/PipelinePage";

function deal(id: number, stage: Stage, over: Partial<Deal> = {}): Deal {
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Acme",
    contact_id: null,
    contact_name: null,
    stage,
    value_cents: 1_000_000,
    probability: STAGE_PROBABILITY[stage],
    close_date: "2099-01-01",
    won_at: null,
    position: id,
    late: false,
    expected_revenue_cents: 0,
    ...over,
  };
}

function boardBody(
  cards: Partial<Record<Stage, Deal[]>>,
  counts: Partial<Record<Stage, number>> = {},
) {
  const columns = STAGES.map((stage) => {
    const items = cards[stage] ?? [];
    const count = counts[stage] ?? items.length;
    return {
      stage,
      count,
      total_value: items.reduce((s, d) => s + d.value_cents, 0),
      expected_revenue: items.reduce(
        (s, d) => s + Math.round((d.value_cents * d.probability) / 100),
        0,
      ),
      cards: items,
      page: 1,
      page_size: 50,
    };
  });
  const open = columns.filter((c) =>
    ["new", "qualified", "proposal", "negotiation"].includes(c.stage),
  );
  return {
    columns,
    open_count: open.reduce((s, c) => s + c.count, 0),
    open_total_value: open.reduce((s, c) => s + c.total_value, 0),
    open_expected_revenue: open.reduce((s, c) => s + c.expected_revenue, 0),
  };
}

const region = (name: string) => screen.getByRole("region", { name });

describe("Pipeline board", () => {
  const base = () =>
    boardBody({
      new: [deal(1, "new"), deal(2, "new", { close_date: "2000-01-01" })],
    });

  it("shows cards with a Late marker and totals", async () => {
    mockApi({ "GET /pipeline": base() });
    renderWithProviders(<PipelinePage />);
    const card = await screen.findByRole("article", { name: "Deal 2" });
    expect(within(card).getByText("Late")).toBeInTheDocument();
    expect(
      within(screen.getByRole("article", { name: "Deal 1" })).queryByText(
        "Late",
      ),
    ).toBeNull();
    expect(
      within(region("New")).getByText("Total US$20,000"),
    ).toBeInTheDocument();
    expect(
      within(region("Won")).getByText("No deals here."),
    ).toBeInTheDocument();
  });

  it("moves the card and totals at once, then keeps the server's answer", async () => {
    const response = boardBody({
      new: [deal(2, "new")],
      qualified: [deal(1, "qualified")],
    });
    response.columns[1].expected_revenue = 250_000;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let moved = false;
    const { calls } = mockApi({
      "GET /pipeline": () => (moved ? response : base()),
      "POST /deals/1/move": () => {
        moved = true;
        return { deal: deal(1, "qualified"), ...response };
      },
    });
    const instant = globalThis.fetch;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "POST"
        ? gate.then(() => instant(input, init))
        : instant(input, init),
    );
    renderWithProviders(<PipelinePage />);
    await screen.findByRole("article", { name: "Deal 1" });

    await userEvent.selectOptions(
      screen.getByLabelText("Move Deal 1 to stage"),
      "qualified",
    );

    expect(
      await within(region("Qualified")).findByRole("article", {
        name: "Deal 1",
      }),
    ).toBeInTheDocument();
    expect(
      within(region("Qualified")).getByText("Total US$10,000"),
    ).toBeInTheDocument();
    expect(
      within(region("Qualified")).getByText("Expected US$2,000"),
    ).toBeInTheDocument();
    expect(
      within(region("New")).queryByRole("article", { name: "Deal 1" }),
    ).toBeNull();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    release();
    expect(
      await within(region("Qualified")).findByText("Expected US$2,500"),
    ).toBeInTheDocument();
    expect(calls.find((c) => c.path === "/deals/1/move")?.body).toEqual({
      stage: "qualified",
    });
    expect(
      within(region("Qualified")).getByRole("article", { name: "Deal 1" }),
    ).toBeInTheDocument();
  });

  it("puts the card back and says so when the move fails", async () => {
    mockApi({
      "GET /pipeline": base(),
      "POST /deals/1/move": {
        status: 500,
        body: { detail: "boom", fields: {} },
      },
    });
    renderWithProviders(<PipelinePage />);
    await screen.findByRole("article", { name: "Deal 1" });

    await userEvent.selectOptions(
      screen.getByLabelText("Move Deal 1 to stage"),
      "won",
    );

    expect(
      await screen.findByText(
        "Couldn't move the deal. It is back where it was.",
      ),
    ).toBeInTheDocument();
    expect(
      within(region("New")).getByRole("article", { name: "Deal 1" }),
    ).toBeInTheDocument();
    expect(
      within(region("New")).getByText("Total US$20,000"),
    ).toBeInTheDocument();
    expect(
      within(region("Won")).getByText("No deals here."),
    ).toBeInTheDocument();
  });

  it("pages a column with Next", async () => {
    const first = Array.from({ length: 50 }, (_, i) => deal(100 + i, "new"));
    const { calls } = mockApi({
      "GET /pipeline": boardBody({ new: first }, { new: 52 }),
      "GET /pipeline/new/cards?page=2": {
        items: [deal(200, "new"), deal(201, "new")],
        total: 52,
        page: 2,
        page_size: 50,
      },
    });
    renderWithProviders(<PipelinePage />);
    const column = await screen.findByRole("region", { name: "New" });
    expect(within(column).getByText("1–50 of 52")).toBeInTheDocument();

    await userEvent.click(within(column).getByRole("button", { name: "Next" }));

    expect(
      await within(column).findByRole("article", { name: "Deal 200" }),
    ).toBeInTheDocument();
    expect(within(column).getByText("51–52 of 52")).toBeInTheDocument();
    expect(calls.some((c) => c.path === "/pipeline/new/cards?page=2")).toBe(
      true,
    );
  });
});
