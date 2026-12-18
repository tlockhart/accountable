import { api, expect, openDrawer, row, test } from "./helpers";
import { card, cardNames, column, drag, expectCount } from "./pipeline-helpers";

type Deal = { id: number; name: string; stage: string };

test.describe("filters and links (criterion 3)", () => {
  test("contact status filter", async ({ page }) => {
    await page.goto("/contacts");
    await page.getByLabel("Filter by status").selectOption("customer");
    await expect(page.getByText("1–10 of 10")).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(10);
  });

  test("organization page shows linked records and adds a contact and a deal", async ({ page }) => {
    await page.goto("/organizations");
    await row(page, "Northwind Traders").getByRole("link", { name: "Northwind Traders" }).click();
    await expect(page.getByRole("heading", { name: "Northwind Traders", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Contacts/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Deals/ })).toBeVisible();

    const contact = await openDrawer(page, "Add contact");
    await contact.getByLabel("Name").fill("New Northwind Person");
    await contact.getByRole("button", { name: "Add contact" }).click();
    await expect(contact).toBeHidden();
    await expect(page.getByRole("link", { name: "New Northwind Person" })).toBeVisible();

    const deal = await openDrawer(page, "Add deal");
    await deal.getByLabel("Name").fill("Northwind expansion");
    await deal.getByRole("button", { name: "Add deal" }).click();
    await expect(deal).toBeHidden();
    await expect(page.getByRole("link", { name: "Northwind expansion" })).toBeVisible();
  });

  test("detail pages link to each other and can be refreshed", async ({ page }) => {
    await page.goto("/deals/1");
    const org = page.getByRole("link").filter({ hasText: /Redwood Accounting|Northwind|Harbor|Lumen|Cobalt|Pinecrest|Orchard|Keystone|Fernhill|Brightline|Summit|Tidewater/ }).first();
    await org.click();
    await expect(page).toHaveURL(/\/organizations\/\d+/);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("pipeline (criterion 4)", () => {
  test("drag a card to another column and keep it after a refresh", async ({ page }) => {
    await page.goto("/pipeline");
    const from = column(page, "New");
    const to = column(page, "Qualified");
    await expect(from.getByRole("article")).toHaveCount(8);
    const before = await to.innerText();
    await drag(page, card(page, "Training package 1"), to.getByRole("article").first(), "top");
    await expect(to.getByRole("article")).toHaveCount(8);
    await expect(from.getByRole("article")).toHaveCount(7);
    expect(await to.innerText()).not.toBe(before); // totals changed at once
    await expect(to.getByRole("article").first()).toContainText("Training package 1");
    await expect(to.getByRole("article").first()).toContainText("20%");

    await page.reload();
    await expect(column(page, "Qualified").getByRole("article").first()).toContainText("Training package 1");
    await expect(column(page, "New").getByRole("article")).toHaveCount(7);
  });

  test("drag within a column and keep the order after a refresh", async ({ page }) => {
    await page.goto("/pipeline");
    const col = column(page, "New");
    await expectCount(col, 8);
    const before = await cardNames(col);
    await drag(page, card(page, before[0]), col.getByRole("article").nth(2), "bottom");
    await expect.poll(async () => (await cardNames(col)).indexOf(before[0])).toBeGreaterThan(0);
    const after = await cardNames(col);
    expect(after).toHaveLength(before.length);
    await page.reload();
    await expect(column(page, "New").getByRole("article")).toHaveCount(before.length);
    expect(await cardNames(column(page, "New"))).toEqual(after);
  });

  test("the Move to stage menu moves a card and updates the totals", async ({ page }) => {
    await page.goto("/pipeline");
    const won = column(page, "Won");
    const before = await won.innerText();
    await page.getByLabel("Move Training package 1 to stage").selectOption({ label: "Won" });
    await expect(won.getByRole("article").filter({ hasText: "Training package 1" })).toBeVisible();
    await expect(won.getByRole("article").filter({ hasText: "Training package 1" })).toContainText("100%");
    expect(await won.innerText()).not.toBe(before);
    await page.reload();
    await expect(column(page, "Won").getByRole("article").filter({ hasText: "Training package 1" })).toBeVisible();
  });

  test("keyboard: Space picks up, arrows move, Space drops", async ({ page }) => {
    await page.goto("/pipeline");
    const first = card(page, "Training package 1");
    await first.focus();
    for (const key of ["Space", "ArrowDown", "ArrowDown", "Space"]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(250); // dnd-kit reads layout between key presses
    }
    await expect.poll(async () => (await cardNames(column(page, "New"))).indexOf("Training package 1")).toBeGreaterThan(0);
  });

  test("a failed move puts the card back and shows a message", async ({ page }) => {
    await page.goto("/pipeline");
    await page.route("**/api/deals/*/move", (route) => route.fulfill({ status: 500, body: JSON.stringify({ detail: "boom", fields: {} }) }));
    await page.getByLabel("Move Training package 1 to stage").selectOption({ label: "Won" });
    await expect(page.getByRole("alert").filter({ hasText: "back where it was" })).toBeVisible();
    await expect(column(page, "New").getByRole("article").filter({ hasText: "Training package 1" })).toBeVisible();
  });

  test("add a deal from a column starts at that stage", async ({ page }) => {
    await page.goto("/pipeline");
    await page.getByRole("button", { name: "Add deal to Proposal" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Stage")).toHaveValue("proposal");
    await dialog.getByLabel("Name").fill("Column deal");
    await dialog.getByRole("button", { name: "Add deal" }).click();
    await expect(column(page, "Proposal").getByRole("article").filter({ hasText: "Column deal" })).toBeVisible();
  });

  test("late cards are marked with a word", async ({ page }) => {
    await page.goto("/pipeline");
    await expect(column(page, "New").getByText("Late", { exact: true }).first()).toBeVisible();
    await expect(column(page, "Won").getByText("Late", { exact: true })).toHaveCount(0);
  });

  test("columns show 50 cards at a time", async ({ page }) => {
    for (let i = 0; i < 55; i++) await api.post("/deals", { name: `Bulk ${String(i).padStart(2, "0")}` });
    await page.goto("/pipeline");
    const col = column(page, "New");
    await expectCount(col, 50);
    await expect(col.getByText("1–50 of 63")).toBeVisible();
    await col.getByRole("button", { name: "Next" }).click();
    await expect(col.getByText("51–63 of 63")).toBeVisible();
    await expectCount(col, 13);
  });

  test("dropping on a column's second page is placed on that page", async ({ page }) => {
    const deals = await api.get<{ items: Deal[] }>("/deals?stage=won&page_size=1");
    expect(deals.items).toHaveLength(1);
    for (let i = 0; i < 55; i++) await api.post("/deals", { name: `Bulk ${String(i).padStart(2, "0")}` });
    await page.setViewportSize({ width: 1440, height: 2600 }); // both cards must be on screen to drag
    await page.goto("/pipeline");
    const col = column(page, "New");
    await col.getByRole("button", { name: "Next" }).click();
    await expectCount(col, 13);
    await drag(page, card(page, deals.items[0].name), col.getByRole("article").nth(3), "top");
    await expect(col.getByRole("article").filter({ hasText: deals.items[0].name })).toBeVisible();
  });
});
