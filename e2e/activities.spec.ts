import { api, expect, test } from "./helpers";
import { column } from "./pipeline-helpers";

type Created = { id: number };

async function logActivity(page: import("@playwright/test").Page, type: string, description: string, extra: { followUp?: string } = {}) {
  await page.getByRole("button", { name: "Log activity", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Type").selectOption(type);
  await dialog.getByLabel("Description").fill(description);
  if (extra.followUp) await dialog.getByLabel("Follow-up date").fill(extra.followUp);
  await dialog.getByRole("button", { name: "Save activity" }).click();
  await expect(dialog).toBeHidden();
}

const isoDay = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

test.describe("activities (criterion 5)", () => {
  test("log a note, a call and an email from a deal, newest first", async ({ page }) => {
    const deal = await api.post<Created>("/deals", { name: "Activity deal" });
    await page.goto(`/deals/${deal.id}`);
    await logActivity(page, "note", "First note");
    await logActivity(page, "call", "Second call");
    await logActivity(page, "email", "Third email");
    const entries = page.getByRole("listitem").filter({ hasText: /First note|Second call|Third email/ });
    await expect(entries).toHaveCount(3);
    await expect(entries.first()).toContainText("Third email");
    await expect(entries.last()).toContainText("First note");
  });

  test("log activities from a contact", async ({ page }) => {
    await page.goto("/contacts");
    await page.locator("tbody tr").first().getByRole("link").first().click();
    await logActivity(page, "call", "Rang them about renewal");
    await expect(page.getByText("Rang them about renewal")).toBeVisible();
  });

  test("a deal log links the main contact", async ({ page }) => {
    const orgs = await api.get<{ id: number }[]>("/options/organizations?q=Lumen");
    const contacts = await api.get<{ id: number; name: string }[]>(`/options/contacts?organization_id=${orgs[0].id}`);
    const deal = await api.post<Created>("/deals", { name: "Linked deal", organization_id: orgs[0].id, contact_id: contacts[0].id });
    await page.goto(`/deals/${deal.id}`);
    await logActivity(page, "note", "Linked note");
    await expect(page.getByRole("listitem").filter({ hasText: "Linked note" })).toContainText(contacts[0].name);
    await page.goto(`/contacts/${contacts[0].id}`);
    await expect(page.getByText("Linked note")).toBeVisible();
  });

  test("stage changes appear in the timeline and are read-only; user entries can be edited and deleted", async ({ page }) => {
    const deal = await api.post<Created>("/deals", { name: "Stage deal" });
    await page.goto(`/deals/${deal.id}`);
    await logActivity(page, "note", "Editable note");
    await page.getByRole("button", { name: "Edit deal" }).click();
    await page.getByRole("dialog").getByLabel("Stage").selectOption("qualified");
    await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();

    const stageEntry = page.getByRole("listitem").filter({ hasText: "Moved from New to Qualified" });
    await expect(stageEntry).toBeVisible();
    await expect(stageEntry.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(stageEntry.getByRole("button", { name: "Delete" })).toHaveCount(0);

    const entry = page.getByRole("listitem").filter({ hasText: "Editable note" });
    await entry.getByRole("button", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Description").fill("Edited note");
    await dialog.getByRole("button", { name: "Save activity" }).click();
    await expect(page.getByText("Edited note")).toBeVisible();

    await page.getByRole("listitem").filter({ hasText: "Edited note" }).getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: /Delete/ }).last().click();
    await expect(page.getByText("Edited note")).toHaveCount(0);
  });

  test("the organization timeline shows deal and contact activities once each", async ({ page }) => {
    const orgs = await api.get<{ id: number }[]>("/options/organizations?q=Lumen");
    const contacts = await api.get<{ id: number }[]>(`/options/contacts?organization_id=${orgs[0].id}`);
    const deal = await api.post<Created>("/deals", { name: "Org deal", organization_id: orgs[0].id, contact_id: contacts[0].id });
    const base = { kind: "note", occurred_at: new Date().toISOString() };
    await api.post("/activities", { ...base, description: "Both links", deal_id: deal.id, contact_id: contacts[0].id });
    await api.post("/activities", { ...base, description: "Deal only", deal_id: deal.id, contact_id: null });
    await api.post("/activities", { ...base, description: "Contact only", contact_id: contacts[0].id });
    await page.goto(`/organizations/${orgs[0].id}`);
    for (const text of ["Both links", "Deal only", "Contact only"]) {
      await expect(page.getByText(text, { exact: true })).toHaveCount(1);
    }
  });
});

test.describe("follow-ups and dashboard (criteria 5, 6)", () => {
  test("a new follow-up appears as overdue or coming up, and Done removes it", async ({ page }) => {
    const deal = await api.post<Created>("/deals", { name: "Follow-up deal" });
    await page.goto(`/deals/${deal.id}`);
    await logActivity(page, "call", "Chase invoice", { followUp: isoDay(-2) });
    await logActivity(page, "call", "Send brochure", { followUp: isoDay(3) });
    await page.goto("/");
    const followUps = page.getByRole("region", { name: "Follow-ups" }).or(page.locator("section", { has: page.getByRole("heading", { name: "Follow-ups" }) }));
    await expect(followUps.getByText("Chase invoice")).toBeVisible();
    await expect(followUps.getByText("Send brochure")).toBeVisible();
    await page.getByRole("button", { name: "Mark follow-up done: Chase invoice" }).click();
    await expect(followUps.getByText("Chase invoice")).toHaveCount(0);
    await expect(followUps.getByText("Send brochure")).toBeVisible();
    await page.reload();
    await expect(followUps.getByText("Chase invoice")).toHaveCount(0);
  });

  test("marking a deal Won changes the dashboard", async ({ page }) => {
    await page.goto("/");
    const won = page.getByRole("group", { name: "Deals won" });
    const revenue = page.getByRole("group", { name: "Revenue won" });
    const wonBefore = await won.innerText();
    const revenueBefore = await revenue.innerText();
    await page.goto("/pipeline");
    await page.getByLabel("Move Training package 1 to stage").selectOption({ label: "Won" });
    await expect(column(page, "Won").getByRole("article").filter({ hasText: "Training package 1" })).toBeVisible();
    await page.goto("/");
    await expect(won).not.toHaveText(wonBefore);
    await expect(revenue).not.toHaveText(revenueBefore);
  });

  test("the figures match the tables and the period presets change the won figures", async ({ page }) => {
    const wonDeals = await api.get<{ total: number }>("/deals?stage=won&page_size=1");
    await page.goto("/");
    await expect(page.getByRole("group", { name: "Deals won" })).toContainText(String(wonDeals.total));
    const dash = await api.get<{ open_pipeline_value_cents: number }>("/dashboard?period=this_year");
    const dollars = Math.round(dash.open_pipeline_value_cents / 100).toLocaleString("en-US");
    await expect(page.getByRole("group", { name: "Open pipeline value" })).toContainText(`US$${dollars}`);

    await page.getByLabel("Period").selectOption("last_year");
    await expect(page.getByRole("group", { name: "Deals won" })).toContainText("0");
    await page.getByLabel("Period").selectOption("this_month");
    await expect(page.getByRole("group", { name: "Deals won" })).toBeVisible();
  });

  test("the dashboard panels and recent activity render", async ({ page }) => {
    await page.goto("/");
    for (const heading of ["Revenue won by month", "Deals won by month", "Open pipeline by stage", "Value reaching each stage", "Follow-ups", "Recent activity"]) {
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }
  });
});
