import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const pathFields = new Set([
  "file",
  "filename",
  "filepath",
  "filepaths",
  "path",
  "paths",
  "target",
  "targetfile",
  "targetpath",
  "uri",
]);
const writeTools = new Set([
  "apply_patch",
  "create",
  "create_file",
  "edit",
  "edit_file",
  "str_replace_editor",
  "write",
  "write_file",
]);
const shellTools = new Set(["bash", "powershell"]);

function isEnvPath(value) {
  if (typeof value !== "string") {
    return false;
  }

  const pathname = value.trim().replace(/\\/g, "/").replace(/[?#].*$/, "");
  return pathname.split("/").at(-1)?.toLowerCase() === ".env";
}

function patchTouchesEnv(patch) {
  if (typeof patch !== "string") {
    return false;
  }

  const fileHeaders =
    /^\*\*\*\s+(?:Update|Add|Delete)\s+File:\s*(.+?)\s*$/gm;
  const moveHeaders = /^\*\*\*\s+Move to:\s*(.+?)\s*$/gm;
  const diffHeaders = /^(?:\+\+\+|---)\s+(?:[ab]\/)?(.+?)\s*$/gm;

  return [fileHeaders, moveHeaders, diffHeaders].some((pattern) =>
    Array.from(patch.matchAll(pattern)).some((match) => isEnvPath(match[1])),
  );
}

function hasEnvPath(value, key = "") {
  if (typeof value === "string") {
    const normalizedKey = key.replaceAll(/[^a-z]/gi, "").toLowerCase();
    return (
      (pathFields.has(normalizedKey) && isEnvPath(value)) ||
      (normalizedKey === "patch" && patchTouchesEnv(value))
    );
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasEnvPath(item, key));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).some(([childKey, childValue]) =>
      hasEnvPath(childValue, childKey),
    );
  }
  return false;
}

function shellMentionsEnv(command) {
  return /(?:^|[\s"'`=<>;|&])\.env(?=$|[\s"'`=<>;|&/:?#])/i.test(command);
}

export function preToolDecision(event) {
  const toolName = event?.tool_name ?? event?.toolName;
  if (typeof toolName !== "string") {
    throw new Error("PreToolUse event is missing tool_name.");
  }

  const normalizedTool = toolName.toLowerCase();
  const input = event.tool_input ?? event.toolArgs;
  const command =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input.command ?? input.cmd)
      : undefined;
  const touchesEnv =
    (writeTools.has(normalizedTool) && hasEnvPath(input)) ||
    (shellTools.has(normalizedTool) &&
      typeof command === "string" &&
      shellMentionsEnv(command));

  return touchesEnv
    ? {
        permissionDecision: "deny",
        permissionDecisionReason:
          "Repository policy blocks edits to the local .env file.",
      }
    : {};
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const event = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(preToolDecision(event)));
}
