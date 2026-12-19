// Starts the backend and the frontend together on free ports.
// The usual ports are 8000 (backend) and 5173 (frontend); if one is taken the next free one is used.
import { spawn } from "node:child_process";
import net from "node:net";

function isFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(port);
  });
}

async function freePort(start) {
  for (let port = start; port < start + 100; port++) {
    if (await isFree(port)) return port;
  }
  throw new Error(`No free port found from ${start}`);
}

const apiPort = Number(process.env.ACCOUNTABLE_API_PORT) || (await freePort(8000));
const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT) || (await freePort(5173));
const env = { ...process.env, ACCOUNTABLE_API_PORT: String(apiPort), ACCOUNTABLE_WEB_PORT: String(webPort) };

console.log(`\nAccountable: open http://localhost:${webPort}  (backend on port ${apiPort})\n`);

const command = `npx concurrently -k -n api,web -c cyan,magenta "uv run --directory backend uvicorn app.main:app --reload --port ${apiPort}" "npm run dev --workspace frontend"`;
const child = spawn(command, { stdio: "inherit", shell: true, env });
child.on("exit", (code) => process.exit(code ?? 0));
