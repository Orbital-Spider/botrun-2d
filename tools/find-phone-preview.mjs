import { networkInterfaces } from "node:os";

const addresses = Object.values(networkInterfaces()).flat().filter(
  entry => entry && !entry.internal && entry.family === "IPv4"
);
const previews = await Promise.all(addresses.map(async ({ address }) => {
  const url = `http://${address}:4173/`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500), redirect: "error" });
    if (!response.ok) return;
    const html = await response.text();
    if (html.includes("<title>Botrun 2.5D") && html.includes("/@vite/client")) return url;
  } catch {
    // The launcher starts Vite when this address has no reachable preview.
  }
}));

const urls = previews.filter(Boolean);
if (urls.length) console.log("Phone preview is already running. Open on your phone:", ...urls);
else process.exitCode = 1;
