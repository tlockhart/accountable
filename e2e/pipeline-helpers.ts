import { expect, type Locator, type Page } from "@playwright/test";

/** Drags with real pointer events in small steps; dnd-kit needs movement after the press. */
export async function drag(page: Page, from: Locator, to: Locator, where: "top" | "bottom" | "center" = "center") {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  const startX = a.x + a.width / 2;
  const startY = a.y + 14;
  const endX = b.x + b.width / 2;
  const endY = where === "top" ? b.y + 6 : where === "bottom" ? b.y + b.height - 6 : b.y + b.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 10, startY + 10, { steps: 4 });
  await page.mouse.move(endX, endY, { steps: 25 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

export const column = (page: Page, stage: string) => page.getByRole("region", { name: stage, exact: true });
export const card = (page: Page, name: string) => page.getByRole("article").filter({ hasText: name }).first();

export async function cardNames(col: Locator) {
  return col.getByRole("article").locator(".deal-name").allInnerTexts();
}

export async function expectCount(col: Locator, n: number) {
  await expect(col.getByRole("article")).toHaveCount(n);
}
