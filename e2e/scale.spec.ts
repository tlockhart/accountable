import { expect, test } from "@playwright/test";

// This project runs against a second app holding about 10,000 records of each kind.
const LIMIT_MS = 2000; // "about a second", with room for the browser's own work

async function timed(run: () => Promise<void>) {
  const start = Date.now();
  await run();
  return Date.now() - start;
}

test.describe("scale (criterion 9)", () => {
  // The first visit makes the dev server prepare the app; time the screens after that.
  test.beforeAll(async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL });
    await page.goto("/organizations");
    await page.waitForLoadState("networkidle");
    await page.close();
  });
  for (const [path, ready] of [
    ["/organizations", "table"],
    ["/contacts", "table"],
    ["/deals", "table"],
  ] as const) {
    test(`${path} loads quickly with a lot of data`, async ({ page }) => {
      const ms = await timed(async () => {
        await page.goto(path);
        await expect(page.locator(ready)).toBeVisible();
      });
      expect(ms).toBeLessThan(LIMIT_MS);
      await expect(page.getByText(/1–50 of 10\d{3}/)).toBeVisible();
    });
  }

  test("searching and sorting stay quick", async ({ page }) => {
    await page.goto("/deals");
    await expect(page.locator("table")).toBeVisible();
    const ms = await timed(async () => {
      await page.getByLabel("Search deals").fill("deal 77");
      await expect(page.getByText(/of \d+/).first()).toBeVisible();
      await page.getByRole("button", { name: /^Value/ }).click();
      await expect(page.getByRole("columnheader", { name: /Value/ })).toHaveAttribute("aria-sort", "ascending");
    });
    expect(ms).toBeLessThan(LIMIT_MS + 500);
  });

  test("the dashboard and the pipeline load quickly", async ({ page }) => {
    const dashboard = await timed(async () => {
      await page.goto("/");
      await expect(page.getByRole("group", { name: "Deals won" })).toBeVisible();
    });
    expect(dashboard).toBeLessThan(LIMIT_MS);
    const pipeline = await timed(async () => {
      await page.goto("/pipeline");
      await expect(page.getByRole("region", { name: "New", exact: true }).getByRole("article").first()).toBeVisible();
    });
    expect(pipeline).toBeLessThan(LIMIT_MS);
  });

  test("a move completes quickly", async ({ page }) => {
    await page.goto("/pipeline");
    const first = page.getByRole("region", { name: "New", exact: true }).getByRole("article").first();
    const name = (await first.locator(".deal-name").innerText()).trim();
    const ms = await timed(async () => {
      const response = page.waitForResponse((r) => r.url().includes("/move") && r.ok());
      await page.getByLabel(`Move ${name} to stage`).selectOption({ label: "Qualified" });
      await response;
      await expect(page.getByRole("region", { name: "New", exact: true }).getByRole("article").filter({ hasText: name })).toHaveCount(0);
    });
    expect(ms).toBeLessThan(LIMIT_MS);
  });
});
