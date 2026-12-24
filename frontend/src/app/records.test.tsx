import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { mockApi, renderWithProviders } from "../test/utils";
import { OrganizationsPage } from "../features/organizations/pages/OrganizationsPage";
import { OrganizationDetailPage } from "../features/organizations/pages/OrganizationDetailPage";
import { ContactsPage } from "../features/contacts/pages/ContactsPage";
import { ContactDetailPage } from "../features/contacts/pages/ContactDetailPage";
import { DealsPage } from "../features/deals/pages/DealsPage";

const deal = {
  id: 3,
  name: "Website",
  organization_id: 1,
  organization_name: "Acme",
  contact_id: 2,
  contact_name: "Jo",
  stage: "proposal",
  value_cents: 50000,
  probability: 40,
  close_date: "2999-01-15",
  late: false,
};
const contact = {
  id: 2,
  name: "Jo",
  organization_id: 1,
  organization_name: "Acme",
  job_title: "Manager",
  email: "jo@example.com",
  phone: "123",
  status: "lead",
  deals: [deal],
  deals_count: 1,
};
const organization = {
  id: 1,
  name: "Acme",
  website: "https://example.com",
  industry: "Retail",
  notes: "Notes",
  contacts_count: 1,
  open_deals_count: 1,
  open_value_cents: 50000,
  contacts: [contact],
  deals: [deal],
};
const page = (item: unknown) => ({
  items: [item],
  total: 1,
  page: 1,
  page_size: 50,
});
const emptyTimeline = { items: [], total: 0, page: 1, page_size: 50 };

