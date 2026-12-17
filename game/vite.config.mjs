import { execSync } from "node:child_process";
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
const shadowFile = path.join(here, "experiment", "shadows.json");
const testShadowFile = path.join(here, "..", ".botrun-editor", "editor-test", "shadows.json");
// Hash the parsed list, so the editor can hash exactly the data it loaded.
const version = file => createHash("sha256").update(JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8")))).digest("hex");
const art = path.join(here, "public", "meadow", "woodland");
const direction = "(?:-(?:north|south|east|west|north-east|north-west|south-east|south-west))?";
const key = new RegExp(`^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}${direction}$`);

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
    }
  };
}

export default {
  define: {
    __BOTRUN_DEV_SANDBOX__: JSON.stringify(!isMainBranch),
  },
  plugins: [mapEditor()],
};
