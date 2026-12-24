import fs from "node:fs";
import path from "node:path";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const file = path.join(root, "experiment/data/hud-layout.json");
const file3d = path.join(root, "experiment/data/hud-layout-3d.json");
const camFile = path.join(root, "experiment/data/cam-presets.json");
const fileLandscape = path.join(root, "experiment/data/hud-layout-landscape.json");
const winDefaultsFile = path.join(root, "experiment/data/landscape-win-defaults.json");
const appDefaultsFile = path.join(root, "experiment/data/app-defaults.json");
const layoutFiles = [file, file3d, fileLandscape];
const targets = JSON.parse(fs.readFileSync(path.join(root, "experiment/data/hud-targets.json"), "utf8"));
const backups = path.resolve(root, "../.botrun-editor/hud-backups");
const devices = path.resolve(root, "../.botrun-editor/hud-devices");
const lifetime = 365 * 86400;
const deviceFile = token => path.join(devices, createHash("sha256").update(token).digest("hex"));

function paired(req) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)botrunHud=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if (!token) return false;
  try { return fs.statSync(deviceFile(token)).mtimeMs + lifetime * 1000 > Date.now(); }
  catch { return false; }
}
const within = (value,min,max) => Number.isFinite(value) && value>=min && value<=max;
const color = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
function valid(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const {shapes=[],groups=[],locked=[],bagGap=[3],comments=[],...poses} = data;
  if (!Array.isArray(comments) || comments.length>100) return false;
  const seen = new Set();
  for (const c of comments) {
    if (!c || Object.keys(c).length!==6 || !Number.isSafeInteger(c.id) || c.id<1 || seen.has(c.id) ||
        !["HUD","Inventory","Crafting","Refining"].includes(c.screen) || typeof c.resolved!=="boolean" ||
        typeof c.text!=="string" || !c.text.trim() || c.text.length>600 ||
        !Array.isArray(c.point) || c.point.length!==2 || !c.point.every(n=>within(n,0,1)) ||
        !Array.isArray(c.targets) || new Set(c.targets).size!==c.targets.length ||
        !c.targets.every(id=>typeof id==="string" && (Object.hasOwn(targets,id) || /^shape[0-9]{1,6}$/.test(id)))) return false;
    seen.add(c.id);
  }
  if (!Array.isArray(bagGap) || bagGap.length!==1 || !Number.isInteger(bagGap[0]) || !within(bagGap[0],0,8)) return false;
  const ids = new Set(Object.keys(targets));
  if (!Array.isArray(shapes) || shapes.length>64) return false;
  for (const s of shapes) {
    if (!s || Object.keys(s).length!==10 || typeof s.id!=="string" || !/^shape[0-9]{1,6}$/.test(s.id) ||
        ids.has(s.id) || !["hud","inventory","craft"].includes(s.scope) || !["rect","ellipse"].includes(s.kind) ||
        !within(s.width,8,4096) || !within(s.height,8,4096) || !within(s.opacity,0,1) ||
        !within(s.radius,0,128) || !within(s.border,0,12) || !color(s.fill) || !color(s.stroke)) return false;
    ids.add(s.id);
  }
  const members = list => Array.isArray(list) && list.length === new Set(list).size &&
    list.every(id => ids.has(id) && !id.endsWith("Window"));
  if (!members(locked) || !Array.isArray(groups) || groups.length>100 ||
      !groups.every(g=>members(g) && g.length>=2)) return false;
  return Object.entries(poses).every(([key,p]) => ids.has(key) && Array.isArray(p) &&
    within(p[0],-1,1) && within(p[1],-1,1) && (p.length===2 || (!key.endsWith("Window") &&
    (p.length===5 || (p.length===6 && p[5]===1)) && within(p[2],.25,4) &&
    within(p[3],.25,4) && within(p[4],-360,360))));
}

