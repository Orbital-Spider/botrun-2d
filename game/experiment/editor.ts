// Dev-only map & Starter Haven editor (?editor or ?editor=haven).
// Edits inside the live Babylon 3D scene so lighting, shadows, campfires, and ground look final.
import {
  shadowOf,
  shadowSpecs,
  litFire,
  canvas,
  engine,
  scene,
  camera,
  depth,
  setupWorld,
  trackSun,
  resize,
  props,
  editable,
  footOf,
  pixelsPerUnit,
  isHavenEditorMode,
  type Placement,
} from "./world";
import placements from "./placements.json";
import {
  STARTER_HAVEN_DEFAULT,
  type DirtPatchMask,
  type StarterHavenStampData,
} from "./data/prefabs";
import { campfire } from "./fire";
import { road, pathRadius, PLAY_ROAD_CENTER_X } from "./ground";

const DIRS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
type Prop = (typeof props)[number];
type PropLayer = "always" | "deadEnd" | "continue";
type Entry = { key: string; x: number; row: number; sx: number; sy: number; layer: PropLayer };
type Knob = { kx: number; ky: number; x: number; row: number };
type DirtKnob = { axis: "rx" | "ry"; sign: -1 | 1; x: number; row: number };
type Info = {
  key: string;
  prop: Prop;
  file: string;
  w: number;
  h: number;
  size: number;
  foot: number;
  category: string;
  group: string;
};
type Mask = { w: number; h: number; a: Uint8Array; x0: number; y0: number; x1: number; y1: number };

function classify(p: Prop): [string, string] | null {
  const f = p.family;
  if (p.kind === "pile" || p.kind === "coin") return null;
  const biome = "biome" in p ? (p as { biome?: string }).biome : undefined;
  if (biome === "desert") return ["Biome Flora", "Desert"];
  if (biome === "snow") return ["Biome Flora", "Snow"];
  if (biome === "undead") return ["Biome Flora", "Undead"];

  if (/tent/.test(f)) return ["Camp", "Tents"];
  if (p.kind === "leanto") return ["Camp", "Lean-to shelters"];
  if (/campfire/.test(f)) return ["Camp", "Campfires"];
  if (p.kind === "firewood") return ["Camp", "Firewood"];
  if (p.kind === "drying_rack") return ["Camp", "Drying racks"];
  if (p.kind === "camp_stool") return ["Camp", "Camp stools"];
  if (p.kind === "crates_barrel") return ["Camp", "Crates & barrels"];
  if (p.kind === "hatchet_stump") return ["Camp", "Chopping stumps"];
  if (p.kind === "barricade") return ["Camp", "Barricades"];

  if (p.kind === "stone_cairn") return ["Shrines & Markers", "Stone shrines"];
  if (p.kind === "signpost") return ["Shrines & Markers", "Signposts"];
  if (p.kind === "waystone") return ["Shrines & Markers", "Waystones"];
  if (p.kind === "trail_gate") return ["Shrines & Markers", "Trail gates"];
  if (p.kind === "broken_cart") return ["Shrines & Markers", "Broken carts"];
  if (p.kind === "warning_stake") return ["Shrines & Markers", "Warning stakes"];
  if (p.kind === "scarecrow") return ["Shrines & Markers", "Scarecrows"];
  if (p.kind === "forest_totem") return ["Shrines & Markers", "Bone totems"];

  if (p.kind === "wattle_fence") return ["Fences", "Wattle fences"];
  if (p.kind === "fence") return ["Fences", "Fence " + p.size + " · " + p.id.slice(0, 4)];

  if (p.kind === "ore_vein" || p.kind === "ore_rubble" || p.kind === "pickaxe_rock") {
    return ["Stones", "Ore veins & pickaxe"];
  }
  if (p.kind === "rock") return ["Stones", "Rocks " + p.size];
  if (/crumbling/.test(f)) return ["Stones", "Small crumbling rocks"];
  if (/boulder/.test(f)) return ["Stones", "Boulders"];

  if (p.kind === "tree") {
    return ["Trees", (/birch/i.test(f) ? "Birch" : /pine/i.test(f) ? "Pine" : "Leafy") + " " + p.size];
  }
  if (/bush/.test(f)) return ["Bushes", "Wild bushes"];
  if (/sap/.test(f)) return ["Bushes", "Saplings"];
  if (p.kind === "grass") {
    if (p.size <= 24) return ["Grass", "Short tufts"];
    return ["Grass", (/yellow/i.test(f) ? "Yellow" : /dark/i.test(f) ? "Dark green" : "Green") + " " + p.size];
  }
  if (p.kind === "flowers") return ["Flowers", "Flowers"];
  if (p.kind === "hollow_log") return ["Ground litter", "Hollow logs"];
  if (p.kind === "log") return ["Ground litter", "Fallen logs"];
  if (/twig/.test(f)) return ["Ground litter", "Twigs"];
  if (/branch/.test(f)) return ["Ground litter", "Branches"];
  return ["Other", f];
}

const CATEGORIES = [
  "Camp",
  "Shrines & Markers",
  "Fences",
  "Trees",
  "Bushes",
  "Stones",
  "Grass",
  "Flowers",
  "Ground litter",
  "Biome Flora",
  "Other",
];

const infos = new Map<string, Info>();
function infoOf(key: string): Info {
  let info = infos.get(key);
  if (!info) {
    const prop = props.find(p => key.startsWith(p.id))!;
    const [category, group] = classify(prop) ?? ["Other", prop.family];
    const w = ("width" in prop && typeof prop.width === "number" ? prop.width : prop.size) || prop.size;
    const h = ("height" in prop && typeof prop.height === "number" ? prop.height : prop.size) || prop.size;
    info = {
      key,
      prop,
      file: prop.file.replace(".png", key.slice(prop.id.length) + ".png"),
      w,
      h,
      size: Math.max(w, h),
      foot: footOf(key, h),
      category,
      group,
    };
    infos.set(key, info);
  }
  return info;
}

