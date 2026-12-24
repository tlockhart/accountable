import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Activity } from "../../../shared/api/types";
import { mockApi, renderWithProviders } from "../../../test/utils";
import { Timeline } from "./Timeline";

const base: Activity = {
  id: 1,
  kind: "call",
  deal_id: 5,
  deal_name: "Website rebuild",
  contact_id: 7,
  contact_name: "Ana Silva",
  description: "Discussed scope",
  occurred_at: "2026-03-12T10:00:00Z",
  follow_up_on: null,
  follow_up_done: false,
  follow_up_overdue: false,
  from_stage: null,
  to_stage: null,
};

function show(items: Activity[]) {
  mockApi({
    "GET /deals/5/timeline": {
      items,
      total: items.length,
      page: 1,
      page_size: 50,
    },
  });
  renderWithProviders(<Timeline kind="deals" id={5} />);
}

describe("Timeline", () => {
  it("renders entries with links to who they relate to", async () => {
    show([base]);
    const entry = (await screen.findByText("Discussed scope")).closest("li")!;
    expect(
      within(entry).getByRole("link", { name: "Website rebuild" }),
    ).toHaveAttribute("href", "/deals/5");
    expect(
      within(entry).getByRole("link", { name: "Ana Silva" }),
    ).toHaveAttribute("href", "/contacts/7");
    expect(
      within(entry).getByRole("img", { name: "Call" }),
    ).toBeInTheDocument();
    expect(
      within(entry).getByRole("button", { name: "Edit" }),
    ).toBeInTheDocument();
    expect(
      within(entry).getByRole("button", { name: "Delete" }),
    ).toBeInTheDocument();
  });

  it("shows stage changes read-only with stage labels", async () => {
    show([
      {
        ...base,
        id: 2,
        kind: "stage_change",
        description: "x",
        from_stage: "new",
        to_stage: "qualified",
      },
    ]);
    const entry = (
      await screen.findByText("Moved from New to Qualified")
    ).closest("li")!;
    expect(within(entry).queryByRole("button")).toBeNull();
  });

  it("shows follow-up chips for due, overdue and done", async () => {
    show([
      { ...base, id: 1, description: "Due one", follow_up_on: "2999-12-31" },
      {
        ...base,
        id: 2,
        description: "Late one",
        follow_up_on: "2000-01-01",
        follow_up_overdue: true,
      },
      {
        ...base,
        id: 3,
        description: "Done one",
        follow_up_on: "2000-01-01",
        follow_up_done: true,
      },
    ]);
    expect(
      await screen.findByText("Follow up 31 Dec 2999"),
    ).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    show([]);
    expect(await screen.findByText(/No activity yet/)).toBeInTheDocument();
  });

  it("edits and deletes an activity", async () => {
    const { calls } = mockApi({
      "GET /deals/5/timeline": {
        items: [base],
        total: 1,
        page: 1,
        page_size: 50,
      },
      "DELETE /activities/1": { status: 204, body: null },
    });
    renderWithProviders(<Timeline kind="deals" id={5} />);
    await screen.findByText("Discussed scope");
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Description")).toHaveValue("Discussed scope");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete activity" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete activity" }),
    );
    expect(await screen.findByText("Discussed scope")).toBeInTheDocument();
    expect(
      calls.some((c) => c.method === "DELETE" && c.path === "/activities/1"),
    ).toBe(true);
  });
});