const CAM_NUM_KEYS = ["pitchDeg","fovDeg","distance","height","lookAhead","smooth","tilt","fogStart","fogEnd","renderDist","turnDeg","orbitPercent","sideOffsetPercent","turnSpeedPercent"];
const CAM_BOOL_KEYS = ["fogBlack","followRoad","backdrop"];
function validCam(presets) {
  if (!presets || typeof presets !== "object" || Array.isArray(presets)) return false;
  const names = Object.keys(presets);
  if (!names.length || names.length > 20) return false;
  return names.every(n => n.length >= 1 && n.length <= 40 && presets[n] && typeof presets[n] === "object" &&
    Object.entries(presets[n]).every(([k, v]) =>
      (CAM_NUM_KEYS.includes(k) && within(v, -1000, 10000)) || (CAM_BOOL_KEYS.includes(k) && typeof v === "boolean")));
}

function validWinDefaults(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const checkMap = (m, min, max) => {
    if (!m || typeof m !== "object" || Array.isArray(m)) return false;
    const entries = Object.entries(m);
    if (entries.length > 60) return false;
    return entries.every(([k, v]) =>
      /^[a-z0-9_-]{1,40}$/i.test(k) &&
      Array.isArray(v) && v.length === 2 &&
      within(v[0], min, max) && within(v[1], min, max)
    );
  };
  return checkMap(data.pos, -250, 250) && checkMap(data.size, 10, 250);
}

// Keep review text out of the shipped game, including when the JSON is inlined.
export function publicHud() {
  return {
    name: "botrun-public-hud", apply: "build", enforce: "pre",
    load(id) {
      if (!layoutFiles.includes(path.resolve(id.split("?")[0]))) return;
      const {comments, ...layout} = JSON.parse(fs.readFileSync(path.resolve(id.split("?")[0]), "utf8"));
      return JSON.stringify(layout);
    }
  };
}

