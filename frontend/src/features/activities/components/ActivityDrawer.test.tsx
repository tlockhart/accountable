import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Activity } from "../../../shared/api/types";
import { mockApi, renderWithProviders } from "../../../test/utils";
import { ActivityDrawer } from "./ActivityDrawer";

const saved = { id: 9 };
const deal = {
  id: 5,
  name: "Website rebuild",
  organization_id: 2,
  contact_id: 7,
  contact_name: "Ana Silva",
};

const existing: Activity = {
  id: 3,
  kind: "email",
  deal_id: 5,
  deal_name: "Website rebuild",
  contact_id: 7,
  contact_name: "Ana Silva",
  description: "Sent quote",
  occurred_at: "2026-03-12T10:00:00Z",
  follow_up_on: "2026-03-20",
  follow_up_done: false,
  follow_up_overdue: false,
  from_stage: null,
  to_stage: null,
};

describe("ActivityDrawer", () => {
  it("logs from a deal with deal_id and the deal's contact", async () => {
    const { calls } = mockApi({
      "POST /activities": saved,
      "GET /options/contacts": [{ id: 7, name: "Ana Silva" }],
    });
    renderWithProviders(<ActivityDrawer deal={deal} onClose={() => {}} />);
    await userEvent.type(
      screen.getByLabelText("Description"),
      "Called about pricing",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Save activity" }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === "POST")).toBe(true),
    );
    const body = calls.find((c) => c.method === "POST")!.body as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({
      kind: "note",
      deal_id: 5,
      contact_id: 7,
      description: "Called about pricing",
    });
    expect(body.follow_up_on).toBeNull();
  });

  it("lets the user clear the contact", async () => {
    const { calls } = mockApi({
      "POST /activities": saved,
      "GET /options/contacts": [{ id: 7, name: "Ana Silva" }],
    });
    renderWithProviders(<ActivityDrawer deal={deal} onClose={() => {}} />);
    await userEvent.selectOptions(screen.getByLabelText("Contact"), "");
    await userEvent.type(screen.getByLabelText("Description"), "Internal note");
    await userEvent.click(
      screen.getByRole("button", { name: "Save activity" }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === "POST")).toBe(true),
    );
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({
      deal_id: 5,
      contact_id: null,
    });
  });

  it("logs from a contact with contact_id only", async () => {
    const { calls } = mockApi({ "POST /activities": saved });
    renderWithProviders(
      <ActivityDrawer
        contact={{ id: 7, name: "Ana Silva" }}
        onClose={() => {}}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText("Type"), "call");
    await userEvent.type(screen.getByLabelText("Description"), "Intro call");
    await userEvent.type(screen.getByLabelText("Follow-up date"), "2026-04-01");
    await userEvent.click(
      screen.getByRole("button", { name: "Save activity" }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === "POST")).toBe(true),
    );
    const body = calls.find((c) => c.method === "POST")!.body as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({
      kind: "call",
      contact_id: 7,
      follow_up_on: "2026-04-01",
    });
    expect(body).not.toHaveProperty("deal_id");
  });

  it("requires a description", async () => {
    const { calls } = mockApi({});
    renderWithProviders(
      <ActivityDrawer
        contact={{ id: 7, name: "Ana Silva" }}
        onClose={() => {}}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Save activity" }),
    );
    expect(
      await screen.findByText("Description is required"),
    ).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("shows Follow-up done only when editing, and sends it", async () => {
    const { calls } = mockApi({
      "PATCH /activities/3": saved,
      "GET /options/contacts": [{ id: 7, name: "Ana Silva" }],
    });
    const { unmount } = renderWithProviders(
      <ActivityDrawer contact={{ id: 7, name: "Ana" }} onClose={() => {}} />,
    );
    expect(screen.queryByLabelText("Follow-up done")).toBeNull();
    unmount();

    renderWithProviders(
      <ActivityDrawer
        activity={existing}
        organizationId={2}
        onClose={() => {}}
      />,
    );
    await userEvent.click(screen.getByLabelText("Follow-up done"));
    await userEvent.click(
      screen.getByRole("button", { name: "Save activity" }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === "PATCH")).toBe(true),
    );
    expect(calls.find((c) => c.method === "PATCH")!.body).toMatchObject({
      kind: "email",
      description: "Sent quote",
      follow_up_done: true,
      contact_id: 7,
    });
  });
});
