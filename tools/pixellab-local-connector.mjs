import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const connectionFile = path.join(root, '.botrun-editor', 'pixellab-connector.json');
const upstreamUrl = 'https://api.pixellab.ai/mcp';
const maxBody = 64 * 1024 * 1024;

// The API credential remains in the owner's process; only a scoped local session key is shared.
export async function startConnector({ token, file = connectionFile, upstreamFetch = fetch } = {}) {
  if (!token?.trim()) throw new Error('No PixelLab token available. Launch the connector from Windows.');
  const key = randomBytes(32).toString('hex');
  const expected = Buffer.from(`Bearer ${key}`);
  const server = http.createServer(async (req, res) => {
    const supplied = Buffer.from(req.headers.authorization || '');
    const allowed = supplied.length === expected.length && timingSafeEqual(supplied, expected);
    if (!allowed) { res.writeHead(401).end('Local connector authorization required.'); return; }
    if (req.method !== 'POST' || req.url !== '/mcp') { res.writeHead(404).end(); return; }
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
      res.writeHead(415).end('Expected JSON-RPC.'); return;
    }
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBody) { res.writeHead(413).end(); return; }
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks).toString('utf8');
      const msg = JSON.parse(body);
      if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
        res.writeHead(400).end('Invalid JSON-RPC message.'); return;
      }
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      };
      for (const name of ['mcp-session-id', 'mcp-protocol-version']) {
        if (req.headers[name]) headers[name] = req.headers[name];
      }
      const upstream = await upstreamFetch(upstreamUrl, {
        method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(540_000),
      });
      const payload = await upstream.text();
      const responseHeaders = { 'Cache-Control': 'no-store' };
      for (const name of ['content-type', 'mcp-session-id', 'mcp-protocol-version']) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders[name] = value;
      }
      res.writeHead(upstream.status, responseHeaders).end(payload);
    } catch (error) {
      const invalid = error instanceof SyntaxError;
      if (!res.headersSent) res.writeHead(invalid ? 400 : 502);
      res.end(invalid ? 'Invalid JSON-RPC message.' : 'PixelLab upstream request failed or timed out.');
    }
  });
  server.requestTimeout = 600_000;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify({ port, key }), { mode: 0o600 });
  } catch (error) { server.close(); throw error; }
  async function close() {
    server.close();
    try {
      const saved = JSON.parse(await fs.readFile(file, 'utf8'));
      if (saved.key === key) await fs.unlink(file);
    } catch { /* connector already stopped or replaced */ }
  }
  return { server, close, port };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const connector = await startConnector({ token: process.env.PIXELLAB_API_KEY });
    delete process.env.PIXELLAB_API_KEY;
    console.log('PixelLab local connector is ready. Keep this window open while working in ChatGPT.');
    console.log('Close the window or press Ctrl+C to disconnect. No API token is written to the relay file.');
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => {
      await connector.close();
      process.exit(0);
    });
  } catch (error) {
    console.error(`PixelLab connector startup failed: ${error.message}`);
    process.exitCode = 1;
  }
}