export function hudSave() {
  return {
    name: "botrun-hud-save",
    apply: "serve",
    // Invalidate the cached JSON for the next page load without restarting a live run.
    handleHotUpdate(ctx) {
      if ([...layoutFiles, camFile, winDefaultsFile, appDefaultsFile].includes(path.resolve(ctx.file))) return [];
    },
    configureServer(server) {
      const pin = String(randomInt(100000, 1000000));
      server.httpServer?.once("listening", () => {
        if (server.config.server.host === "0.0.0.0") console.log("  Botrun phone UI save code: " + pin);
      });
      const attempts = new Map();
      server.middlewares.use("/__hud/save", (req, res) => {
        const reply = (status, error) => {
          res.writeHead(status, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error }));
        };
        if (req.method !== "POST" || req.headers.origin !== "http://" + req.headers.host ||
            req.headers["content-type"] !== "application/json") return reply(403, "Use the local game preview.");
        const ip = req.socket.remoteAddress;
        const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip) &&
          /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host);
        if (!local && !paired(req)) {
          const recent = (attempts.get(ip) || []).filter(t => t > Date.now() - 60000);
          if (recent.length >= 5) return reply(429, "Wait a minute before trying the code again.");
          if (req.headers["x-botrun-code"] !== pin) {
            if (req.headers["x-botrun-code"]) attempts.set(ip, [...recent, Date.now()]);
            return reply(401, "Enter the code from the Preview on phone terminal.");
          }
          attempts.delete(ip);
          const token = randomUUID();
          try {
            fs.mkdirSync(devices, { recursive: true });
            fs.writeFileSync(deviceFile(token), "", { flag: "wx" });
            res.setHeader("Set-Cookie", `botrunHud=${token}; Path=/__hud/save; HttpOnly; SameSite=Strict; Max-Age=${lifetime}`);
          } catch { return reply(500, "Could not remember this device. Check the PC and retry."); }
        }
        let body = "";
        req.setEncoding("utf8");
        req.on("data", chunk => { if ((body += chunk).length > 1048576) req.destroy(); });
        if (req.url === "/phone-defaults") {
          req.on("end", () => {
            let data;
            try { data = JSON.parse(body); } catch { return reply(400, "Invalid request."); }
            const hasWin = data?.winDefaults !== undefined;
            const hasCam = data?.camPresets !== undefined;
            const hasRender = data?.renderPreset !== undefined;
            if (!hasWin && !hasCam && !hasRender) return reply(400, "Nothing to publish.");
            if (hasWin && !validWinDefaults(data.winDefaults)) return reply(400, "Invalid window layout defaults.");
            if (hasCam && !validCam(data.camPresets)) return reply(400, "Invalid camera presets.");
            if (hasRender && ![0, 50, 75, 100].includes(data.renderPreset)) return reply(400, "Invalid render preset.");
            try {
              fs.mkdirSync(backups, { recursive: true });
              const writeAtomic = (targetFile, tag, obj) => {
                if (fs.existsSync(targetFile)) {
                  fs.copyFileSync(targetFile, path.join(backups, Date.now() + "-" + tag + "-" + randomUUID() + ".json"), fs.constants.COPYFILE_EXCL);
                }
                const tmp = targetFile + "." + randomUUID() + ".tmp";
                fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + "\n", { flag: "wx" });
                fs.renameSync(tmp, targetFile);
              };
              if (hasWin) writeAtomic(winDefaultsFile, "win-defaults", { pos: data.winDefaults.pos, size: data.winDefaults.size });
              if (hasCam) writeAtomic(camFile, "cam-presets", data.camPresets);
              if (hasRender) writeAtomic(appDefaultsFile, "app-defaults", { renderPreset: data.renderPreset });
              reply(200);
            } catch { reply(500, "Could not write phone defaults. Check the PC and retry."); }
          });
          return;
        }
        if (req.url === "/win-defaults") {
          req.on("end", () => {
            let data;
            try { data = JSON.parse(body); } catch { return reply(400, "Invalid request."); }
            if (!validWinDefaults(data)) return reply(400, "Invalid window layout defaults.");
            const clean = { pos: data.pos, size: data.size };
            try {
              fs.mkdirSync(backups, { recursive: true });
              if (fs.existsSync(winDefaultsFile)) {
                fs.copyFileSync(winDefaultsFile, path.join(backups, Date.now() + "-win-defaults-" + randomUUID() + ".json"), fs.constants.COPYFILE_EXCL);
              }
              const tmp = winDefaultsFile + "." + randomUUID() + ".tmp";
              fs.writeFileSync(tmp, JSON.stringify(clean, null, 2) + "\n", { flag: "wx" });
              fs.renameSync(tmp, winDefaultsFile);
              reply(200);
            } catch { reply(500, "Could not write landscape UI defaults. Check the PC and retry."); }
          });
          return;
        }
        if (req.url === "/cam") {
          // Dev 3D camera presets published from a paired device become the game's built-in camera modes.
          req.on("end", () => {
            let data;
            try { data = JSON.parse(body); } catch { return reply(400, "Invalid request."); }
            const presets = data?.presets;
            if (!validCam(presets)) return reply(400, "Invalid camera presets.");
            try {
              const tmp = camFile + "." + randomUUID() + ".tmp";
              fs.writeFileSync(tmp, JSON.stringify(presets, null, 2) + "\n", { flag: "wx" });
              fs.renameSync(tmp, camFile);
              reply(200);
            } catch { reply(500, "Could not write camera presets. Check the PC and retry."); }
          });
          return;
        }
        req.on("end", () => {
          let data;
          try { data = JSON.parse(body); } catch { return reply(400, "Invalid request."); }
          if (!valid(data?.layout)) return reply(400, "Invalid HUD positions.");
          const target = data?.variant === "landscape" ? fileLandscape : data?.variant === "3d" ? file3d : file;
          try {
            const previous = JSON.parse(fs.readFileSync(target, "utf8"));
            if (!isDeepStrictEqual(previous, data.base)) return reply(409, "Layout changed on PC. Cancel and reload before editing.");
            fs.mkdirSync(backups, { recursive: true });
            const prefix = target === fileLandscape ? "landscape-" : target === file3d ? "3d-" : "";
            fs.copyFileSync(target, path.join(backups, Date.now() + "-" + prefix + randomUUID() + ".json"), fs.constants.COPYFILE_EXCL);
            const tmp = target + "." + randomUUID() + ".tmp";
            fs.writeFileSync(tmp, JSON.stringify(data.layout, null, 2) + "\n", { flag: "wx" });
            fs.renameSync(tmp, target);
            reply(200);
          } catch { reply(500, "Could not write the layout. Check the PC and retry."); }
        });
      });
    }
  };
}
