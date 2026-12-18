import { expect, test } from "./helpers";

const screens = ["/", "/organizations", "/contacts", "/deals", "/pipeline", "/organizations/1", "/contacts/1", "/deals/1"];

test.describe("look (criterion 7)", () => {
  for (const path of screens) {
    test(`${path} loads with no console errors and no outside requests`, async ({ page, consoleErrors, externalRequests }, testInfo) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: testInfo.outputPath(`${path.replace(/\W+/g, "_") || "home"}.png`), fullPage: true });
      expect(consoleErrors).toEqual([]);
      expect(externalRequests).toEqual([]);
    });
  }

  test("fonts come from the app, not the internet", async ({ page, externalRequests }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const families = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family);
    });
    expect(families.join(" ")).toContain("Instrument Sans");
    expect(externalRequests).toEqual([]);
  });

  test("an unknown record shows a plain not-found page", async ({ page }) => {
    await page.goto("/deals/99999");
    await expect(page.getByText(/couldn't find that deal/i)).toBeVisible();
  });
});
