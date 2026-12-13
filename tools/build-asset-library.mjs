// Builds the artist-facing asset library page (dist/library/index.html) from game/public.
// Runs after `vite build` (see package.json), so the GitHub Pages site always lists the current art.
// Usage: node tools/build-asset-library.mjs [outDir=dist]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const game = path.join(root, "game");
const pub = path.join(game, "public");
const outDir = path.join(path.resolve(root, process.argv[2] || "dist"), "library");
const DIRS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

const readJson = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; } };
const readText = p => { try { return fs.readFileSync(p, "utf8"); } catch { return ""; } };

function pngSize(file) {
  const b = Buffer.alloc(24);
  const fd = fs.openSync(file, "r");
  fs.readSync(fd, b, 0, 24, 0);
  fs.closeSync(fd);
  return b.toString("ascii", 12, 16) === "IHDR" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : [0, 0];
}

function walk(dir, rel = "") {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(dir, e.name), rel + e.name + "/")
      : e.name.toLowerCase().endsWith(".png") ? [rel + e.name] : []);
}

const pngs = walk(pub);
const size = rel => pngSize(path.join(pub, rel));
const title = s => s.replace(/[-_]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
const assets = [];
const add = a => assets.push({ frames: 1, ...a });
const claimed = new Set();

// --- Names for PixelLab scenery objects -------------------------------------------------
const names = new Map();
// Families are the first 25-30 characters of the PixelLab prompt.
const cleanFamily = f => {
  const raw = (f || "").replace(/^\d+x\d+px\s*/i, "");
  const cut = raw.split(/\.(?!\d)/)[0].trim();
  const text = cut.replace(/\s+color\b/i, "").replace(/^(a|an)\s+/i, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
};
for (const o of [...readJson(path.join(game, "experiment", "library.json"), []),
                 ...(readJson(path.join(game, "woodland.json"), {}).scenery || [])])
  if (o.id && !names.has(o.id)) names.set(o.id, { kind: o.kind, family: cleanFamily(o.family) });
for (const c of readJson(path.join(game, "woodland.json"), {}).chests || []) names.set(c.id, { kind: "chest", family: "wooden chest" });

// --- Scenery objects: meadow/woodland/<uuid>[-ambient[-n]|-<dir>].png ----------------------
const uuidRe = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-(.+))?\.png$/;
const objects = new Map();
for (const rel of pngs.filter(p => p.startsWith("meadow/woodland/"))) {
  const base = path.basename(rel);
  const m = base.match(uuidRe);
  const namedId = !m ? path.basename(rel, ".png") : null;
  if (!m && (!namedId || !names.has(namedId))) continue;
  claimed.add(rel);
  const objId = m ? m[1] : namedId;
  const g = objects.get(objId) || { base: null, ambient: [], dirs: {} };
  const suffix = m ? m[2] : null;
  if (!suffix) g.base = rel;
  else if (suffix === "ambient") g.ambientStill = rel;
  else if (/^ambient-\d+$/.test(suffix)) g.ambient[+suffix.split("-")[1]] = rel;
  else if (DIRS.includes(suffix)) g.dirs[suffix] = rel;
  else g.other = rel;
  objects.set(objId, g);
}
for (const [id, g] of objects) {
  const meta = names.get(id);
  const dirFiles = DIRS.filter(d => g.dirs[d]).map(d => g.dirs[d]);
  const ambient = g.ambient.filter(Boolean);
  const file = g.base || g.ambientStill || dirFiles[0] || ambient[0] || g.other;
  const [w, h] = size(file);
  const files = ambient.length ? ambient : dirFiles.length > 1 ? dirFiles : [file];
  add({
    category: meta ? "Scenery: " + title(meta.kind) : "Scenery: Unlisted",
    name: meta ? meta.family || title(meta.kind) : "Unlisted object",
    file, files, w, h, fw: w, fh: h, frames: files.length,
    anim: ambient.length ? `${ambient.length}-frame ambient loop` : dirFiles.length > 1 ? `${dirFiles.length} directions` : "",
    note: `PixelLab object ${id.slice(0, 8)}`,
  });
}

// --- Human base body: catalog clips --------------------------------------------------------
for (const model of readJson(path.join(pub, "meadow", "catalog.json"), { models: [] }).models || []) {
  const byAction = new Map();
  for (const c of model.clips) {
    if (!byAction.has(c.action)) byAction.set(c.action, []);
    byAction.get(c.action).push(c);
  }
  for (const [action, clips] of byAction) {
    const south = clips.find(c => c.direction === "south") || clips[0];
    clips.forEach(c => c.files.forEach(f => claimed.add(f.replace(/^\//, ""))));
    const [w, h] = size(south.files[0]);
    add({
      category: "Characters: Human base body", name: "Base body: " + title(action.replace(/-\d+-frames$/, "")),
      file: south.files[0], files: south.files, w, h, fw: w, fh: h, frames: south.files.length,
      anim: `${south.files.length} frames × ${clips.length} directions (south shown)`,
      note: `PixelLab character ${model.id.slice(0, 8)}`,
    });
  }
}
for (const rel of pngs.filter(p => p.startsWith("meadow/") && !claimed.has(p) && !p.startsWith("meadow/woodland/"))) claimed.add(rel);

// --- Packed 8-direction sheets (rows = directions) -----------------------------------------
function parseClips(ps1Text) {
  const sheets = {};
  const re = /Pack-Mob\s+-Name\s+"([^"]+)"[^\n]*?-Cell\s+(\d+)\s+-Cols\s+(\d+)[^\n]*-Clips\s+@\(([\s\S]*?)\n\)/g;
  for (const m of ps1Text.matchAll(re)) sheets[m[1]] = clipList(m[4]);
  return sheets;
}
function clipList(text) {
  return [...text.matchAll(/patterns\s*=\s*@\("([^"*]+)[^)]*\);\s*col\s*=\s*(\d+);\s*count\s*=\s*(\d+)/g)]
    .map(m => ({ name: title(m[1].replace(/-$/, "")), col: +m[2], count: +m[3] }));
}
const mobClips = parseClips(readText(path.join(root, "tools", "pack-mobs.ps1")));
const equipText = readText(path.join(root, "tools", "pack-equipment.ps1"));
const rowDirs = ((readText(path.join(root, "tools", "pack-mobs.ps1")).match(/\$rowDirs\s*=\s*@\(([^)]*)\)/) || [])[1] || "")
  .match(/[a-z-]+/g) || ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
