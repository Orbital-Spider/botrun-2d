import { execSync } from "node:child_process";
import { hudSave, publicHud } from "./hud-save.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
function resolveGitBranch() {
  const envBranch = (process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || "").trim();
  if (envBranch) return envBranch;
  try {
    return execSync("git rev-parse --abbrev-ref HEAD", {
      cwd: path.join(here, ".."),
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return process.env.GITHUB_ACTIONS === "true" ? "main" : "great-plan";
  }
}
const isMainBranch = resolveGitBranch() === "main";
const placements = path.join(here, "experiment", "placements.json");
const backups = path.join(here, "..", ".botrun-editor", "placement-backups");
// Test saves go here, never to the live map. It starts as a copy of the live map.
const testFile = path.join(here, "..", ".botrun-editor", "editor-test", "placements.json");
const starterHavenFile = path.join(here, "experiment", "data", "starter-haven.json");
const havenBackups = path.join(here, "..", ".botrun-editor", "haven-backups");
const testHavenFile = path.join(here, "..", ".botrun-editor", "editor-test", "starter-haven.json");
const shadowFile = path.join(here, "experiment", "shadows.json");
const testShadowFile = path.join(here, "..", ".botrun-editor", "editor-test", "shadows.json");
// Hash the parsed JSON, so the editor can hash exactly the data it loaded.
const version = file => createHash("sha256").update(JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8")))).digest("hex");
const art = path.join(here, "public", "meadow", "woodland");
const direction = "(?:-(?:north|south|east|west|north-east|north-west|south-east|south-west))?";
const key = new RegExp(`^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|prop-[a-z0-9-]+)${direction}$`);

// Dev-only endpoints for the in-game map editor (?editor). They never ship in a build.
function mapEditor() {
  return {
    name: "botrun-map-editor",
    apply: "serve",
    configureServer(server) {
      const local = req => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
      const send = (res, status, body) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(body));
      };
      server.middlewares.use("/__editor/files", (req, res) => {
        if (!local(req)) return send(res, 403, { error: "The editor only works on this computer." });
        send(res, 200, fs.readdirSync(art).filter(f => f.endsWith(".png")));
      });
      server.middlewares.use("/__editor/save", (req, res) => {
        if (!local(req)) return send(res, 403, { error: "The editor only works on this computer." });
        if (req.method !== "POST") return send(res, 405, { error: "POST only" });
        let body = "";
        req.on("data", chunk => { body += chunk; if (body.length > 4e6) req.destroy(); });
        req.on("end", () => {
          try {
            const { list, base, force, target, shadows } = JSON.parse(body);
            const file = target === "test" ? testFile : placements;
            if (target === "test" && !fs.existsSync(testFile)) { fs.mkdirSync(path.dirname(testFile), { recursive: true }); fs.copyFileSync(placements, testFile); }
            const current = version(file);
            if (!force && base !== current) return send(res, 409, { error: "The map on disk changed since this editor loaded it.", current });
            const valid = Array.isArray(list) && list.length < 20000 && list.every(e =>
              Array.isArray(e) && (e.length === 3 || (e.length === 5 && [e[3], e[4]].every(s => typeof s === "number" && s >= 0.1 && s <= 8))) && typeof e[0] === "string" && key.test(e[0]) &&
              Number.isInteger(e[1]) && e[1] >= -64 && e[1] <= 704 &&
              Number.isInteger(e[2]) && e[2] >= 0 && e[2] <= 3712);
            if (!valid) return send(res, 400, { error: "Placement list rejected." });
            fs.mkdirSync(backups, { recursive: true });
            const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
            const backup = path.join(backups, `${target === "test" ? "test-" : ""}placements-${stamp}.json`);
            fs.copyFileSync(file, backup);
            fs.writeFileSync(file, JSON.stringify(list));
            // Per-sprite shadow tuning: { key: { depth: sprite rows, height: fraction } }.
            if (shadows && typeof shadows === "object") {
              const clean = Object.fromEntries(Object.entries(shadows).filter(([k, s]) => key.test(k) && s &&
                typeof s.depth === "number" && s.depth >= 0 && s.depth <= 64 && typeof s.height === "number" && s.height >= 0.1 && s.height <= 1.5)
                .sort(([a], [b]) => a.localeCompare(b)));
              const out = target === "test" ? testShadowFile : shadowFile;
              const text = JSON.stringify(clean, null, 1) + "\n";
              if (!fs.existsSync(out) || fs.readFileSync(out, "utf8") !== text) fs.writeFileSync(out, text);
            }
            send(res, 200, { saved: list.length, version: version(file), target: target === "test" ? "test" : "live", backup: path.relative(path.join(here, ".."), backup) });
          } catch (error) {
            send(res, 500, { error: String(error.message || error) });
          }
        });
      });
      server.middlewares.use("/__editor/haven", (req, res) => {
        if (!local(req)) return send(res, 403, { error: "The editor only works on this computer." });
        const q = new URL(req.url || "/", "http://127.0.0.1").searchParams;
        if (req.method === "GET") {
          try {
            const isTest = q.get("target") === "test";
            const file = isTest && fs.existsSync(testHavenFile) ? testHavenFile : starterHavenFile;
            const data = JSON.parse(fs.readFileSync(file, "utf8"));
            return send(res, 200, { data, version: version(file), target: isTest ? "test" : "live" });
          } catch (error) {
            return send(res, 500, { error: String(error.message || error) });
          }
        }
        if (req.method !== "POST") return send(res, 405, { error: "GET or POST only" });
        let body = "";
        req.on("data", chunk => { body += chunk; if (body.length > 4e6) req.destroy(); });
        req.on("end", () => {
          try {
            const { data, base, force, target, shadows } = JSON.parse(body);
            const isTest = target === "test";
            const file = isTest ? testHavenFile : starterHavenFile;
            if (isTest && !fs.existsSync(testHavenFile)) {
              fs.mkdirSync(path.dirname(testHavenFile), { recursive: true });
              fs.copyFileSync(starterHavenFile, testHavenFile);
            }
            const current = version(file);
            if (!force && base && base !== current) {
              return send(res, 409, { error: "starter-haven.json changed on disk since this editor loaded it.", current });
            }
            const validTuple = e =>
              Array.isArray(e) &&
              (e.length === 3 || (e.length === 5 && [e[3], e[4]].every(s => typeof s === "number" && s >= 0.1 && s <= 8))) &&
              typeof e[0] === "string" && key.test(e[0]) &&
              Number.isInteger(e[1]) && e[1] >= -64 && e[1] <= 1344 &&
              Number.isInteger(e[2]) && e[2] >= 1536 && e[2] <= 3712;
            const validDirt = m =>
              m && typeof m === "object" &&
              Number.isFinite(m.x) && m.x >= 0 && m.x <= 1280 &&
              Number.isFinite(m.row) && m.row >= 1600 && m.row <= 3648 &&
              Number.isFinite(m.rx) && m.rx >= 12 && m.rx <= 420 &&
              Number.isFinite(m.ry) && m.ry >= 12 && m.ry <= 420;
            const valid =
              data && typeof data === "object" &&
              Array.isArray(data.dirtMasks) && data.dirtMasks.length <= 64 && data.dirtMasks.every(validDirt) &&
              Array.isArray(data.placements) && data.placements.length < 5000 && data.placements.every(validTuple) &&
              Array.isArray(data.deadEndPlacements) && data.deadEndPlacements.length < 5000 && data.deadEndPlacements.every(validTuple) &&
              Array.isArray(data.continuePlacements) && data.continuePlacements.length < 5000 && data.continuePlacements.every(validTuple);
            if (!valid) return send(res, 400, { error: "Starter Haven payload rejected." });
            const cleanData = {
              version: 1,
              anchorX: Number.isFinite(data.anchorX) ? Math.round(data.anchorX) : 640,
              anchorRow: Number.isFinite(data.anchorRow) ? Math.round(data.anchorRow) : 3352,
              clearingRx: Number.isFinite(data.clearingRx) ? Math.max(120, Math.min(560, Math.round(data.clearingRx))) : 230,
              clearingRy: Number.isFinite(data.clearingRy) ? Math.max(100, Math.min(480, Math.round(data.clearingRy))) : 176,
              campRx: Number.isFinite(data.campRx) ? Math.max(48, Math.min(200, Math.round(data.campRx))) : 78,
              campRy: Number.isFinite(data.campRy) ? Math.max(42, Math.min(180, Math.round(data.campRy))) : 64,
              dirtMasks: data.dirtMasks.map(m => ({
                x: Math.round(m.x),
                row: Math.round(m.row),
                rx: Math.round(m.rx),
                ry: Math.round(m.ry),
                ...(m.noTurnout ? { noTurnout: true } : {}),
              })),
              placements: data.placements,
              deadEndPlacements: data.deadEndPlacements,
              continuePlacements: data.continuePlacements,
            };
            fs.mkdirSync(havenBackups, { recursive: true });
            const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
            const backup = path.join(havenBackups, `${isTest ? "test-" : ""}starter-haven-${stamp}.json`);
            fs.copyFileSync(file, backup);
            fs.writeFileSync(file, JSON.stringify(cleanData, null, 2) + "\n");
            if (shadows && typeof shadows === "object") {
              const cleanSh = Object.fromEntries(Object.entries(shadows).filter(([k, s]) => key.test(k) && s &&
                typeof s.depth === "number" && s.depth >= 0 && s.depth <= 64 && typeof s.height === "number" && s.height >= 0.1 && s.height <= 1.5)
                .sort(([a], [b]) => a.localeCompare(b)));
              const out = isTest ? testShadowFile : shadowFile;
              const text = JSON.stringify(cleanSh, null, 1) + "\n";
              if (!fs.existsSync(out) || fs.readFileSync(out, "utf8") !== text) fs.writeFileSync(out, text);
            }
            const totalProps = cleanData.placements.length + cleanData.deadEndPlacements.length + cleanData.continuePlacements.length;
            send(res, 200, {
              saved: totalProps,
              dirtCount: cleanData.dirtMasks.length,
              version: version(file),
              target: isTest ? "test" : "live",
              backup: path.relative(path.join(here, ".."), backup),
            });
          } catch (error) {
            send(res, 500, { error: String(error.message || error) });
          }
        });
      });
    }
  };
}

export default {
  // PC and phone previews can optimize dependencies concurrently.
  cacheDir: process.env.npm_lifecycle_event === "phone" ? "../node_modules/.vite-phone" : undefined,
  define: {
    __BOTRUN_DEV_SANDBOX__: JSON.stringify(!isMainBranch),
  },
  plugins: [mapEditor(), hudSave(), publicHud()],
};
