import { readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? sources(path)
      : /\.tsx?$/.test(path)
        ? [path]
        : [];
  });
}

const result = spawnSync(
  "tsc",
  [
    "--noEmit",
    "--strict",
    "--skipLibCheck",
    "--target",
    "ES2022",
    "--module",
    "ESNext",
    "--moduleResolution",
    "Bundler",
    "--jsx",
    "react-jsx",
    "--lib",
    "ES2022,DOM,DOM.Iterable",
    "--types",
    "vitest/globals,node",
    ...sources("src"),
    "vite.config.ts",
  ],
  { stdio: "inherit", shell: process.platform === "win32" },
);
if (result.error) throw result.error;
process.exit(result.status ?? 1);
