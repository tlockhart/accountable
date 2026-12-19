import { api, expect, openDrawer, resetData, row, test, withRestartedBackend } from "./helpers";
import { execFileSync } from "node:child_process";
import { E2E } from "./playwright.config";

test.describe("start (criterion 1)", () => {
  test("opens on the dashboard with sample data on every screen", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
    for (const [link, heading] of [
      ["Organizations", "Organizations"],
      ["Contacts", "Contacts"],
      ["Deals", "Deals"],
      ["Pipeline", "Pipeline"],
    ]) {
      await page.getByRole("navigation").getByRole("link", { name: link }).click();
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    }
    await page.goto("/organizations");
    await expect(page.getByRole("row")).toHaveCount(13); // 12 organizations and the heading row
    await page.goto("/contacts");
    await expect(page.getByText("1–30 of 30")).toBeVisible();
    await page.goto("/deals");
    await expect(page.getByText("1–40 of 40")).toBeVisible();
  });
});

test.describe("organizations (criteria 2, 8)", () => {
  test("add, search, sort, edit and delete", async ({ page }) => {
    await page.goto("/organizations");

    const dialog = await openDrawer(page, "Add organization");
    await dialog.getByLabel("Name").fill("Zed Industries");
    await dialog.getByLabel("Website").fill("zed.example.com");
    await dialog.getByLabel("Industry").fill("Mining");
    await dialog.getByRole("button", { name: "Add organization" }).click();
    await expect(dialog).toBeHidden();

    await page.getByLabel("Search organizations").fill("zed");
    await expect(row(page, "Zed Industries")).toBeVisible();
    await expect(row(page, "Zed Industries")).toContainText("https://zed.example.com");
    await expect(page.getByRole("row")).toHaveCount(2);

    await page.getByLabel("Search organizations").fill("mining"); // industry is searched too
    await expect(row(page, "Zed Industries")).toBeVisible();

    await row(page, "Zed Industries").getByRole("button", { name: "Edit" }).click();
    const edit = page.getByRole("dialog");
    await edit.getByLabel("Name").fill("Zed Industries Ltd");
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(row(page, "Zed Industries Ltd")).toBeVisible();

    await row(page, "Zed Industries Ltd").getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Deleting Zed Industries Ltd clears it from 0 deals. Nothing else is deleted.");
    await confirm.getByRole("button", { name: "Delete organization" }).click();
    await expect(page.getByText("No organizations match that search.")).toBeVisible();
  });

  test("sorts both ways", async ({ page }) => {
    await page.goto("/organizations");
    await expect(page.locator("tbody tr")).toHaveCount(12);
    const names = () => page.locator("tbody tr td:first-child").allInnerTexts();
    const header = page.getByRole("button", { name: /^Name/ });
    expect((await names())[0]).toBe("Brightline Dental");
    await header.click();
    await expect(page.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
    await expect(page.locator("tbody tr td:first-child").first()).toHaveText("Tidewater Health");
    await page.getByRole("button", { name: /^Open value/ }).click();
    await expect(page.getByRole("columnheader", { name: /Open value/ })).toHaveAttribute("aria-sort", "ascending");
  });

  test("required name and website errors", async ({ page }) => {
    await page.goto("/organizations");
    const dialog = await openDrawer(page, "Add organization");
    await dialog.getByLabel("Website").fill("not a url");
    await dialog.getByRole("button", { name: "Add organization" }).click();
    await expect(dialog.getByText("Name is required")).toBeVisible();
    await expect(dialog.getByText("Enter a valid website address")).toBeVisible();
  });

  test("a duplicate name warns, and Save anyway saves it", async ({ page }) => {
    await page.goto("/organizations");
    const dialog = await openDrawer(page, "Add organization");
    await dialog.getByLabel("Name").fill("northwind traders");
    await dialog.getByRole("button", { name: "Add organization" }).click();
    await expect(dialog.getByText("An organization named northwind traders already exists.")).toBeVisible();
    await dialog.getByRole("button", { name: "Save anyway" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("1–13 of 13")).toBeVisible();
  });

  test("an organization with contacts can't be deleted, and the dialog lists them", async ({ page }) => {
    await page.goto("/organizations");
    await row(page, "Northwind Traders").getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Northwind Traders has 3 contacts. Move or delete them first.");
    await expect(confirm.getByRole("link")).toHaveCount(3);
    await expect(confirm.getByRole("button", { name: "Delete organization" })).toHaveCount(0);
  });
});

test.describe("contacts (criteria 2, 8)", () => {
  test("add, edit and delete with validation", async ({ page }) => {
    await page.goto("/contacts");
    const dialog = await openDrawer(page, "Add contact");
    await dialog.getByLabel("Name").fill("Pat Newcomer");
    await dialog.getByLabel("Email").fill("not-an-email");
    await dialog.getByRole("button", { name: "Add contact" }).click();
    await expect(dialog.getByText("Enter a valid email address")).toBeVisible();
    await expect(dialog.getByText("Choose an organization")).toBeVisible();

    await dialog.getByRole("combobox", { name: "Organization", exact: true }).selectOption({ label: "Lumen Studio" });
    await dialog.getByLabel("Email").fill("pat@lumenstudio.io");
    await dialog.getByLabel("Status").selectOption("customer");
    await dialog.getByRole("button", { name: "Add contact" }).click();
    await expect(dialog).toBeHidden();

    await page.getByLabel("Search contacts").fill("pat@lumen");
    await expect(row(page, "Pat Newcomer")).toContainText("Customer");

    await row(page, "Pat Newcomer").getByRole("button", { name: "Edit" }).click();
    await page.getByRole("dialog").getByLabel("Job title").fill("Buyer");
    await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
    await expect(row(page, "Pat Newcomer")).toContainText("Buyer");

    await row(page, "Pat Newcomer").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Deleting Pat Newcomer clears them from 0 deals");
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete contact" }).click();
    await expect(page.getByText("No contacts match those filters.")).toBeVisible();
  });

  test("a duplicate email warns and can be saved anyway", async ({ page }) => {
    const [existing] = (await api.get<{ items: { email: string; organization_id: number }[] }>("/contacts?page_size=1")).items;
    await page.goto("/contacts");
    const dialog = await openDrawer(page, "Add contact");
    await dialog.getByLabel("Name").fill("Twin");
    await dialog.getByLabel("Email").fill(existing.email.toUpperCase());
    await dialog.getByRole("combobox", { name: "Organization", exact: true }).selectOption({ index: 1 });
    await dialog.getByRole("button", { name: "Add contact" }).click();
    await expect(dialog.getByText(/already exists/)).toBeVisible();
    await dialog.getByRole("button", { name: "Save anyway" }).click();
    await expect(dialog).toBeHidden();
  });
});

test.describe("deals (criteria 2, 8)", () => {
  test("add with the stage default, edit and delete", async ({ page }) => {
    await page.goto("/deals");
    const dialog = await openDrawer(page, "Add deal");
    await dialog.getByLabel("Name").fill("Brand new deal");
    await dialog.getByLabel("Value (US$)").fill("48,000");
    await dialog.getByLabel("Stage").selectOption("proposal");
    await dialog.getByRole("button", { name: "Add deal" }).click();
    await expect(dialog).toBeHidden();

    await page.getByLabel("Search deals").fill("brand new");
    await expect(row(page, "Brand new deal")).toContainText("US$48,000");
    await expect(row(page, "Brand new deal")).toContainText("40%");

    await row(page, "Brand new deal").getByRole("button", { name: "Edit" }).click();
    const edit = page.getByRole("dialog");
    await edit.getByLabel("Stage").selectOption("won");
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(row(page, "Brand new deal")).toContainText("100%");
    await expect(row(page, "Brand new deal")).toContainText("Won");

    await row(page, "Brand new deal").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Deleting Brand new deal also deletes its 1 activity.");
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete deal" }).click();
    await expect(page.getByText("No deals match those filters.")).toBeVisible();
  });

  test("negative value and bad probability are refused", async ({ page }) => {
    await page.goto("/deals");
    const dialog = await openDrawer(page, "Add deal");
    await dialog.getByLabel("Name").fill("Bad numbers");
    await dialog.getByLabel("Value (US$)").fill("-1");
    await dialog.getByLabel("Probability (%)").fill("150");
    await dialog.getByRole("button", { name: "Add deal" }).click();
    await expect(dialog.getByText("Value must be zero or more")).toBeVisible();
    await expect(dialog.getByText("Probability must be a whole number from 0 to 100")).toBeVisible();
  });

  test("the contact list follows the chosen organization", async ({ page }) => {
    await page.goto("/deals");
    const dialog = await openDrawer(page, "Add deal");
    await expect(dialog.getByRole("combobox", { name: "Main contact", exact: true })).toBeDisabled();
    await dialog.getByRole("combobox", { name: "Organization", exact: true }).selectOption({ label: "Lumen Studio" });
    const contacts = dialog.getByRole("combobox", { name: "Main contact", exact: true });
    await expect(contacts).toBeEnabled();
    const owners = await api.get<{ id: number; name: string }[]>("/options/contacts?organization_id=" + (await api.get<{ id: number }[]>("/options/organizations?q=Lumen"))[0].id);
    await expect(contacts.locator("option")).toHaveCount(owners.length + 1);
  });

  test("the stage filter", async ({ page }) => {
    await page.goto("/deals");
    await page.getByLabel("Filter by stage").selectOption("won");
    await expect(page.getByText("1–8 of 8")).toBeVisible();
    await expect(page.locator("tbody tr").first()).toContainText("Won");
  });

  test("paging shows 50 rows at a time", async ({ page }) => {
    for (let i = 0; i < 15; i++) await api.post("/deals", { name: `Extra ${i}` });
    await page.goto("/deals");
    await expect(page.getByText("1–50 of 55")).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText("51–55 of 55")).toBeVisible();
  });
});

test.describe("persistence and reset (criterion 2)", () => {
  test("changes survive a refresh and an app restart; npm run seed brings the sample data back", async ({ page }) => {
    await page.goto("/organizations");
    const dialog = await openDrawer(page, "Add organization");
    await dialog.getByLabel("Name").fill("Persistent Co");
    await dialog.getByRole("button", { name: "Add organization" }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await page.getByLabel("Search organizations").fill("persistent");
    await expect(row(page, "Persistent Co")).toBeVisible();

    await withRestartedBackend(async (restartedApi) => {
      const body = (await (await fetch(`${restartedApi}/organizations?q=persistent`)).json()) as { total: number };
      expect(body.total).toBe(1);
    });

    execFileSync("npm", ["run", "seed"], { cwd: process.cwd(), env: { ...process.env, ACCOUNTABLE_DB: E2E.db }, stdio: "ignore" });
    await page.reload();
    await page.getByLabel("Search organizations").fill("persistent");
    await expect(page.getByText("No organizations match that search.")).toBeVisible();
    await page.getByLabel("Search organizations").fill("");
    await expect(page.getByText("1–12 of 12")).toBeVisible();
    resetData();
  });
});
