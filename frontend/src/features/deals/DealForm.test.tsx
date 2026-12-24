import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { mockApi, renderWithProviders } from "../../test/utils";
import { DealForm } from "./components/DealForm";

const orgs = [
  { id: 1, name: "Acme Ltd" },
  { id: 2, name: "Beta Co" },
];

describe("deal form", () => {
  it("limits the contact picker to the chosen organization", async () => {
    const { calls } = mockApi({
      "GET /options/organizations": orgs,
      "GET /options/contacts": [{ id: 9, name: "Jo Bloggs" }],
    });
    renderWithProviders(<DealForm onClose={() => {}} />);
    expect(screen.getByLabelText("Main contact")).toBeDisabled();
    await screen.findByRole("option", { name: "Acme Ltd" });
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "1");
    await screen.findByRole("option", { name: "Jo Bloggs" });
    expect(
      calls.some(
        (c) =>
          c.path.startsWith("/options/contacts") &&
          c.path.includes("organization_id=1"),
      ),
    ).toBe(true);
    expect(screen.getByLabelText("Main contact")).toBeEnabled();
  });

  it("checks value and probability before sending", async () => {
    const { calls } = mockApi({ "GET /options/organizations": orgs });
    renderWithProviders(<DealForm onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText("Name"), "Big deal");
    await userEvent.type(screen.getByLabelText("Value (US$)"), "-5");
    await userEvent.type(screen.getByLabelText("Probability (%)"), "101");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(
      await screen.findByText("Value must be zero or more"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Probability must be a whole number from 0 to 100"),
    ).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("sends cents, and leaves probability out so the stage default applies", async () => {
    const { calls } = mockApi({
      "GET /options/organizations": orgs,
      "POST /deals": { status: 201, body: { id: 3, name: "Big deal" } },
    });
    renderWithProviders(
      <DealForm defaults={{ stage: "proposal" }} onClose={() => {}} />,
    );
    expect(screen.getByLabelText("Stage")).toHaveValue("proposal");
    await userEvent.type(screen.getByLabelText("Name"), "Big deal");
    await userEvent.type(screen.getByLabelText("Value (US$)"), "48,000");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === "POST")).toBe(true),
    );
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toMatchObject({
      name: "Big deal",
      stage: "proposal",
      value_cents: 4_800_000,
    });
    expect(post.body).not.toHaveProperty("probability");
  });
});
