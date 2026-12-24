import { screen, waitFor, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { mockApi, renderWithProviders, type FetchCall } from "../../test/utils";
import { OrganizationForm } from "./components/OrganizationForm";
import { OrganizationDeleteMessage } from "./components/OrganizationDeleteMessage";
import { ContactDeleteMessage } from "../contacts/components/ContactDeleteMessage";
import { DealDeleteMessage } from "../deals/components/DeleteDealDialog";
import { MemoryRouter } from "react-router-dom";

describe("organization form", () => {
  it("shows required and website errors without calling the server", async () => {
    const { calls } = mockApi({});
    renderWithProviders(<OrganizationForm onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText("Website"), "not a url");
    await userEvent.click(
      screen.getByRole("button", { name: "Add organization" }),
    );
    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(
      screen.getByText("Enter a valid website address"),
    ).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("shows the duplicate warning and saves anyway when asked", async () => {
    const onClose = vi.fn();
    const confirmed: unknown[] = [];
    const { calls } = mockApi({
      "POST /organizations": (call: FetchCall) => {
        const body = call.body as { confirm_duplicate: boolean };
        confirmed.push(body.confirm_duplicate);
        return body.confirm_duplicate
          ? { status: 201, body: { id: 5, name: "Acme Ltd", warnings: [] } }
          : {
              status: 409,
              body: {
                detail: "Possible duplicate",
                fields: {},
                warnings: ["An organization named Acme Ltd already exists."],
              },
            };
      },
    });
    renderWithProviders(<OrganizationForm onClose={onClose} />);
    await userEvent.type(screen.getByLabelText("Name"), "Acme Ltd");
    await userEvent.click(
      screen.getByRole("button", { name: "Add organization" }),
    );
    expect(
      await screen.findByText("An organization named Acme Ltd already exists."),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save anyway" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(confirmed).toEqual([false, true]);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
  });

  it("shows server field errors under the field", async () => {
    mockApi({
      "POST /organizations": {
        status: 422,
        body: {
          detail: "Some fields need attention",
          fields: { website: "Enter a valid website address" },
        },
      },
    });
    renderWithProviders(<OrganizationForm onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText("Name"), "Acme");
    await userEvent.click(
      screen.getByRole("button", { name: "Add organization" }),
    );
    expect(
      await screen.findByText("Enter a valid website address"),
    ).toBeInTheDocument();
  });
});

describe("delete messages", () => {
  const wrap = (ui: React.ReactElement) =>
    render(<MemoryRouter>{ui}</MemoryRouter>);

  it("organization without contacts says what is cleared", () => {
    wrap(
      <OrganizationDeleteMessage
        impact={{
          name: "Acme Ltd",
          blocked: false,
          contacts: [],
          contacts_count: 0,
          deals_count: 3,
        }}
      />,
    );
    expect(
      screen.getByText(
        "Deleting Acme Ltd clears it from 3 deals. Nothing else is deleted.",
      ),
    ).toBeInTheDocument();
  });

  it("organization with contacts is blocked and lists them with links", () => {
    wrap(
      <OrganizationDeleteMessage
        impact={{
          name: "Acme Ltd",
          blocked: true,
          contacts: [
            { id: 7, name: "Jo Bloggs" },
            { id: 8, name: "Sam Lee" },
          ],
          contacts_count: 2,
          deals_count: 1,
        }}
      />,
    );
    expect(
      screen.getByText("Acme Ltd has 2 contacts. Move or delete them first."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Jo Bloggs" })).toHaveAttribute(
      "href",
      "/contacts/7",
    );
  });

  it("contact says how many deals and activities are cleared or deleted", () => {
    wrap(
      <ContactDeleteMessage
        impact={{
          name: "Jo Bloggs",
          deals_count: 2,
          activities_cleared_count: 1,
          activities_deleted_count: 3,
        }}
      />,
    );
    expect(
      screen.getByText(
        "Deleting Jo Bloggs clears them from 2 deals and 1 activity.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "It also deletes 3 activities that belong only to them.",
      ),
    ).toBeInTheDocument();
  });

  it("deal gives the activity count", () => {
    wrap(
      <DealDeleteMessage
        impact={{ name: "Website redesign", activities_count: 7 }}
      />,
    );
    expect(
      screen.getByText(
        "Deleting Website redesign also deletes its 7 activities.",
      ),
    ).toBeInTheDocument();
  });
});