const humanClips = clipList((equipText.match(/\$clips\s*=\s*@\(([\s\S]*?)\n\)/) || [])[1] || "");

function sheet(rel, category, name, clips, note, abs = path.join(pub, rel), under) {
  const [w, h] = pngSize(abs);
  const cell = Math.round(h / 8);
  const cols = cell ? Math.round(w / cell) : 1;
  const list = [{ name: "Idle", col: 0, count: 1 }, ...(clips || [])];
  add({
    category, name, file: rel, files: [rel], w, h, fw: cell, fh: cell, frames: cols * 8,
    sheet: { cols, rows: 8, cell, clips: list, dirs: rowDirs.map(title) }, under,
    anim: `${cols} cols × 8 direction rows`, note,
  });
}
for (const rel of pngs.filter(p => /^mobs\/[^/]+\.png$/.test(p))) {
  claimed.add(rel);
  const n = path.basename(rel, ".png");
  sheet(rel, "Characters: Creatures & NPCs", title(n), mobClips[n], "Packed by tools/pack-mobs.ps1");
}
fs.mkdirSync(outDir, { recursive: true });
const body = fs.existsSync(path.join(game, "human-combat.png")) ? "library/human-combat.png" : undefined;
if (body) {
  fs.copyFileSync(path.join(game, "human-combat.png"), path.join(outDir, "human-combat.png"));
  sheet(body, "Characters: Human base body", "Human combat sheet (body)", humanClips,
    "Base body all equipment layers align to", path.join(game, "human-combat.png"));
}
for (const rel of pngs.filter(p => /^equipment\/[^/]+\.png$/.test(p))) {
  claimed.add(rel);
  const n = path.basename(rel, ".png").replace(/-(\d)$/, " $1★");
  sheet(rel, "Equipment: Worn layer sheets", title(n), humanClips, "Layer drawn over the human body sheet (shown underneath)", undefined, body);
}

// --- Walk trial bodies --------------------------------------------------------------------
for (const m of readJson(path.join(pub, "walks", "models.json"), [])) {
  const files = pngs.filter(p => p.startsWith(`walks/${m.key}/`)).sort((a, b) => parseInt(path.basename(a)) - parseInt(path.basename(b)));
  if (!files.length) continue;
  files.forEach(f => claimed.add(f));
  const [w, h] = size(files[0]);
  add({ category: "Archive: Walk trial bodies", name: `Trial body ${m.key}`, file: files[0], files, w, h, fw: w, fh: h,
    frames: files.length, anim: `${files.length}-frame south walk`, note: "Dec 4 body trial, not used in game" });
}

// --- Everything else (icons, HUD, …) ------------------------------------------------------
const folderCategory = { "equipment/icons": "Icons: Items", hud: "Icons: HUD & abilities", loading: "UI: Loading screen" };
for (const rel of pngs.filter(p => !claimed.has(p))) {
  const dir = path.dirname(rel);
  const [w, h] = size(rel);
  add({ category: folderCategory[dir] || "Other: " + title(dir), name: title(path.basename(rel, ".png").replace(/-(\d)$/, " $1★")),
    file: rel, files: [rel], w, h, fw: w, fh: h });
}
// Number repeated names so each variant can be referred to ("Warm grey boulder #3").
const order = ["Characters", "Equipment", "Icons", "UI", "Scenery", "Other", "Archive"];
const rank = c => (order.indexOf(c.split(":")[0]) + 1 || 99) * 1000 + (c.endsWith("Unlisted") ? 1 : 0);
const byCat = (a, b) => rank(a.category) - rank(b.category) || a.category.localeCompare(b.category);
const seen = new Map();
for (const a of assets) seen.set(a.category + a.name, (seen.get(a.category + a.name) || 0) + 1);
const nth = new Map();
assets.sort((a, b) => byCat(a, b) || a.name.localeCompare(b.name, "en", { numeric: true }) || a.w * a.h - b.w * b.h || a.file.localeCompare(b.file));
for (const a of assets) if (seen.get(a.category + a.name) > 1) {
  const n = (nth.get(a.category + a.name) || 0) + 1; nth.set(a.category + a.name, n); a.name += ` #${n}`;
}
assets.sort((a, b) => byCat(a, b) || a.name.localeCompare(b.name, "en", { numeric: true }) || a.file.localeCompare(b.file));

