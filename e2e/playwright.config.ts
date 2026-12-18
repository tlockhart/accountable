import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, ".data");

export const E2E = {
  api: 8100,
  web: 5273,
  db: path.join(dataDir, "e2e.db"),
  scaleApi: 8200,
  scaleWeb: 5274,
  scaleDb: path.join(dataDir, "scale.db"),
};

const backend = (port: number) =>
  `uv run --directory backend uvicorn app.main:app --port ${port} --log-level warning`;
const frontend = "npm run dev --workspace frontend";

// Chrome and Edge are the installed browsers. Where they aren't installed (such as a CI box),
// ACCOUNTABLE_E2E_BUNDLED_CHROMIUM=1 runs those two projects on Playwright's own Chromium.
const channel = (name: string) => (process.env.ACCOUNTABLE_E2E_BUNDLED_CHROMIUM ? {} : { channel: name });

// Each browser project runs the same specs against the app's own database.
const browsers = [
  { name: "chrome", use: { ...devices["Desktop Chrome"], ...channel("chrome") } },
  { name: "edge", use: { ...devices["Desktop Edge"], ...channel("msedge") } },
  { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  { name: "webkit", use: { ...devices["Desktop Safari"] } },
].map((p) => ({
  ...p,
  use: { ...p.use, viewport: { width: 1440, height: 900 } },
  testIgnore: /scale\.spec\.ts/,
}));

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // One database is shared by every test, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../playwright-report" }]],
  outputDir: "../test-results",
  use: { baseURL: `http://127.0.0.1:${E2E.web}`, trace: "retain-on-failure" },
  projects: [
    ...browsers,
    {
      name: "scale",
      testMatch: /scale\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, baseURL: `http://127.0.0.1:${E2E.scaleWeb}` },
    },
  ],
  webServer: [
    {
      command: backend(E2E.api),
      url: `http://127.0.0.1:${E2E.api}/api/health`,
      cwd: "..",
      env: { ACCOUNTABLE_DB: E2E.db },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: frontend,
      url: `http://127.0.0.1:${E2E.web}`,
      cwd: "..",
      env: { ACCOUNTABLE_API_PORT: String(E2E.api), ACCOUNTABLE_WEB_PORT: String(E2E.web) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // A second app with about 10,000 records of each kind, for the speed check.
      command: `uv run --directory backend python -m app.seed --scale 10000 && ${backend(E2E.scaleApi)}`,
      url: `http://127.0.0.1:${E2E.scaleApi}/api/health`,
      cwd: "..",
      env: { ACCOUNTABLE_DB: E2E.scaleDb },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: frontend,
      url: `http://127.0.0.1:${E2E.scaleWeb}`,
      cwd: "..",
      env: { ACCOUNTABLE_API_PORT: String(E2E.scaleApi), ACCOUNTABLE_WEB_PORT: String(E2E.scaleWeb) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