describe("record pages", () => {
  it("shows organizations and allows editing and adding", async () => {
    mockApi({ "GET /organizations": page(organization) });
    renderWithProviders(<OrganizationsPage />);
    expect(await screen.findByRole("link", { name: "Acme" })).toHaveAttribute(
      "href",
      "/organizations/1",
    );
    expect(screen.getByText("Retail")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Acme");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Add organization" }),
    );
    expect(screen.getByLabelText("Name")).toHaveValue("");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows contacts, filters by status and deletes a contact", async () => {
    const { calls } = mockApi({
      "GET /contacts": page(contact),
      "GET /contacts/2/delete-impact": {
        name: "Jo",
        deals_count: 1,
        activities_cleared_count: 0,
        activities_deleted_count: 0,
      },
      "DELETE /contacts/2": { status: 204, body: null },
    });
    renderWithProviders(<ContactsPage />);
    expect(await screen.findByRole("link", { name: "Jo" })).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText("Filter by status"),
      "lead",
    );
    await waitFor(() =>
      expect(calls.some((c) => c.path.includes("status=lead"))).toBe(true),
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete contact",
    });
    expect(
      await within(dialog).findByText(/clears them from 1 deal/),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete contact" }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === "DELETE")).toBe(true),
    );
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
  });

  it("shows deals, filters and opens the edit form", async () => {
    const { calls } = mockApi({ "GET /deals": page(deal) });
    renderWithProviders(<DealsPage />);
    expect(
      await screen.findByRole("link", { name: "Website" }),
    ).toBeInTheDocument();
    expect(screen.getByText("US$500")).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText("Filter by stage"),
      "proposal",
    );
    await waitFor(() =>
      expect(calls.some((c) => c.path.includes("stage=proposal"))).toBe(true),
    );
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Website");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  });

  it("shows organization relationships and opens linked creation forms", async () => {
    mockApi({
      "GET /organizations/1": organization,
      "GET /organizations/1/timeline": emptyTimeline,
    });
    renderWithProviders(<OrganizationDetailPage />, {
      route: "/organizations/1",
      path: "/organizations/:id",
    });
    expect(
      await screen.findByRole("heading", { name: "Acme" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Jo" })).toHaveAttribute(
      "href",
      "/contacts/2",
    );
    expect(screen.getByRole("link", { name: "Website" })).toHaveAttribute(
      "href",
      "/deals/3",
    );
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(
      screen.getByRole("dialog", { name: "Add contact" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(
      screen.getByRole("dialog", { name: "Add deal" }),
    ).toBeInTheDocument();
  });

  it("shows contact relationships and opens an activity", async () => {
    mockApi({
      "GET /contacts/2": contact,
      "GET /contacts/2/timeline": emptyTimeline,
    });
    renderWithProviders(<ContactDetailPage />, {
      route: "/contacts/2",
      path: "/contacts/:id",
    });
    expect(
      await screen.findByRole("heading", { name: "Jo" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Acme" })).toHaveAttribute(
      "href",
      "/organizations/1",
    );
    expect(screen.getByRole("link", { name: "Website" })).toHaveAttribute(
      "href",
      "/deals/3",
    );
    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    expect(
      screen.getByRole("dialog", { name: "Log activity" }),
    ).toBeInTheDocument();
  });

  it("edits a contact and saves changed details", async () => {
    const { calls } = mockApi({
      "GET /contacts": page(contact),
      "GET /contacts/2": contact,
      "PATCH /contacts/2": contact,
    });
    renderWithProviders(<ContactsPage />);
    await screen.findByRole("link", { name: "Jo" });
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.clear(screen.getByLabelText("Phone"));
    await userEvent.type(screen.getByLabelText("Phone"), "456");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({
        phone: "456",
        organization_id: 1,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("blocks deleting an organization with contacts", async () => {
    mockApi({
      "GET /organizations": page(organization),
      "GET /organizations/1/delete-impact": {
        name: "Acme",
        blocked: true,
        contacts: [{ id: 2, name: "Jo" }],
        contacts_count: 1,
        deals_count: 1,
      },
    });
    renderWithProviders(<OrganizationsPage />);
    await screen.findByRole("link", { name: "Acme" });
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete organization",
    });
    expect(
      await within(dialog).findByText(/Move or delete them first/),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Delete organization" }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Close" }),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("reports a deal deletion error and allows retry", async () => {
    let attempts = 0;
    mockApi({
      "GET /deals": page(deal),
      "GET /deals/3/delete-impact": { name: "Website", activities_count: 2 },
      "DELETE /deals/3": () =>
        ++attempts === 1
          ? { status: 500, body: { detail: "Delete failed", fields: {} } }
          : { status: 204, body: null },
    });
    renderWithProviders(<DealsPage />);
    await screen.findByRole("link", { name: "Website" });
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete deal",
    });
    expect(
      await within(dialog).findByText(/also deletes its 2 activities/),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete deal" }),
    );
    expect(
      await within(dialog).findByText("Delete failed"),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete deal" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(attempts).toBe(2);
  });

  it("opens organization detail edit and delete controls", async () => {
    mockApi({
      "GET /organizations/1": organization,
      "GET /organizations/1/timeline": emptyTimeline,
      "GET /organizations/1/delete-impact": {
        name: "Acme",
        blocked: false,
        contacts: [],
        contacts_count: 0,
        deals_count: 1,
      },
    });
    renderWithProviders(<OrganizationDetailPage />, {
      route: "/organizations/1",
      path: "/organizations/:id",
    });
    await screen.findByRole("heading", { name: "Acme" });
    await userEvent.click(
      screen.getByRole("button", { name: "Edit organization" }),
    );
    expect(screen.getByLabelText("Name")).toHaveValue("Acme");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Delete organization" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      await within(dialog).findByText(/clears it from 1 deal/),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
  });

  it("opens contact detail edit and delete controls", async () => {
    mockApi({
      "GET /contacts/2": contact,
      "GET /contacts/2/timeline": emptyTimeline,
      "GET /contacts/2/delete-impact": {
        name: "Jo",
        deals_count: 1,
        activities_cleared_count: 0,
        activities_deleted_count: 0,
      },
    });
    renderWithProviders(<ContactDetailPage />, {
      route: "/contacts/2",
      path: "/contacts/:id",
    });
    await screen.findByRole("heading", { name: "Jo" });
    await userEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Jo");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Delete contact" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      await within(dialog).findByText(/clears them from 1 deal/),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
  });
});
