import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const outputLimit = 8_000;

function runQuickCheck() {
  return spawnSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["run", "check:quick"],
    {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      shell: process.platform === "win32",
    },
  );
}

function failureReason(result) {
  const output = [result.stdout, result.stderr]
    .filter(Boolean)
    .join("\n")
    .trim();
  const details = result.error
    ? `${result.error.message}\n${output}`
    : output;
  const suffix =
    details.length > outputLimit
      ? `…\n${details.slice(-outputLimit)}`
      : details || "The check returned no output.";

  return [
    `npm run check:quick failed (exit ${result.status ?? "unknown"}).`,
    "Fix the reported failures. This hook allows the next stop attempt to avoid a loop.",
    suffix,
  ].join("\n\n");
}

export function runStopHook(event, check = runQuickCheck) {
  if (typeof event?.stop_hook_active !== "boolean") {
    throw new Error("Stop hook event is missing stop_hook_active.");
  }
  if (event.stop_hook_active) {
    return { decision: "allow" };
  }

  const result = check();
  return result.status === 0 && !result.error
    ? { decision: "allow" }
    : { decision: "block", reason: failureReason(result) };
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const event = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(runStopHook(event)));
}
