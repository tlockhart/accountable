import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test as base, type Page } from "@playwright/test";
import { E2E } from "./playwright.config";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const apiUrl = `http://127.0.0.1:${E2E.api}/api`;

/** Puts the e2e database back to the sample data, as `npm run seed` does. */
export function resetData() {
  execFileSync("uv", ["run", "--directory", "backend", "python", "-m", "app.seed"], {
    cwd: root,
    env: { ...process.env, ACCOUNTABLE_DB: E2E.db },
    stdio: "ignore",
  });
}

async function isSampleData() {
  try {
    const orgs = (await (await fetch(`${apiUrl}/organizations?page_size=1`)).json()) as { total: number };
    const deals = (await (await fetch(`${apiUrl}/deals?page_size=1`)).json()) as { total: number };
    return orgs.total === 12 && deals.total === 40;
  } catch {
    return false;
  }
}

/** Resets the data and confirms the running app sees it, and that nothing from the last test lands afterwards. */
async function freshData() {
  for (let attempt = 0; attempt < 4; attempt++) {
    resetData();
    await new Promise((r) => setTimeout(r, 500));
    if (await isSampleData()) return;
  }
  throw new Error("The app did not show the sample data after a reset");
}

/** Starts a second copy of the backend on the same database, as after an app restart. */
export async function withRestartedBackend<T>(run: (api: string) => Promise<T>): Promise<T> {
  const port = 8101;
  const child = spawn(
    "uv",
    ["run", "--directory", "backend", "uvicorn", "app.main:app", "--port", String(port), "--log-level", "warning"],
    { cwd: root, env: { ...process.env, ACCOUNTABLE_DB: E2E.db }, stdio: "ignore" },
  );
  const api = `http://127.0.0.1:${port}/api`;
  try {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(`${api}/health`)).ok) break;
      } catch {
        // not up yet
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    return await run(api);
  } finally {
    child.kill();
  }
}

/** Test with a fresh database, console error capture and a check for requests that leave the machine. */
export const test = base.extend<{ consoleErrors: string[]; externalRequests: string[]; freshData: void }>({
  // An automatic fixture runs for every test in every file (a beforeEach in a helper would only reach one file).
  freshData: [
    async ({}, use) => {
      await freshData();
      await use();
    },
    { auto: true },
  ],
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await use(errors);
  },
  externalRequests: async ({ page }, use) => {
    const external: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (!["127.0.0.1", "localhost"].includes(url.hostname) && url.protocol.startsWith("http")) external.push(r.url());
    });
    await use(external);
  },
});

export { expect };

export async function openDrawer(page: Page, button: string) {
  await page.getByRole("button", { name: button, exact: true }).first().click();
  return page.getByRole("dialog");
}

/** Gets a table row by text. */
export const row = (page: Page, text: string | RegExp) => page.getByRole("row").filter({ hasText: text });

export const api = {
  async get<T>(p: string): Promise<T> {
    const r = await fetch(`${apiUrl}${p}`);
    return (await r.json()) as T;
  },
  async post<T>(p: string, body: unknown): Promise<T> {
    const r = await fetch(`${apiUrl}${p}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await r.json()) as T;
  },
};