// --- PixelLab style, taken live from docs/ART_AND_PIXELLAB.md ------------------------------
const artDocPath = path.join(root, "docs", "ART_AND_PIXELLAB.md");
const design = readText(fs.existsSync(artDocPath) ? artDocPath : path.join(root, "BOTRUN_DESIGN.md")).replace(/\r\n/g, "\n");
const pixellab = ((design.match(/### PixelLab\n([\s\S]*?)(?=\n\*\*Confirmed equipment|\n##)/) || [])[1] || "").trim();
const lookFeel = ((design.match(/## Look and feel\n([\s\S]*?)(?=\n###|\n## )/) || [])[1] || "")
  .split("\n").filter(l => /^\- \*\*(Target|Humans|References)/.test(l)).join("\n");
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const md = text => text.split(/\n\s*\n/).map(block => {
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>").replace(/`(.+?)`/g, "<code>$1</code>");
  if (block.startsWith(">")) return `<blockquote>${inline(block.replace(/^>\s?/gm, ""))}</blockquote>`;
  const [lead, ...items] = block.split(/\n(?=- )/);
  const list = l => `<ul>${l.map(x => `<li>${inline(x.slice(2))}</li>`).join("")}</ul>`;
  if (lead.startsWith("- ")) return list([lead, ...items]);
  return `<p>${inline(lead)}</p>` + (items.length ? list(items) : "");
}).join("\n");

// --- Screen & camera numbers, read from the engine so the tab stays in sync ---------------
const world = readText(path.join(game, "experiment", "world.ts"));
const groundTs = readText(path.join(game, "experiment", "ground.ts"));
const num = (text, re, fallback) => { const m = text.match(re); return m ? +m[1] : fallback; };
const screen = {
  targetW: num(world, /DEFAULT_ART_W\s*=\s*(\d+)/, 360),
  targetH: num(world, /DEFAULT_ART_H\s*=\s*(\d+)/, 675),
  baseH: num(world, /physH\s*\/\s*(\d+)/, 480),
  mapW: num(world, /physW\s*\/\s*(\d+)/, 640),
  chunkH: num(groundTs, /CHUNK_HEIGHT\s*=\s*(\d+)/, 3648),
  chunks: num(groundTs, /MAP_CHUNKS\s*=\s*(\d+)/, 3),
  pitch: /rotation\.x\s*=\s*Math\.PI\s*\/\s*4/.test(world) ? 45 : null,
};
const pick = (pred, by = a => -a.w * a.h) => assets.filter(pred).sort((a, b) => by(a) - by(b))[0];
screen.samples = [
  pick(a => /^Base body: Idle/.test(a.name)),
  pick(a => a.category === "Scenery: Tree"),
  pick(a => a.category === "Scenery: Tree", a => a.w * a.h),
  pick(a => a.category === "Characters: Creatures & NPCs" && /cow|bear/i.test(a.name)),
  pick(a => a.category === "Scenery: Grass"),
  pick(a => a.category === "Scenery: Rock"),
  pick(a => /campfire/i.test(a.name)),
].filter(Boolean).map(a => ({ name: a.name, file: a.file, w: a.w, h: a.h, fw: a.fw, fh: a.fh, sheet: !!a.sheet, row: a.sheet ? Math.max(0, a.sheet.dirs.indexOf("South")) : 0 }));

const built = new Date().toISOString().slice(0, 10);
const html = fs.readFileSync(path.join(root, "tools", "asset-library.html"), "utf8")
  .replace("/*ASSETS*/[]", JSON.stringify(assets).replace(/</g, "\\u003c"))
  .replace("/*SCREEN*/{}", JSON.stringify(screen).replace(/</g, "\\u003c"))
  .replace("<!--PIXELLAB-->", md(pixellab))
  .replace("<!--LOOK-->", md(lookFeel))
  .replace(/<!--BUILT-->/g, built)
  .replace("<!--COUNT-->", String(assets.length));
fs.writeFileSync(path.join(outDir, "index.html"), html);
console.log(`Asset library: ${assets.length} assets from ${pngs.length} PNGs -> ${path.relative(root, outDir)}/index.html`);
