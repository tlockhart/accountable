import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { preToolDecision } from "./protect-env.mjs";
import { runStopHook } from "./check-quick-on-stop.mjs";

const hooksDirectory = fileURLToPath(new URL(".", import.meta.url));

test("blocks direct edits to the local environment file", () => {
  assert.equal(
    preToolDecision({
      tool_name: "Edit",
      tool_input: { file_path: "C:\\project\\.env" },
    }).permissionDecision,
    "deny",
  );
});

test("blocks patches that add the local environment file", () => {
  assert.equal(
    preToolDecision({
      tool_name: "apply_patch",
      tool_input: { patch: "*** Add File: .env\n+SECRET=value\n" },
    }).permissionDecision,
    "deny",
  );
});

test("blocks shell commands that name the local environment file", () => {
  assert.equal(
    preToolDecision({
      tool_name: "Bash",
      tool_input: { command: "printf value > .env" },
    }).permissionDecision,
    "deny",
  );
});

test("does not block edits to .env.example", () => {
  assert.deepEqual(
    preToolDecision({
      tool_name: "Write",
      tool_input: { file_path: ".env.example" },
    }),
    {},
  );
});

test("blocks a failed quick check once and then allows stopping", () => {
  let checks = 0;
  const check = () => {
    checks += 1;
    return { status: 1, stdout: "lint failed", stderr: "" };
  };

  const firstStop = runStopHook({ stop_hook_active: false }, check);
  const secondStop = runStopHook({ stop_hook_active: true }, check);

  assert.equal(firstStop.decision, "block");
  assert.match(firstStop.reason, /npm run check:quick failed/);
  assert.match(firstStop.reason, /lint failed/);
  assert.deepEqual(secondStop, { decision: "allow" });
  assert.equal(checks, 1);
});

test("allows stopping when the quick check passes", () => {
  assert.deepEqual(
    runStopHook({ stop_hook_active: false }, () => ({
      status: 0,
      stdout: "",
      stderr: "",
    })),
    { decision: "allow" },
  );
});

test("the Copilot hook file is valid and registers both events", () => {
  const configuration = JSON.parse(
    readFileSync(resolve(hooksDirectory, "accountable.json"), "utf8"),
  );

  assert.equal(configuration.version, 1);
  assert.equal(configuration.hooks.PreToolUse.length, 1);
  assert.equal(configuration.hooks.Stop.length, 1);
});

test("the command hook returns a Copilot-compatible edit denial", () => {
  const result = spawnSync(
    process.execPath,
    [resolve(hooksDirectory, "protect-env.mjs")],
    {
      encoding: "utf8",
      input: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_input: { file_path: ".env" },
      }),
    },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    permissionDecision: "deny",
    permissionDecisionReason:
      "Repository policy blocks edits to the local .env file.",
  });
});

test("the Stop command accepts the one-retry signal without rerunning checks", () => {
  const result = spawnSync(
    process.execPath,
    [resolve(hooksDirectory, "check-quick-on-stop.mjs")],
    {
      encoding: "utf8",
      input: JSON.stringify({
        hook_event_name: "Stop",
        stop_hook_active: true,
      }),
    },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { decision: "allow" });
});
