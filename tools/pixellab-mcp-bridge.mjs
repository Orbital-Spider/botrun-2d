import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const PIXELLAB_MCP_URL = "https://api.pixellab.ai/mcp";
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultDpapiPath = path.join(projectRoot, ".botrun-editor", "pixellab.dpapi");
const connectorFile = path.join(projectRoot, ".botrun-editor", "pixellab-connector.json");

let cachedToken = process.env.PIXELLAB_API_KEY?.trim() || "";
let sessionId = null;

function getToken() {
  if (cachedToken) return cachedToken;

  const dpapiPath = process.env.PIXELLAB_DPAPI_PATH || defaultDpapiPath;
  if (!fs.existsSync(dpapiPath)) {
    throw new Error(`PixelLab token file not found at ${dpapiPath}. Run "Connect PixelLab.cmd" first.`);
  }

  const token = execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "$ErrorActionPreference='Stop'; $t=Get-Content -LiteralPath $env:PIXELLAB_DPAPI_FILE | ConvertTo-SecureString; [Net.NetworkCredential]::new('',$t).Password",
    ],
    {
      env: { ...process.env, PIXELLAB_DPAPI_FILE: dpapiPath },
      encoding: "utf8",
      windowsHide: true,
    }
  ).replace(/[\r\n]+$/, "");

  if (!token) {
    throw new Error("Decrypted PixelLab token is empty.");
  }

  cachedToken = token;
  return cachedToken;
}

function getConnection() {
  if (!cachedToken && fs.existsSync(connectorFile)) {
    const { port, key } = JSON.parse(fs.readFileSync(connectorFile, "utf8"));
    if (!Number.isInteger(port) || port < 1 || port > 65535 || !/^[a-f0-9]{64}$/.test(key)) {
      throw new Error('Invalid local PixelLab connector configuration. Restart "Connect PixelLab for ChatGPT.cmd".');
    }
    return { url: `http://127.0.0.1:${port}/mcp`, token: key, local: true };
  }
  return { url: PIXELLAB_MCP_URL, token: getToken(), local: false };
}

function sendStdout(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function parseSseMessages(rawText) {
  const messages = [];
  const events = rawText.split(/\r?\n\r?\n/);
  for (const eventBlock of events) {
    if (!eventBlock.trim()) continue;
    const dataLines = [];
    for (const line of eventBlock.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (!dataLines.length) continue;
    const payload = dataLines.join("\n").trim();
    if (!payload || payload === "[DONE]") continue;
    messages.push(JSON.parse(payload));
  }
  return messages;
}

async function forwardMessage(msg) {
  const hasId = msg && Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== null && msg.id !== undefined;

  try {
    const connection = getConnection();
    const headers = {
      Authorization: `Bearer ${connection.token}`,
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    };
    if (sessionId) {
      headers["Mcp-Session-Id"] = sessionId;
    }

    const response = await fetch(connection.url, {
      method: "POST",
      headers,
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(540_000),
    });

    const returnedSessionId = response.headers.get("mcp-session-id");
    if (returnedSessionId) {
      sessionId = returnedSessionId;
    }

    const raw = await response.text();

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        cachedToken = "";
      }
      if (hasId) {
        sendStdout({
          jsonrpc: "2.0",
          id: msg.id,
          error: {
            code: -32000,
            message: `PixelLab MCP HTTP ${response.status}: ${raw.slice(0, 500) || response.statusText}`,
          },
        });
      }
      return;
    }

    if (!hasId || !raw.trim()) {
      return;
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/event-stream") || raw.includes("\ndata:") || raw.startsWith("event:") || raw.startsWith("data:")) {
      const messages = parseSseMessages(raw);
      for (const item of messages) {
        sendStdout(item);
      }
      return;
    }

    sendStdout(JSON.parse(raw));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[pixellab-mcp-bridge] ${message}\n`);
    if (hasId) {
      sendStdout({
        jsonrpc: "2.0",
        id: msg.id,
        error: {
          code: -32000,
          message,
        },
      });
    }
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

const pending = new Set();

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch (error) {
    sendStdout({
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32700,
        message: `Parse error: ${error instanceof Error ? error.message : String(error)}`,
      },
    });
    return;
  }

  const task = forwardMessage(msg).finally(() => pending.delete(task));
  pending.add(task);
});

rl.on("close", async () => {
  await Promise.allSettled(pending);
  process.exit(0);
});