const masks = new Map<string, Mask | null>();
function loadMask(key: string) {
  if (masks.has(key)) return;
  masks.set(key, null);
  const img = new Image();
  img.src = infoOf(key).file;
  img
    .decode()
    .then(() => {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const a = new Uint8Array(c.width * c.height);
      let x0 = c.width,
        y0 = c.height,
        x1 = -1,
        y1 = -1;
      for (let i = 0; i < a.length; i++) {
        if ((a[i] = d[4 * i + 3] >= 115 ? 1 : 0)) {
          const x = i % c.width;
          const y = (i / c.width) | 0;
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
      masks.set(key, { w: c.width, h: c.height, a, x0, y0, x1, y1 });
    })
    .catch(() => {});
}

const CSS = `
body.editor main{width:calc(100vw - 344px);margin:0}
body.editor #fullscreen,body.editor #restart,body.editor #gold,body.editor #top-left,body.editor #top-right,body.editor #hud-lower,body.editor #main-menu{display:none!important}
#overlay{position:absolute;inset:0;pointer-events:none;width:100%;height:100%;image-rendering:auto}
#editor{position:fixed;right:0;top:0;width:344px;height:100vh;overflow:auto;background:#1b2119;border-left:1px solid #3a4636;padding:10px 12px;font:12px system-ui;color:#efe9d6}
#editor h2{font-size:15px;margin:0 0 6px;display:flex;align-items:center;justify-content:space-between;gap:6px}
#editor h3{font-size:11.5px;margin:11px 0 4px;color:#cfc6a6;text-transform:uppercase;letter-spacing:.04em}
#editor .row{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0;align-items:center}
#editor button{background:#2c3629;border:1px solid #4a5844;color:#efe9d6;border-radius:4px;padding:4px 8px;font:12px system-ui;text-shadow:none;cursor:pointer}
#editor button.on{background:#6d5a26;border-color:#d8b44c;color:#fff6d6}
#editor button.warn{background:#472522;border-color:#9e534b;color:#ffd8d2}
#editor button:disabled{opacity:.4;cursor:default}
#editor select{background:#242d22;border:1px solid #4a5844;color:#efe9d6;border-radius:4px;padding:3px 6px;font:12px system-ui}
#editor label{display:flex;gap:6px;align-items:center;margin:2px 0}#editor input[type=range]{width:120px}
#editor details{margin:2px 0}#editor summary{cursor:pointer;padding:3px 0;font-weight:600}
#editor .group{margin:4px 0 6px}#editor .group>button{padding:1px 6px;margin-bottom:3px}
#editor .tiles{display:flex;flex-wrap:wrap;gap:3px}
#editor .tile{width:44px;height:44px;padding:1px;background:#11160f;border:1px solid #33402f;border-radius:3px;display:flex;align-items:center;justify-content:center}
#editor .tile img{max-width:40px;max-height:40px;image-rendering:pixelated}
#editor .tile.on{border-color:#ffd65c;box-shadow:0 0 0 1px #ffd65c}
#editor .haven-box{background:#141a13;border:1px solid #4a5a42;border-radius:6px;padding:7px 8px;margin:6px 0}
#editor .haven-box h3{margin-top:0;color:#f0cf78}
#editor #selInfo{white-space:pre-wrap}#editor #status{min-height:32px;color:#bdb59a;white-space:pre-wrap}#editor .help{color:#9a9580;line-height:1.5}
#editor kbd{background:#2c3629;border-radius:3px;padding:0 3px}`;

export async function edit() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) {
    throw Error("The map editor needs a desktop mouse.");
  }
  const havenMode = isHavenEditorMode;
  const MAP_W = havenMode ? 1280 : 640;
  const MIN_ROW = havenMode ? 1600 : 0;
  const MAX_ROW = 3648;
  const HAVEN_ANCHOR_X = PLAY_ROAD_CENTER_X;
  const HAVEN_ANCHOR_ROW = 3352;
  const BOT_SPAWN_ROW = 3380;
  const WALK_START_ROW = 3294;

  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  document.body.classList.add("editor");
  document.title = havenMode ? "Botrun · Starter Haven Builder" : "Botrun · Map Editor";

  const main = document.querySelector("main")!;
  const overlay = document.createElement("canvas");
  overlay.id = "overlay";
  main.append(overlay);
  const panel = document.createElement("aside");
  panel.id = "editor";
  document.body.append(panel);
  resize();

  const animate = await setupWorld();
  const fire = campfire();
  document.querySelector("output")!.hidden = true;

  const target = new URLSearchParams(location.search).has("testSave") ? "test" : "live";
  const sha = async (text: string) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");

  // ---------- state ----------
  let list: Entry[] = [];
  let dirtMasks: DirtPatchMask[] = [];
  let havenMeta = {
    anchorX: HAVEN_ANCHOR_X,
    anchorRow: HAVEN_ANCHOR_ROW,
    clearingRx: 230,
    clearingRy: 176,
    campRx: 78,
    campRy: 64,
  };
  let previewDeadEnd = true;
  let activeLayer: PropLayer = "always";
  let selectedDirtIdx = -1;
  let base = "";

  function loadFromHavenData(data: StarterHavenStampData) {
    havenMeta = {
      anchorX: data.anchorX ?? HAVEN_ANCHOR_X,
      anchorRow: data.anchorRow ?? HAVEN_ANCHOR_ROW,
      clearingRx: data.clearingRx ?? 230,
      clearingRy: data.clearingRy ?? 176,
      campRx: data.campRx ?? 78,
      campRy: data.campRy ?? 64,
    };
    dirtMasks = (data.dirtMasks ?? []).map(m => ({
      x: Math.round(m.x),
      row: Math.round(m.row),
      rx: Math.round(m.rx),
      ry: Math.round(m.ry),
      ...(m.noTurnout ? { noTurnout: true } : {}),
    }));
    const toEntry = (t: Placement, layer: PropLayer): Entry => ({
      key: t[0],
      x: t[1],
      row: t[2],
      sx: t[3] ?? 1,
      sy: t[4] ?? 1,
      layer,
    });
    list = [
      ...(data.placements ?? []).map(t => toEntry(t, "always")),
      ...(data.deadEndPlacements ?? []).map(t => toEntry(t, "deadEnd")),
      ...(data.continuePlacements ?? []).map(t => toEntry(t, "continue")),
    ];
    selectedDirtIdx = dirtMasks.length > 0 ? 0 : -1;
  }

  if (havenMode) {
    try {
      const resp = await fetch(`/__editor/haven?target=${target}`);
      if (resp.ok) {
        const body = (await resp.json()) as { data: StarterHavenStampData; version: string };
        loadFromHavenData(body.data);
        base = body.version;
      } else {
        loadFromHavenData(STARTER_HAVEN_DEFAULT);
        base = await sha(JSON.stringify(STARTER_HAVEN_DEFAULT));
      }
    } catch {
      loadFromHavenData(STARTER_HAVEN_DEFAULT);
      base = await sha(JSON.stringify(STARTER_HAVEN_DEFAULT));
    }
  } else {
    list = (placements as Placement[]).map(([key, x, row, sx = 1, sy = 1]) => ({
      key,
      x,
      row,
      sx,
      sy,
      layer: "always" as const,
    }));
    base = await sha(JSON.stringify(placements));
  }

  const files = new Set<string>(
    await fetch("/__editor/files")
      .then(r => (r.ok ? r.json() : []))
      .catch(() => [])
  );
  const palette: Info[] = [];
  for (const p of props) {
    if (!classify(p)) continue;
    const name = p.file.split("/").pop()!;
    const dirs = DIRS.filter(d => files.has(name.replace(".png", "-" + d + ".png"))).filter(
      d => !(p.kind === "fence" && p.size >= 68 && (d === "east" || d === "west"))
    );
    const keys = dirs.length
      ? [...(files.has(name) ? [p.id] : []), ...dirs.map(d => p.id + "-" + d)]
      : [p.id];
    for (const key of keys) palette.push(infoOf(key));
  }
  palette.forEach(i => loadMask(i.key));
  list.forEach(e => loadMask(e.key));
  const groupOf = (key: string) => {
    const g = infoOf(key).group;
    return palette.filter(i => i.group === g).map(i => i.key);
  };

  type Tool = "select" | "place" | "paint" | "erase" | "dirt";
  let tool: Tool = "select";
  let chosen: string[] = [];
  let selection = new Set<Entry>();
  const brush = { radius: 40, density: 3, spacing: 0.5, avoidRoad: true, erase: "chosen" };
  let snapScale = true;
  let undo: string[] = [];
  let redo: string[] = [];
  let dirty = false;
  let showGrid = havenMode;
  const camKey = havenMode ? "botrun-haven-editor-camera" : "botrun-editor-camera";
  const savedCam = JSON.parse(sessionStorage.getItem(camKey) ?? "null");
  const cam = {
    x: savedCam?.x ?? (havenMode ? HAVEN_ANCHOR_X : 320),
    row: savedCam?.row ?? (havenMode ? HAVEN_ANCHOR_ROW : 3300),
    zoom: savedCam?.zoom ?? (havenMode ? 2 : 1),
  };

  const entryTuple = (e: Entry): Placement =>
    e.sx === 1 && e.sy === 1 ? [e.key, e.x, e.row] : [e.key, e.x, e.row, e.sx, e.sy];

  const isVisibleEntry = (e: Entry) =>
    !havenMode || e.layer === "always" || (previewDeadEnd ? e.layer === "deadEnd" : e.layer === "continue");

  let visibleList: Entry[] = [];
  function syncWorldProps() {
    visibleList = list.filter(isVisibleEntry);
    editable.replace(visibleList.map(entryTuple));
    for (const s of [...selection]) {
      if (!isVisibleEntry(s)) selection.delete(s);
    }
  }

  let pendingGroundMinRow = Infinity;
  let pendingGroundMaxRow = -Infinity;
  let groundRaf = 0;
  function scheduleGroundRepaint(minRow?: number, maxRow?: number) {
    if (!havenMode) return;
    const lo = minRow === undefined ? MIN_ROW : Math.max(MIN_ROW, Math.floor(minRow));
    const hi = maxRow === undefined ? MAX_ROW : Math.min(MAX_ROW, Math.ceil(maxRow));
    pendingGroundMinRow = Math.min(pendingGroundMinRow, lo);
    pendingGroundMaxRow = Math.max(pendingGroundMaxRow, hi);
    if (groundRaf) return;
    groundRaf = window.requestAnimationFrame(() => {
      groundRaf = 0;
      const a = pendingGroundMinRow;
      const b = pendingGroundMaxRow;
      pendingGroundMinRow = Infinity;
      pendingGroundMaxRow = -Infinity;
      if (b > a) editable.repaintHavenGround(dirtMasks, previewDeadEnd, a, b);
    });
  }

  if (havenMode) {
    syncWorldProps();
    editable.repaintHavenGround(dirtMasks, previewDeadEnd);
  } else {
    visibleList = [...list];
  }

  function buildHavenPayload(): StarterHavenStampData {
    return {
      version: 1,
      anchorX: havenMeta.anchorX,
      anchorRow: havenMeta.anchorRow,
      clearingRx: havenMeta.clearingRx,
      clearingRy: havenMeta.clearingRy,
      campRx: havenMeta.campRx,
      campRy: havenMeta.campRy,
      dirtMasks: dirtMasks.map(m => ({
        x: Math.round(m.x),
        row: Math.round(m.row),
        rx: Math.round(m.rx),
        ry: Math.round(m.ry),
        ...(m.noTurnout ? { noTurnout: true } : {}),
      })),
      placements: list.filter(e => e.layer === "always").map(entryTuple),
      deadEndPlacements: list.filter(e => e.layer === "deadEnd").map(entryTuple),
      continuePlacements: list.filter(e => e.layer === "continue").map(entryTuple),
    };
  }

  const snap = () =>
    havenMode
      ? JSON.stringify({ list, dirtMasks, selectedDirtIdx })
      : JSON.stringify(list.map(entryTuple));

  function checkpoint() {
    undo.push(snap());
    if (undo.length > 200) undo.shift();
    redo = [];
    dirty = true;
    refresh();
  }

  function restore(s: string) {
    if (havenMode) {
      const parsed = JSON.parse(s) as { list: Entry[]; dirtMasks: DirtPatchMask[]; selectedDirtIdx: number };
      list = parsed.list.map(e => ({ ...e }));
      dirtMasks = parsed.dirtMasks.map(m => ({ ...m }));
      selectedDirtIdx = Math.min(parsed.selectedDirtIdx, dirtMasks.length - 1);
      list.forEach(e => loadMask(e.key));
      syncWorldProps();
      editable.repaintHavenGround(dirtMasks, previewDeadEnd);
    } else {
      const data = JSON.parse(s) as Placement[];
      list = data.map(([key, x, row, sx = 1, sy = 1]) => ({ key, x, row, sx, sy, layer: "always" as const }));
      list.forEach(e => loadMask(e.key));
      visibleList = [...list];
      editable.replace(data);
    }
    selection.clear();
    dirty = true;
    refresh();
  }

  const clampX = (x: number) => Math.max(0, Math.min(MAP_W - 1, Math.round(x)));
  const clampRow = (r: number) => Math.max(MIN_ROW, Math.min(MAX_ROW - 1, Math.round(r)));

  function add(key: string, x: number, row: number, sx = 1, sy = 1, layer: PropLayer = havenMode ? activeLayer : "always") {
    const e: Entry = { key, x: clampX(x), row: clampRow(row), sx, sy, layer };
    list.push(e);
    if (isVisibleEntry(e)) {
      visibleList.push(e);
      editable.add(entryTuple(e));
    }
    loadMask(key);
    return e;
  }
  function rescale(e: Entry, sx: number, sy: number) {
    sx = Math.round(Math.max(0.1, Math.min(8, sx)) * 100) / 100;
    sy = Math.round(Math.max(0.1, Math.min(8, sy)) * 100) / 100;
    if (sx === e.sx && sy === e.sy) return;
    e.sx = sx;
    e.sy = sy;
    const vi = visibleList.indexOf(e);
    if (vi >= 0) editable.scale(vi, sx, sy);
  }
  function remove(e: Entry) {
    const i = list.indexOf(e);
    if (i < 0) return;
    list.splice(i, 1);
    const vi = visibleList.indexOf(e);
    if (vi >= 0) {
      visibleList.splice(vi, 1);
      editable.remove(vi);
    }
    selection.delete(e);
  }
  function move(e: Entry, x: number, row: number) {
    x = clampX(x);
    row = clampRow(row);
    if (x === e.x && row === e.row) return;
    e.x = x;
    e.row = row;
    const vi = visibleList.indexOf(e);
    if (vi >= 0) editable.move(vi, x, row);
  }
  function rekey(e: Entry, key: string) {
    const vi = visibleList.indexOf(e);
    if (e.key === key) return;
    e.key = key;
    if (vi >= 0) {
      visibleList.splice(vi, 1);
      editable.remove(vi);
      visibleList.push(e);
      editable.add(entryTuple(e));
    }
    loadMask(key);
  }

  // ---------- coordinates ----------
  const ox = () => camera.orthoRight!;
  const oy = () => camera.orthoTop!;
  function toMap(cx: number, cy: number) {
    const r = canvas.getBoundingClientRect();
    return {
      x: cam.x - ox() + ((cx - r.left) / r.width) * 2 * ox(),
      row: cam.row - oy() + ((cy - r.top) / r.height) * 2 * oy(),
    };
  }
  function toScreen(x: number, row: number) {
    const r = canvas.getBoundingClientRect();
    const m = overlay.getBoundingClientRect();
    return {
      x: r.left - m.left + ((x - cam.x + ox()) / (2 * ox())) * r.width,
      y: r.top - m.top + ((row - cam.row + oy()) / (2 * oy())) * r.height,
      scale: r.width / (2 * ox()),
    };
  }

  function hits(cx: number, cy: number) {
    const m = toMap(cx, cy);
    return visibleList
      .filter(e => {
        const i = infoOf(e.key);
        const mask = masks.get(e.key);
        const px = (m.x - (e.x - (i.w * e.sx) / 2)) / e.sx;
        const py = (m.row - (e.row - i.foot * e.sy)) / e.sy;
        if (px < 0 || py < 0 || px >= i.w || py >= i.h) return false;
        if (!mask) return true;
        const mx = Math.max(0, Math.min(mask.w - 1, Math.floor((px * mask.w) / i.w)));
        const my = Math.max(0, Math.min(mask.h - 1, Math.floor((py * mask.h) / i.h)));
        return mask.a[my * mask.w + mx] === 1;
      })
      .sort((a, b) => b.row - a.row);
  }

  function bounds(e: Entry) {
    const i = infoOf(e.key);
    const m = masks.get(e.key);
    const kx = (m ? i.w / m.w : 1) * e.sx;
    const ky = (m ? i.h / m.h : 1) * e.sy;
    const left = e.x - (i.w * e.sx) / 2;
    const top = e.row - i.foot * e.sy;
    return m && m.x1 >= 0
      ? { l: left + m.x0 * kx, t: top + m.y0 * ky, r: left + (m.x1 + 1) * kx, b: top + (m.y1 + 1) * ky }
      : { l: left, t: top, r: left + i.w * e.sx, b: top + i.h * e.sy };
  }

  function knobs(): Knob[] {
    if (tool !== "select" || !selection.size) return [];
    const bs = [...selection].map(bounds);
    const l = Math.min(...bs.map(b => b.l));
    const r = Math.max(...bs.map(b => b.r));
    const t = Math.min(...bs.map(b => b.t));
    const b = Math.max(...bs.map(b => b.b));
    const out: Knob[] = [];
    for (const ky of [-1, 0, 1]) {
      for (const kx of [-1, 0, 1]) {
        if (kx || ky) {
          out.push({ kx, ky, x: kx < 0 ? l : kx > 0 ? r : (l + r) / 2, row: ky < 0 ? t : ky > 0 ? b : (t + b) / 2 });
        }
      }
    }
    return out;
  }
  function knobAt(cx: number, cy: number) {
    const m = overlay.getBoundingClientRect();
    return (
      knobs().find(k => {
        const p = toScreen(k.x, k.row);
        return Math.abs(p.x - (cx - m.left)) <= 6 && Math.abs(p.y - (cy - m.top)) <= 6;
      }) ?? null
    );
  }

  function dirtKnobs(): DirtKnob[] {
    if (!havenMode || tool !== "dirt" || selectedDirtIdx < 0 || selectedDirtIdx >= dirtMasks.length) return [];
    const d = dirtMasks[selectedDirtIdx];
    return [
      { axis: "rx", sign: -1, x: d.x - d.rx, row: d.row },
      { axis: "rx", sign: 1, x: d.x + d.rx, row: d.row },
      { axis: "ry", sign: -1, x: d.x, row: d.row - d.ry },
      { axis: "ry", sign: 1, x: d.x, row: d.row + d.ry },
    ];
  }
  function dirtKnobAt(cx: number, cy: number) {
    const m = overlay.getBoundingClientRect();
    return (
      dirtKnobs().find(k => {
        const p = toScreen(k.x, k.row);
        return Math.abs(p.x - (cx - m.left)) <= 7 && Math.abs(p.y - (cy - m.top)) <= 7;
      }) ?? null
    );
  }
  function dirtAtMap(mx: number, mrow: number): number {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < dirtMasks.length; i++) {
      const dm = dirtMasks[i];
      const u = (mx - dm.x) / Math.max(12, dm.rx);
      const v = (mrow - dm.row) / Math.max(12, dm.ry);
      const d2 = u * u + v * v;
      if (d2 <= 1 && d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    return best;
  }

  // ---------- panel ----------
  panel.innerHTML = `<h2><span>${havenMode ? "Starter Haven Builder" : "Meadow Map Editor"}</span><button id="switchMode">${havenMode ? "Meadow Map" : "Haven Builder"}</button></h2>
  <div class="row" id="tools"></div>
  <div class="row"><button id="undo">Undo</button><button id="redo">Redo</button><button id="save">Save</button><button id="night2">Night</button><button id="grid">${havenMode ? "Guides" : "Grid"}</button><button id="play">Play</button></div>
  <div id="status"></div>
  ${
    havenMode
      ? `<div class="haven-box">
    <h3>Runner's Hub (1280×2048)</h3>
    <div class="row">
      <button id="roadPreviewBtn">Road: New Bot (Dead-End)</button>
      <button id="centerHaven">Center</button>
      <button id="resetHaven" class="warn">Reset Default</button>
    </div>
    <label>Prop layer <select id="propLayer"><option value="always">Always (All Bots)</option><option value="deadEnd">New Bot Only (Dead-End)</option><option value="continue">Continue Only</option></select></label>
    <h3>Dirt Plaza Ellipses (Tool 5)</h3>
    <div class="row"><button id="addDirt">+ Add Dirt</button><button id="delDirt" class="warn">Del Dirt</button><span id="dirtInfo" style="color:#d6caaa"></span></div>
    <label>Width Rx <input type="range" id="dirtRx" min="16" max="320"><span id="dirtRxV"></span></label>
    <label>Depth Ry <input type="range" id="dirtRy" min="16" max="260"><span id="dirtRyV"></span></label>
    <label><input type="checkbox" id="dirtNoTurnout"> No road turnout bridge</label>
  </div>`
      : ""
  }
  <h3>Brush</h3>
  <label>Radius <input type="range" id="radius" min="6" max="200"><span id="radiusV"></span></label>
  <label>Density <input type="range" id="density" min="1" max="12"><span id="densityV"></span></label>
  <label>Spacing <input type="range" id="spacing" min="10" max="150"><span id="spacingV"></span></label>
  <label><input type="checkbox" id="avoid"> Keep off the road</label>
  <label>Erase <select id="erase"><option value="chosen">palette selection</option><option value="all">everything</option>${CATEGORIES.map(c => `<option>${c}</option>`).join("")}</select></label>
  <h3>Selected object</h3>
  <div id="selInfo">Nothing selected</div>
  <div class="row"><button data-act="prev">◀ Variant</button><button data-act="next">Variant ▶</button><button data-act="rotate">Rotate</button><button data-act="dup">Duplicate</button><button data-act="del">Delete</button></div>
  <div class="row"><label>Scale <input type="number" id="scale" min="0.1" max="8" step="0.05" style="width:64px"></label><span id="scaleV"></span><button data-act="unscale">Reset scale</button><label><input type="checkbox" id="snapScale" checked> Snap scale</label></div>
  <h3>Shadow (every copy of this sprite)</h3>
  <label>Depth <input type="range" id="sdepth" min="0" max="48"><span id="sdepthV"></span></label>
  <label>Height <input type="range" id="sheight" min="20" max="120"><span id="sheightV"></span></label>
  <div class="row"><button id="sdefault">Default shadow</button></div>
  <h3>Palette</h3><div id="palette"></div>
  <h3>Keys</h3><div class="help">
  <kbd>1</kbd> select <kbd>2</kbd> place <kbd>3</kbd> paint <kbd>4</kbd> erase${havenMode ? " <kbd>5</kbd> dirt plaza" : ""}<br>
  Drag objects to move. <kbd>Shift</kbd>-click adds to selection; drag empty ground for box select.<br>
  Drag knobs to scale (<kbd>Shift</kbd> frees aspect, <kbd>Alt</kbd> from center).<br>
  <kbd>Arrows</kbd> nudge 1 px (<kbd>Shift</kbd> 8) · <kbd>Del</kbd> delete · <kbd>Ctrl D</kbd> duplicate · <kbd>[</kbd> <kbd>]</kbd> variant · <kbd>R</kbd> rotate<br>
  <kbd>Ctrl Z</kbd> undo · <kbd>Ctrl Y</kbd> redo · <kbd>Ctrl S</kbd> save · <kbd>N</kbd> night · <kbd>G</kbd> ${havenMode ? "guides" : "grid"}<br>
  Pan: right/middle drag, <kbd>Space</kbd>+drag or <kbd>WASD</kbd>. Zoom: wheel. <kbd>Alt</kbd>+wheel: brush size.</div>`;

  const $ = <T extends HTMLElement>(s: string) => panel.querySelector<T>(s)!;
  const toolNames: [Tool, string][] = havenMode
    ? [
        ["select", "Select 1"],
        ["place", "Place 2"],
        ["paint", "Paint 3"],
        ["erase", "Erase 4"],
        ["dirt", "Dirt 5"],
      ]
    : [
        ["select", "Select 1"],
        ["place", "Place 2"],
        ["paint", "Paint 3"],
        ["erase", "Erase 4"],
      ];
  for (const [t, label] of toolNames) {
    const b = document.createElement("button");
    b.textContent = label;
    b.dataset.tool = t;
    b.onclick = () => setTool(t);
    $("#tools").append(b);
  }
  function setTool(t: Tool) {
    tool = t;
    if (t === "dirt" && selectedDirtIdx < 0 && dirtMasks.length > 0) selectedDirtIdx = 0;
    refresh();
  }

  $("#switchMode").onclick = () => {
    if (!dirty || confirm("Leave without saving?")) {
      dirty = false;
      location.search = havenMode ? "?editor" : "?editor=haven";
    }
  };

  if (havenMode) {
    $("#roadPreviewBtn").onclick = () => {
      previewDeadEnd = !previewDeadEnd;
      syncWorldProps();
      editable.repaintHavenGround(dirtMasks, previewDeadEnd);
      refresh();
    };
    $("#centerHaven").onclick = () => {
      cam.x = HAVEN_ANCHOR_X;
      cam.row = HAVEN_ANCHOR_ROW;
      cam.zoom = 2;
      refresh();
    };
    $("#resetHaven").onclick = () => {
      if (!confirm("Reset Starter Haven props & dirt plaza back to default?")) return;
      checkpoint();
      loadFromHavenData(STARTER_HAVEN_DEFAULT);
      list.forEach(e => loadMask(e.key));
      syncWorldProps();
      editable.repaintHavenGround(dirtMasks, previewDeadEnd);
      message = "Reset to default Starter Haven (Save to persist).";
      refresh();
    };
    $<HTMLSelectElement>("#propLayer").onchange = e => {
      activeLayer = (e.target as HTMLSelectElement).value as PropLayer;
      if (selection.size > 0) {
        checkpoint();
        selection.forEach(s => {
          s.layer = activeLayer;
        });
        syncWorldProps();
      }
      refresh();
    };
    $("#addDirt").onclick = () => {
      checkpoint();
      const dm: DirtPatchMask = {
        x: clampX(cam.x),
        row: clampRow(cam.row),
        rx: 78,
        ry: 62,
        noTurnout: true,
      };
      dirtMasks.push(dm);
      selectedDirtIdx = dirtMasks.length - 1;
      tool = "dirt";
      scheduleGroundRepaint(dm.row - dm.ry - 72, dm.row + dm.ry + 72);
      refresh();
    };
    $("#delDirt").onclick = () => {
      if (selectedDirtIdx < 0 || selectedDirtIdx >= dirtMasks.length) return;
      checkpoint();
      const old = dirtMasks.splice(selectedDirtIdx, 1)[0];
      selectedDirtIdx = Math.min(selectedDirtIdx, dirtMasks.length - 1);
      scheduleGroundRepaint(old.row - old.ry - 72, old.row + old.ry + 72);
      refresh();
    };
    $<HTMLInputElement>("#dirtRx").oninput = e => {
      const dm = dirtMasks[selectedDirtIdx];
      if (!dm) return;
      dm.rx = Number((e.target as HTMLInputElement).value);
      dirty = true;
      scheduleGroundRepaint(dm.row - dm.ry - 72, dm.row + dm.ry + 72);
      refresh();
    };
    $<HTMLInputElement>("#dirtRy").oninput = e => {
      const dm = dirtMasks[selectedDirtIdx];
      if (!dm) return;
      const oldRy = dm.ry;
      dm.ry = Number((e.target as HTMLInputElement).value);
      const maxRy = Math.max(oldRy, dm.ry);
      dirty = true;
      scheduleGroundRepaint(dm.row - maxRy - 72, dm.row + maxRy + 72);
      refresh();
    };
    $<HTMLInputElement>("#dirtNoTurnout").onchange = e => {
      const dm = dirtMasks[selectedDirtIdx];
      if (!dm) return;
      checkpoint();
      dm.noTurnout = (e.target as HTMLInputElement).checked;
      scheduleGroundRepaint(dm.row - dm.ry - 72, dm.row + dm.ry + 72);
      refresh();
    };
  }

  const sliders: [string, () => number, (v: number) => void, (v: number) => string][] = [
    ["radius", () => brush.radius, v => (brush.radius = v), v => v + " px"],
    ["density", () => brush.density, v => (brush.density = v), v => v + " per dab"],
    ["spacing", () => Math.round(brush.spacing * 100), v => (brush.spacing = v / 100), v => v + "% of size"],
  ];
  for (const [id, get, set, fmt] of sliders) {
    const input = $<HTMLInputElement>("#" + id);
    input.value = String(get());
    $("#" + id + "V").textContent = fmt(get());
    input.oninput = () => {
      set(Number(input.value));
      $("#" + id + "V").textContent = fmt(Number(input.value));
    };
  }
  $<HTMLInputElement>("#avoid").checked = brush.avoidRoad;
  $<HTMLInputElement>("#avoid").onchange = e => (brush.avoidRoad = (e.target as HTMLInputElement).checked);

  const shadowInputs = () => {
    const keys = [...new Set([...selection].map(s => s.key))];
    const d = $<HTMLInputElement>("#sdepth");
    const h = $<HTMLInputElement>("#sheight");
    for (const k of keys) editable.shadow(k, { depth: Number(d.value), height: Number(h.value) / 100 });
    if (keys.length) {
      dirty = true;
      refresh();
    }
  };
  $<HTMLInputElement>("#sdepth").oninput = shadowInputs;
  $<HTMLInputElement>("#sheight").oninput = shadowInputs;
  $("#sdefault").onclick = () => {
    const keys = new Set([...selection].map(s => s.key));
    keys.forEach(k => editable.shadow(k, null));
    if (keys.size) {
      dirty = true;
      refresh();
    }
  };
  $<HTMLInputElement>("#snapScale").onchange = e => (snapScale = (e.target as HTMLInputElement).checked);
  $<HTMLInputElement>("#scale").onchange = e => {
    const v = Number((e.target as HTMLInputElement).value);
    if (!selection.size || !(v > 0)) return;
    checkpoint();
    selection.forEach(s => rescale(s, v, v));
    refresh();
  };
  $<HTMLSelectElement>("#erase").onchange = e => (brush.erase = (e.target as HTMLSelectElement).value);
  const nightButton = document.querySelector<HTMLButtonElement>("#night")!;
  $("#night2").onclick = () => {
    nightButton.click();
    refresh();
  };
  $("#grid").onclick = () => {
    showGrid = !showGrid;
    refresh();
  };
  $("#undo").onclick = () => {
    if (undo.length) {
      redo.push(snap());
      restore(undo.pop()!);
    }
  };
  $("#redo").onclick = () => {
    if (redo.length) {
      undo.push(snap());
      restore(redo.pop()!);
    }
  };
  $("#save").onclick = save;
  $("#play").onclick = () => {
    if (!dirty || confirm("Leave without saving?")) {
      dirty = false;
      location.search = "";
    }
  };
  panel.querySelectorAll<HTMLButtonElement>("[data-act]").forEach(b => (b.onclick = () => act(b.dataset.act!)));

  const tiles = new Map<string, HTMLButtonElement>();
  for (const category of CATEGORIES) {
    const groups = [...new Set(palette.filter(i => i.category === category).map(i => i.group))];
    if (!groups.length) continue;
    const d = document.createElement("details");
    d.open = havenMode ? category === "Camp" || category === "Shrines & Markers" : category === "Grass";
    d.innerHTML = `<summary>${category}</summary>`;
    for (const g of groups) {
      const box = document.createElement("div");
      box.className = "group";
      const head = document.createElement("button");
      head.textContent = g;
      head.title = "Pick every sprite in this group";
      head.onclick = () => {
        chosen = palette.filter(i => i.group === g).map(i => i.key);
        if (tool !== "paint") setTool("paint");
        refresh();
      };
      const row = document.createElement("div");
      row.className = "tiles";
      for (const i of palette.filter(i => i.group === g)) {
        const t = document.createElement("button");
        t.className = "tile";
        t.title = `${i.prop.family} · ${i.w}×${i.h}px${i.key.length > 36 && !i.key.startsWith("prop-") ? " · " + i.key.slice(37) : ""}`;
        t.innerHTML = `<img src="${i.file}" alt="">`;
        t.onclick = e => {
          if (e.ctrlKey || e.metaKey || e.shiftKey) {
            chosen = chosen.includes(i.key) ? chosen.filter(k => k !== i.key) : [...chosen, i.key];
          } else {
            chosen = [i.key];
            if (tool === "select" || tool === "erase" || tool === "dirt") setTool("place");
          }
          refresh();
        };
        tiles.set(i.key, t);
        row.append(t);
      }
      box.append(head, row);
      d.append(box);
    }
    $("#palette").append(d);
  }

  let message = "";
  function refresh() {
    fire.sync(
      visibleList
        .filter(e => litFire(e.key))
        .map(({ key, x, row, sx, sy }) => ({
          key,
          x,
          row,
          sx,
          sy,
          burnRemaining: 999999,
          visualState: key === "93630188-d917-47ba-8e0a-1092b6c8bbe2" ? "embers" : "roaring",
        }))
    );
    panel.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach(b => b.classList.toggle("on", b.dataset.tool === tool));
    tiles.forEach((t, k) => t.classList.toggle("on", chosen.includes(k)));
    $<HTMLButtonElement>("#undo").disabled = !undo.length;
    $<HTMLButtonElement>("#redo").disabled = !redo.length;
    $("#save").textContent = dirty ? "Save •" : "Save";
    $("#grid").classList.toggle("on", showGrid);
    $("#night2").textContent = nightButton.textContent === "Day" ? "Day" : "Night";

    if (havenMode) {
      const rb = $("#roadPreviewBtn");
      rb.textContent = previewDeadEnd ? "Road: New Bot (Dead-End)" : "Road: Continue (Open South)";
      rb.classList.toggle("on", previewDeadEnd);
      const selFirst = [...selection][0];
      const layerSel = $<HTMLSelectElement>("#propLayer");
      if (selFirst && document.activeElement !== layerSel) {
        layerSel.value = selFirst.layer;
      } else if (!selFirst && document.activeElement !== layerSel) {
        layerSel.value = activeLayer;
      }
      const dm = dirtMasks[selectedDirtIdx];
      $("#dirtInfo").textContent = dm ? `#${selectedDirtIdx + 1}/${dirtMasks.length} (${dm.x},${dm.row})` : `${dirtMasks.length} patches`;
      $<HTMLButtonElement>("#delDirt").disabled = !dm;
      const rxEl = $<HTMLInputElement>("#dirtRx");
      const ryEl = $<HTMLInputElement>("#dirtRy");
      const ntEl = $<HTMLInputElement>("#dirtNoTurnout");
      rxEl.disabled = ryEl.disabled = ntEl.disabled = !dm;
      if (dm) {
        if (document.activeElement !== rxEl) rxEl.value = String(dm.rx);
        if (document.activeElement !== ryEl) ryEl.value = String(dm.ry);
        $("#dirtRxV").textContent = dm.rx + " px";
        $("#dirtRyV").textContent = dm.ry + " px";
        ntEl.checked = Boolean(dm.noTurnout);
      } else {
        $("#dirtRxV").textContent = "";
        $("#dirtRyV").textContent = "";
      }
    }

    const sel = [...selection];
    $("#selInfo").textContent = !sel.length
      ? "Nothing selected"
      : sel.length > 1
        ? sel.length + " objects"
        : `${infoOf(sel[0].key).group} · ${infoOf(sel[0].key).prop.family}${havenMode ? ` [${sel[0].layer}]` : ""}\nx ${sel[0].x}, row ${sel[0].row}`;
    {
      const spec = sel.length ? shadowOf(sel[0].key) : null;
      const d = $<HTMLInputElement>("#sdepth");
      const h = $<HTMLInputElement>("#sheight");
      d.disabled = h.disabled = !spec;
      if (spec && document.activeElement !== d && document.activeElement !== h) {
        d.value = String(spec.depth);
        h.value = String(Math.round(spec.height * 100));
      }
      $("#sdepthV").textContent = spec ? spec.depth + " px" + (shadowSpecs[sel[0].key] ? "" : " (default)") : "";
      $("#sheightV").textContent = spec ? Math.round(spec.height * 100) + "%" : "";
    }
    const scaleInput = $<HTMLInputElement>("#scale");
    if (document.activeElement !== scaleInput) scaleInput.value = sel.length ? String(sel[0].sx) : "";
    $("#scaleV").textContent =
      sel.length && sel.some(s => s.sx !== s.sy || s.sx !== sel[0].sx)
        ? sel.length === 1
          ? `${sel[0].sx} × ${sel[0].sy}`
          : "mixed"
        : "";
    $("#status").textContent = `${visibleList.length}/${list.length} props${havenMode ? ` · ${dirtMasks.length} dirt` : ""} · ${tool} · ${cam.zoom}×${message ? "\n" + message : ""}`;
  }

  // ---------- actions ----------
  function act(a: string) {
    if (a === "del" && havenMode && tool === "dirt" && selectedDirtIdx >= 0) {
      $("#delDirt").click();
      return;
    }
    const sel = [...selection];
    if (!sel.length) return;
    if (a === "del") {
      checkpoint();
      sel.forEach(remove);
    } else if (a === "dup") {
      checkpoint();
      selection = new Set(sel.map(e => add(e.key, e.x + 8, e.row + 8, e.sx, e.sy, e.layer)));
    } else if (a === "unscale") {
      checkpoint();
      sel.forEach(e => rescale(e, 1, 1));
    } else if (a === "prev" || a === "next" || a === "rotate") {
      checkpoint();
      for (const e of sel) {
        const id = infoOf(e.key).prop.id;
        const pool = a === "rotate" ? palette.filter(i => i.prop.id === id).map(i => i.key) : groupOf(e.key);
        if (pool.length < 2) continue;
        const at = pool.indexOf(e.key);
        rekey(e, pool[(at + (a === "prev" ? pool.length - 1 : 1)) % pool.length]);
      }
    }
    refresh();
  }

  function nudge(dx: number, dr: number) {
    if (havenMode && tool === "dirt" && selectedDirtIdx >= 0) {
      const dm = dirtMasks[selectedDirtIdx];
      if (!dm) return;
      checkpoint();
      const oldRow = dm.row;
      dm.x = clampX(dm.x + dx);
      dm.row = clampRow(dm.row + dr);
      scheduleGroundRepaint(Math.min(oldRow, dm.row) - dm.ry - 72, Math.max(oldRow, dm.row) + dm.ry + 72);
      refresh();
      return;
    }
    if (!selection.size) return;
    checkpoint();
    selection.forEach(e => move(e, e.x + dx, e.row + dr));
    refresh();
  }

  async function save() {
    message = "Saving…";
    refresh();
    try {
      if (havenMode) {
        const payload = buildHavenPayload();
        const post = (force: boolean) =>
          fetch("/__editor/haven", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: payload, shadows: shadowSpecs, base, force, target }),
          });
        let r = await post(false);
        let body = await r.json();
        if (r.status === 409) {
          if (!confirm("starter-haven.json changed on disk since this editor loaded it.\n\nOverwrite anyway? A backup is kept.")) {
            message = "Not saved: file on disk is newer.";
            refresh();
            return;
          }
          r = await post(true);
          body = await r.json();
        }
        if (!r.ok) throw Error(body.error);
        base = body.version;
        dirty = false;
        message = `Saved Starter Haven (${body.saved} props, ${body.dirtCount} dirt patches)${body.target === "test" ? " [TEST]" : ""}. Click Play to test!`;
      } else {
        const post = (force: boolean) =>
          fetch("/__editor/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ list: list.map(entryTuple), shadows: shadowSpecs, base, force, target }),
          });
        let r = await post(false);
        let body = await r.json();
        if (r.status === 409) {
          if (!confirm("The map on disk changed since this editor loaded it.\n\nOverwrite anyway? A backup is kept.")) {
            message = "Not saved: the map on disk is newer.";
            refresh();
            return;
          }
          r = await post(true);
          body = await r.json();
        }
        if (!r.ok) throw Error(body.error);
        base = body.version;
        dirty = false;
        message = `Saved ${body.saved} objects${body.target === "test" ? " to the TEST copy" : ""}. Backup: ${body.backup}`;
      }
      sessionStorage.setItem(camKey, JSON.stringify(cam));
    } catch (e) {
      message = "Save failed: " + (e as Error).message;
    }
    refresh();
  }

  addEventListener("beforeunload", e => {
    sessionStorage.setItem(camKey, JSON.stringify(cam));
    if (dirty) e.preventDefault();
  });

  // ---------- brush ----------
  function choose(x: number, row: number) {
    if (!chosen.length) return null;
    const near = visibleList.filter(e => Math.abs(e.x - x) < 48 && Math.abs(e.row - row) < 48);
    const score = (k: string) => near.filter(e => e.key === k).length;
    const best = Math.min(...chosen.map(score));
    const pool = chosen.filter(k => score(k) === best);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const activeRoadX = (r: number) => (havenMode ? HAVEN_ANCHOR_X : road(r));
  const activeRoadRad = (r: number) => {
    if (!havenMode) return pathRadius(r);
    if (previewDeadEnd && r >= 3394) return 0;
    return 31;
  };
  function paintDab(x: number, row: number) {
    for (let n = 0; n < brush.density; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * brush.radius;
      const px = Math.round(x + Math.cos(a) * r);
      const prow = Math.round(row + Math.sin(a) * r);
      if (px < 0 || px >= MAP_W || prow < MIN_ROW || prow >= MAX_ROW) continue;
      const key = choose(px, prow);
      if (!key) return;
      const info = infoOf(key);
      const rRad = activeRoadRad(prow);
      if (brush.avoidRoad && rRad > 0 && Math.abs(px - activeRoadX(prow)) < rRad + info.w * 0.35) continue;
      const gap = info.size * brush.spacing;
      if (visibleList.some(e => infoOf(e.key).category === info.category && Math.hypot(e.x - px, e.row - prow) < gap)) continue;
      add(key, px, prow);
    }
  }
  function eraseDab(x: number, row: number) {
    for (const e of visibleList.filter(e => Math.hypot(e.x - x, e.row - row) <= brush.radius)) {
      if (brush.erase === "chosen" ? !chosen.includes(e.key) : brush.erase !== "all" && infoOf(e.key).category !== brush.erase) continue;
      remove(e);
    }
  }

  // ---------- input ----------
  let drag: null | {
    kind: "pan" | "move" | "box" | "paint" | "erase" | "scale" | "dirtMove" | "dirtScale";
    sx: number;
    sy: number;
    cx: number;
    cy: number;
    start: { x: number; row: number };
    offsets?: Map<Entry, [number, number]>;
    moved: boolean;
    checked?: boolean;
    knob?: Knob;
    dirtKnob?: DirtKnob;
    dirtOrigin?: DirtPatchMask;
    anchor?: { x: number; row: number };
    origin?: Map<Entry, Entry>;
    last?: { x: number; row: number };
  } = null;
  let hover: Entry | null = null;
  let pointer: { x: number; y: number } | null = null;
  let spaceDown = false;
  let lastPick: { x: number; y: number; e: Entry } | null = null;

  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    const m = toMap(e.clientX, e.clientY);
    const baseDrag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.row, start: m, moved: false };
    if (e.button === 1 || e.button === 2 || spaceDown) {
      drag = { kind: "pan", ...baseDrag };
      return;
    }
    if (e.button !== 0) return;

    if (havenMode && tool === "dirt") {
      const dk = dirtKnobAt(e.clientX, e.clientY);
      if (dk && selectedDirtIdx >= 0) {
        drag = { kind: "dirtScale", ...baseDrag, dirtKnob: dk, dirtOrigin: { ...dirtMasks[selectedDirtIdx] } };
        refresh();
        return;
      }
      const hitIdx = dirtAtMap(m.x, m.row);
      if (hitIdx >= 0) {
        selectedDirtIdx = hitIdx;
        drag = { kind: "dirtMove", ...baseDrag, dirtOrigin: { ...dirtMasks[hitIdx] } };
      } else {
        checkpoint();
        const dm: DirtPatchMask = { x: clampX(m.x), row: clampRow(m.row), rx: 76, ry: 60, noTurnout: true };
        dirtMasks.push(dm);
        selectedDirtIdx = dirtMasks.length - 1;
        scheduleGroundRepaint(dm.row - dm.ry - 72, dm.row + dm.ry + 72);
        drag = { kind: "dirtMove", ...baseDrag, checked: true, dirtOrigin: { ...dm } };
      }
      refresh();
      return;
    }

    const knob = tool === "select" ? knobAt(e.clientX, e.clientY) : null;
    if (knob) {
      const ks = knobs();
      const opposite = ks.find(k => k.kx === -knob.kx && k.ky === -knob.ky)!;
      const center = { x: ks.find(k => k.kx === 0 && k.ky === -1)!.x, row: ks.find(k => k.kx === -1 && k.ky === 0)!.row };
      drag = {
        kind: "scale",
        ...baseDrag,
        knob,
        anchor: e.altKey ? center : { x: opposite.x, row: opposite.row },
        origin: new Map([...selection].map(s => [s, { ...s }])),
      };
    } else if (tool === "select") {
      const found = hits(e.clientX, e.clientY);
      let hit = found[0] ?? null;
      if (hit && lastPick && Math.hypot(lastPick.x - e.clientX, lastPick.y - e.clientY) < 3 && found.includes(lastPick.e)) {
        hit = found[(found.indexOf(lastPick.e) + 1) % found.length];
      }
      lastPick = hit ? { x: e.clientX, y: e.clientY, e: hit } : null;
      if (hit) {
        if (e.shiftKey) {
          selection.has(hit) ? selection.delete(hit) : selection.add(hit);
        } else if (!selection.has(hit)) {
          selection = new Set([hit]);
        }
        drag = { kind: "move", ...baseDrag, offsets: new Map([...selection].map(s => [s, [s.x - m.x, s.row - m.row]])) };
      } else {
        if (!e.shiftKey) selection.clear();
        drag = { kind: "box", ...baseDrag };
      }
    } else if (tool === "place") {
      const key = choose(m.x, m.row);
      if (key) {
        checkpoint();
        const placed = add(key, m.x, m.row);
        selection = new Set([placed]);
      } else {
        message = "Pick a sprite in the palette first.";
      }
    } else if (tool === "paint" || tool === "erase") {
      if (tool === "paint" && !chosen.length) {
        message = "Pick sprites in the palette first.";
        refresh();
        return;
      }
      checkpoint();
      drag = { kind: tool, ...baseDrag, last: m };
      tool === "paint" ? paintDab(m.x, m.row) : eraseDab(m.x, m.row);
    }
    refresh();
  });

  canvas.addEventListener("pointermove", e => {
    pointer = { x: e.clientX, y: e.clientY };
    const m = toMap(e.clientX, e.clientY);
    if (!drag) {
      if (havenMode && tool === "dirt") {
        const dk = dirtKnobAt(e.clientX, e.clientY);
        canvas.style.cursor = dk ? (dk.axis === "rx" ? "ew-resize" : "ns-resize") : dirtAtMap(m.x, m.row) >= 0 ? "move" : "crosshair";
        hover = null;
        return;
      }
      const k = knobAt(e.clientX, e.clientY);
      canvas.style.cursor = k ? (k.kx && k.ky ? (k.kx === k.ky ? "nwse-resize" : "nesw-resize") : k.kx ? "ew-resize" : "ns-resize") : "";
      hover = tool === "select" && !k ? hits(e.clientX, e.clientY)[0] ?? null : null;
      return;
    }
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 2) drag.moved = true;
    if (drag.kind === "pan") {
      const r = canvas.getBoundingClientRect();
      cam.x = drag.cx - ((e.clientX - drag.sx) / r.width) * 2 * ox();
      cam.row = drag.cy - ((e.clientY - drag.sy) / r.height) * 2 * oy();
    } else if (drag.kind === "dirtMove" && drag.moved && drag.dirtOrigin && selectedDirtIdx >= 0) {
      if (!drag.checked) {
        checkpoint();
        drag.checked = true;
      }
      const dm = dirtMasks[selectedDirtIdx];
      const oldRow = dm.row;
      dm.x = clampX(drag.dirtOrigin.x + (m.x - drag.start.x));
      dm.row = clampRow(drag.dirtOrigin.row + (m.row - drag.start.row));
      scheduleGroundRepaint(Math.min(oldRow, dm.row) - dm.ry - 72, Math.max(oldRow, dm.row) + dm.ry + 72);
      refresh();
    } else if (drag.kind === "dirtScale" && drag.moved && drag.dirtOrigin && drag.dirtKnob && selectedDirtIdx >= 0) {
      if (!drag.checked) {
        checkpoint();
        drag.checked = true;
      }
      const dm = dirtMasks[selectedDirtIdx];
      const oldRy = dm.ry;
      if (drag.dirtKnob.axis === "rx") {
        dm.rx = Math.max(16, Math.min(360, Math.round(Math.abs(m.x - dm.x))));
      } else {
        dm.ry = Math.max(16, Math.min(300, Math.round(Math.abs(m.row - dm.row))));
      }
      const maxRy = Math.max(oldRy, dm.ry);
      scheduleGroundRepaint(dm.row - maxRy - 72, dm.row + maxRy + 72);
      refresh();
    } else if (drag.kind === "move" && drag.moved) {
      if (!drag.checked) {
        checkpoint();
        drag.checked = true;
      }
      drag.offsets!.forEach(([dx, dr], s) => move(s, m.x + dx, m.row + dr));
      refresh();
    } else if (drag.kind === "scale" && drag.moved) {
      if (!drag.checked) {
        checkpoint();
        drag.checked = true;
      }
      const { knob, anchor, origin } = drag as Required<typeof drag>;
      const ratio = (v: number, a: number, k: number) => (Math.abs(k - a) < 0.5 ? 1 : Math.max(0.05, (v - a) / (k - a)));
      let fx = knob.kx ? ratio(m.x, anchor.x, knob.x) : 1;
      let fy = knob.ky ? ratio(m.row, anchor.row, knob.row) : 1;
      if (knob.kx && knob.ky && !e.shiftKey) fx = fy = Math.max(fx, fy);
      const [first] = origin.values();
      const step = (v: number, baseScale: number) => (snapScale ? Math.max(0.25, Math.round(baseScale * v * 4) / 4) / baseScale : v);
      if (knob.kx && knob.ky && !e.shiftKey) fx = fy = step(fx, first.sx);
      else {
        fx = knob.kx ? step(fx, first.sx) : 1;
        fy = knob.ky ? step(fy, first.sy) : 1;
      }
      origin.forEach((o, s) => {
        rescale(s, o.sx * fx, o.sy * fy);
        move(s, anchor.x + (o.x - anchor.x) * fx, anchor.row + (o.row - anchor.row) * fy);
      });
      refresh();
    } else if (
      (drag.kind === "paint" || drag.kind === "erase") &&
      drag.last &&
      Math.hypot(m.x - drag.last.x, m.row - drag.last.row) >= Math.max(3, brush.radius * 0.45)
    ) {
      drag.last = m;
      drag.kind === "paint" ? paintDab(m.x, m.row) : eraseDab(m.x, m.row);
      refresh();
    }
  });

  canvas.addEventListener("pointerup", e => {
    if (drag?.kind === "box" && drag.moved) {
      const a = drag.start;
      const b = toMap(e.clientX, e.clientY);
      const [l, r, t, btm] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.row, b.row), Math.max(a.row, b.row)];
      visibleList.filter(s => s.x >= l && s.x <= r && s.row >= t && s.row <= btm).forEach(s => selection.add(s));
    }
    drag = null;
    refresh();
  });

  const zooms = [0.25, 0.5, 1, 2, 3, 4];
  canvas.addEventListener(
    "wheel",
    e => {
      e.preventDefault();
      if (e.altKey) {
        brush.radius = Math.max(6, Math.min(200, Math.round(brush.radius * (e.deltaY < 0 ? 1.15 : 1 / 1.15))));
        $<HTMLInputElement>("#radius").value = String(brush.radius);
        $("#radiusV").textContent = brush.radius + " px";
        return;
      }
      const before = toMap(e.clientX, e.clientY);
      const i = zooms.indexOf(cam.zoom);
      cam.zoom = zooms[Math.max(0, Math.min(zooms.length - 1, i + (e.deltaY < 0 ? 1 : -1)))];
      setOrtho();
      const after = toMap(e.clientX, e.clientY);
      cam.x += before.x - after.x;
      cam.row += before.row - after.row;
      refresh();
    },
    { passive: false }
  );

  addEventListener("keydown", e => {
    if ((e.target as Element).closest?.("input,select,textarea")) return;
    const k = e.key;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (k === "z" || k === "Z")) {
      e.preventDefault();
      $<HTMLButtonElement>(e.shiftKey ? "#redo" : "#undo").click();
      return;
    }
    if (ctrl && k === "y") {
      e.preventDefault();
      $<HTMLButtonElement>("#redo").click();
      return;
    }
    if (ctrl && k === "s") {
      e.preventDefault();
      save();
      return;
    }
    if (ctrl && k === "d") {
      e.preventDefault();
      act("dup");
      return;
    }
    if (k === " ") {
      spaceDown = true;
      e.preventDefault();
      return;
    }
    const step = e.shiftKey ? 8 : 1;
    const pan = ((e.shiftKey ? 4 : 1) * 48) / cam.zoom;
    if (k.startsWith("Arrow") && (selection.size || (havenMode && tool === "dirt" && selectedDirtIdx >= 0))) {
      e.preventDefault();
      nudge(k === "ArrowLeft" ? -step : k === "ArrowRight" ? step : 0, k === "ArrowUp" ? -step : k === "ArrowDown" ? step : 0);
      return;
    }
    const map: Record<string, () => void> = {
      "1": () => setTool("select"),
      "2": () => setTool("place"),
      "3": () => setTool("paint"),
      "4": () => setTool("erase"),
      ...(havenMode ? { "5": () => setTool("dirt") } : {}),
      Delete: () => act("del"),
      Backspace: () => act("del"),
      "[": () => act("prev"),
      "]": () => act("next"),
      r: () => act("rotate"),
      n: () => $<HTMLButtonElement>("#night2").click(),
      g: () => $<HTMLButtonElement>("#grid").click(),
      Escape: () => {
        selection.clear();
        refresh();
      },
      w: () => (cam.row -= pan),
      a: () => (cam.x -= pan),
      s: () => (cam.row += pan),
      d: () => (cam.x += pan),
      ArrowUp: () => (cam.row -= pan),
      ArrowLeft: () => (cam.x -= pan),
      ArrowDown: () => (cam.row += pan),
      ArrowRight: () => (cam.x += pan),
    };
    const f = map[k.length === 1 ? k.toLowerCase() : k];
    if (f) {
      e.preventDefault();
      f();
    }
  });
  addEventListener("keyup", e => {
    if (e.key === " ") spaceDown = false;
  });

  // ---------- render ----------
  function setOrtho() {
    camera.orthoTop = engine.getRenderHeight() / (2 * pixelsPerUnit * cam.zoom);
    camera.orthoBottom = -camera.orthoTop;
    camera.orthoRight = engine.getRenderWidth() / (2 * pixelsPerUnit * cam.zoom);
    camera.orthoLeft = -camera.orthoRight;
  }

  const g = overlay.getContext("2d")!;
  function drawOverlay() {
    const dpr = devicePixelRatio || 1;
    const w = Math.round(overlay.clientWidth * dpr);
    const h = Math.round(overlay.clientHeight * dpr);
    if (overlay.width !== w || overlay.height !== h) {
      overlay.width = w;
      overlay.height = h;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const top = cam.row - oy();
    const bottom = cam.row + oy();
    if (showGrid) {
      g.lineWidth = 1;
      g.strokeStyle = "rgba(255,255,255,.12)";
      g.fillStyle = "rgba(255,255,255,.5)";
      g.font = "10px system-ui";
      for (let x = 0; x <= MAP_W; x += 64) {
        const a = toScreen(x, top);
        const b = toScreen(x, bottom);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
      for (let r = Math.max(MIN_ROW, Math.floor(top / 64) * 64); r <= Math.min(MAX_ROW, bottom); r += 64) {
        const a = toScreen(0, r);
        const b = toScreen(MAP_W, r);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
        g.fillText(String(r), a.x + 2, a.y - 2);
      }

      if (!havenMode) {
        for (const side of [-1, 0, 1]) {
          g.strokeStyle = side ? "rgba(255,200,90,.7)" : "rgba(255,200,90,.35)";
          g.setLineDash(side ? [] : [4, 4]);
          g.beginPath();
          for (let r = Math.max(MIN_ROW, Math.floor(top)); r <= Math.min(MAX_ROW, bottom); r += 4) {
            const p = toScreen(road(r) + side * pathRadius(r), r);
            r === Math.max(MIN_ROW, Math.floor(top)) ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y);
          }
          g.stroke();
        }
        g.setLineDash([]);
      } else {
        // Mobile Portrait Safe-Frame (360×675) centered on Lobby camera (640, 3352)
        const pfTL = toScreen(HAVEN_ANCHOR_X - 180, HAVEN_ANCHOR_ROW - 337);
        const pfBR = toScreen(HAVEN_ANCHOR_X + 180, HAVEN_ANCHOR_ROW + 338);
        g.strokeStyle = "rgba(116,214,255,0.68)";
        g.lineWidth = 1.5;
        g.setLineDash([6, 4]);
        g.strokeRect(pfTL.x, pfTL.y, pfBR.x - pfTL.x, pfBR.y - pfTL.y);
        g.setLineDash([]);
        g.fillStyle = "rgba(116,214,255,0.88)";
        g.font = "700 10px system-ui";
        g.fillText("PHONE PORTRAIT VIEW (360×675)", pfTL.x + 6, pfTL.y + 13);

        // Top Logo & Bottom START RUN safe bands inside portrait frame
        const logoBot = toScreen(HAVEN_ANCHOR_X, HAVEN_ANCHOR_ROW - 337 + 136);
        const btnTop = toScreen(HAVEN_ANCHOR_X, HAVEN_ANCHOR_ROW + 338 - 188);
        g.fillStyle = "rgba(0,0,0,0.22)";
        g.fillRect(pfTL.x, pfTL.y, pfBR.x - pfTL.x, logoBot.y - pfTL.y);
        g.fillRect(pfTL.x, btnTop.y, pfBR.x - pfTL.x, pfBR.y - btnTop.y);
        g.fillStyle = "rgba(255,244,210,0.72)";
        g.fillText("LOGO AREA", pfTL.x + 6, logoBot.y - 5);
        g.fillText("START RUN BUTTON AREA", pfTL.x + 6, btnTop.y + 13);

        // Walk-north run-start threshold line
        const wnL = toScreen(HAVEN_ANCHOR_X - 240, WALK_START_ROW);
        const wnR = toScreen(HAVEN_ANCHOR_X + 240, WALK_START_ROW);
        g.strokeStyle = "rgba(130,255,140,0.75)";
        g.setLineDash([5, 4]);
        g.beginPath();
        g.moveTo(wnL.x, wnL.y);
        g.lineTo(wnR.x, wnR.y);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = "rgba(150,255,158,0.9)";
        g.fillText("▲ WALK-NORTH RUN START", wnL.x + 4, wnL.y - 4);

        // Bot Spawn crosshair
        const sp = toScreen(HAVEN_ANCHOR_X, BOT_SPAWN_ROW);
        g.strokeStyle = "#76ff88";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
        g.moveTo(sp.x - 11, sp.y);
        g.lineTo(sp.x + 11, sp.y);
        g.moveTo(sp.x, sp.y - 11);
        g.lineTo(sp.x, sp.y + 11);
        g.stroke();
        g.fillStyle = "#b8ffc2";
        g.font = "800 10px system-ui";
        g.fillText("BOT SPAWN", sp.x + 11, sp.y + 4);

        // Camp safe-zone ellipses around campfires
        for (const e of visibleList) {
          if (litFire(e.key)) {
            const c = toScreen(e.x, e.row);
            g.strokeStyle = "rgba(255,176,72,0.65)";
            g.lineWidth = 1.25;
            g.setLineDash([4, 4]);
            g.beginPath();
            g.ellipse(c.x, c.y, havenMeta.campRx * c.scale, havenMeta.campRy * c.scale, 0, 0, Math.PI * 2);
            g.stroke();
            g.setLineDash([]);
          }
          if (e.layer !== "always") {
            const p = toScreen(e.x, e.row);
            g.fillStyle = e.layer === "deadEnd" ? "rgba(255,130,104,0.9)" : "rgba(130,210,255,0.9)";
            g.font = "800 9px system-ui";
            g.fillText(e.layer === "deadEnd" ? "[DE]" : "[CONT]", p.x - 12, p.y + 11);
          }
        }
      }
    }

    // Dirt Plaza ellipses (always visible in Dirt 5 tool or when Guides is ON in havenMode)
    if (havenMode && (showGrid || tool === "dirt")) {
      for (let i = 0; i < dirtMasks.length; i++) {
        const dm = dirtMasks[i];
        const p = toScreen(dm.x, dm.row);
        const isSel = tool === "dirt" && i === selectedDirtIdx;
        g.strokeStyle = isSel ? "#ffe066" : "rgba(232,184,96,0.52)";
        g.lineWidth = isSel ? 2 : 1.2;
        g.setLineDash(isSel ? [] : [5, 4]);
        g.beginPath();
        g.ellipse(p.x, p.y, dm.rx * p.scale, dm.ry * p.scale, 0, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        if (isSel) {
          g.fillStyle = "#ffe066";
          g.font = "800 10px system-ui";
          g.fillText(`DIRT #${i + 1} (${dm.rx}×${dm.ry})`, p.x - 36, p.y - 4);
        }
      }
      for (const dk of dirtKnobs()) {
        const p = toScreen(dk.x, dk.row);
        g.fillStyle = "#ffe066";
        g.strokeStyle = "#1b2119";
        g.lineWidth = 1.5;
        g.fillRect(Math.round(p.x) - 4, Math.round(p.y) - 4, 8, 8);
        g.strokeRect(Math.round(p.x) - 4, Math.round(p.y) - 4, 8, 8);
      }
    }

    const box = (e: Entry, color: string) => {
      const b = bounds(e);
      const a = toScreen(b.l, b.t);
      const c = toScreen(b.r, b.b);
      const f = toScreen(e.x, e.row);
      g.strokeStyle = color;
      g.lineWidth = 1;
      g.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(c.x - a.x), Math.round(c.y - a.y));
      g.beginPath();
      g.moveTo(f.x - 3, f.y);
      g.lineTo(f.x + 3, f.y);
      g.moveTo(f.x, f.y - 3);
      g.lineTo(f.x, f.y + 3);
      g.stroke();
    };
    if (hover && !selection.has(hover)) box(hover, "rgba(255,255,255,.6)");
    selection.forEach(e => box(e, "#ffd65c"));

    const ks = knobs();
    if (ks.length) {
      const a = toScreen(ks[0].x, ks[0].row);
      const c = toScreen(ks[7].x, ks[7].row);
      g.strokeStyle = "rgba(255,214,92,.7)";
      g.setLineDash([4, 3]);
      g.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(c.x - a.x), Math.round(c.y - a.y));
      g.setLineDash([]);
      for (const k of ks) {
        const p = toScreen(k.x, k.row);
        g.fillStyle = "#fff";
        g.strokeStyle = "#1b2119";
        g.fillRect(Math.round(p.x) - 3.5, Math.round(p.y) - 3.5, 7, 7);
        g.strokeRect(Math.round(p.x) - 3.5, Math.round(p.y) - 3.5, 7, 7);
      }
    }
    if (drag?.kind === "box" && drag.moved && pointer) {
      g.strokeStyle = "#ffd65c";
      g.setLineDash([3, 3]);
      g.strokeRect(
        drag.sx - overlay.getBoundingClientRect().left,
        drag.sy - overlay.getBoundingClientRect().top,
        pointer.x - drag.sx,
        pointer.y - drag.sy
      );
      g.setLineDash([]);
    }
    if ((tool === "paint" || tool === "erase") && pointer) {
      const m = toMap(pointer.x, pointer.y);
      const p = toScreen(m.x, m.row);
      g.strokeStyle = tool === "paint" ? "rgba(140,255,140,.85)" : "rgba(255,110,110,.85)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(p.x, p.y, brush.radius * p.scale, 0, Math.PI * 2);
      g.stroke();
    }
  }

  refresh();
  const t0 = performance.now();
  engine.runRenderLoop(() => {
    const time = (performance.now() - t0) / 1000;
    setOrtho();
    cam.x = Math.max(0, Math.min(MAP_W, cam.x));
    cam.row = Math.max(MIN_ROW, Math.min(MAX_ROW, cam.row));
    const x = Math.round(cam.x);
    const z = depth(Math.round(cam.row));
    camera.position.set(x, 800, z - 800);
    canvas.style.transform = "";
    trackSun(x, z);
    animate(time, x, z);
    fire.update(time);
    scene.render();
    drawOverlay();
  });
}
