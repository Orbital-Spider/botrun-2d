const response = await fetch("https://api.pixellab.ai/mcp", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.PIXELLAB_API_KEY}`,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "list_characters", arguments: { limit: 1 } },
  }),
  signal: AbortSignal.timeout(30000),
});
if (!response.ok) throw new Error(`PixelLab account check failed (HTTP ${response.status})`);
const raw = await response.text();
const payload = raw.split(/\r?\n/).find(line => line.startsWith("data: "))?.slice(6) || raw;
const result = JSON.parse(payload);
if (result.error || result.result?.isError || !result.result?.content?.length) {
  throw new Error("PixelLab could not list characters with the saved account token.");
}
