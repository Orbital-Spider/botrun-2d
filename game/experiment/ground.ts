export const EDITOR_CHUNK_WIDTH = 640;
export const PLAY_CHUNK_WIDTH = 1280;
export const PLAY_ROAD_CENTER_X = PLAY_CHUNK_WIDTH / 2; // 640
export const CHUNK_HEIGHT = 3648;
export const PLAY_CHUNK_HEIGHT = 2048;
export const MAP_CHUNKS = 3;
export const MAP_MIN_ROW = -(MAP_CHUNKS - 1) * CHUNK_HEIGHT; // -7296 (editor / legacy bound)
export const MAP_MAX_ROW = CHUNK_HEIGHT;                     //  3648 (south origin)

export interface GroundDirtMask {
  readonly x: number;
  readonly row: number;
  readonly rx: number;
  readonly ry: number;
  readonly noTurnout?: boolean;
}

export interface GroundStubRoadSpan {
  readonly x: number;
  readonly radius: number;
  /** Optional perpendicular width factor `1 / hypot(1, dx/dRow)` so diagonal footpaths keep uniform width. */
  readonly invHypot?: number;
}

export interface GroundTributarySpec {
  readonly fromX: number;
  readonly fromRow: number;
  readonly ctrlX: number;
  readonly ctrlRow: number;
  readonly toX: number;
  readonly toRow: number;
  readonly halfWidth: number;
  readonly seed: number;
}

export interface GroundPondMask {
  readonly x: number;
  readonly row: number;
  readonly rx: number;
  readonly ry: number;
  readonly seed: number;
  readonly sizeClass?: "small" | "medium" | "large" | "lake";
  readonly tributary?: GroundTributarySpec;
}

export interface GroundRiverCrossing {
  readonly x: number;
  readonly row: number;
  readonly halfWidth: number;
  readonly kind: "bridge" | "ford";
}

export interface GroundRiverSpec {
  readonly baseRow: number;
  readonly halfWidth: number;
  readonly amp1: number;
  readonly freq1: number;
  readonly phase1: number;
  readonly amp2: number;
  readonly freq2: number;
  readonly phase2: number;
  readonly crossings: readonly GroundRiverCrossing[];
}

export function evalRiverCenterRow(river: GroundRiverSpec, x: number): number {
  return (
    river.baseRow +
    river.amp1 * Math.sin(x * river.freq1 + river.phase1) +
    river.amp2 * Math.sin(x * river.freq2 + river.phase2)
  );
}

/** Signed distance to a curved river-to-pond tributary stream (`< 0` inside water, `> 0` dry land). */
export function evalTributaryDist(t: GroundTributarySpec, x: number, worldRow: number): number {
  const pad = t.halfWidth + 24;
  const minX = Math.min(t.fromX, t.ctrlX, t.toX) - pad;
  const maxX = Math.max(t.fromX, t.ctrlX, t.toX) + pad;
  const minR = Math.min(t.fromRow, t.ctrlRow, t.toRow) - pad;
  const maxR = Math.max(t.fromRow, t.ctrlRow, t.toRow) + pad;
  if (x < minX || x > maxX || worldRow < minR || worldRow > maxR) return 9999;

  const STEPS = 10;
  let bestDistSq = 1e12;
  let bestU = 0.5;
  let px0 = t.fromX;
  let py0 = t.fromRow;
  for (let s = 1; s <= STEPS; s++) {
    const u1 = s / STEPS;
    const inv = 1 - u1;
    const px1 = inv * inv * t.fromX + 2 * inv * u1 * t.ctrlX + u1 * u1 * t.toX;
    const py1 = inv * inv * t.fromRow + 2 * inv * u1 * t.ctrlRow + u1 * u1 * t.toRow;
    const segX = px1 - px0;
    const segY = py1 - py0;
    const lenSq = segX * segX + segY * segY || 1;
    const k = Math.max(0, Math.min(1, ((x - px0) * segX + (worldRow - py0) * segY) / lenSq));
    const cx = px0 + segX * k;
    const cy = py0 + segY * k;
    const dSq = (x - cx) * (x - cx) + (worldRow - cy) * (worldRow - cy);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestU = (s - 1 + k) / STEPS;
    }
    px0 = px1;
    py0 = py1;
  }
  const wobble = Math.sin(bestU * 14 + t.seed) * 1.8;
  // Gentle organic flare at river junction (u -> 0) and pond inlet mouth (u -> 1)
  const flare = 1 + 0.35 * Math.pow(1 - bestU, 3) + 0.45 * Math.pow(bestU, 3);
  return Math.sqrt(bestDistSq) - (t.halfWidth * flare + wobble);
}

/** Smooth minimum for natural river-tributary-pond mouth blending. */
function sminWater(a: number, b: number, k = 8): number {
  const h = Math.max(0, k - Math.abs(a - b));
  return Math.min(a, b) - (h * h) / (4 * k);
}

/**
 * Signed distance to water (`< 0` inside pond/river, `> 0` dry land) plus crossing info (`bridge` / `ford`).
 * Shared by `ground.ts` painting and `world.ts` shoreline sliding collision so visuals & physics match 1:1.
 */
export function evalWaterAt(
  x: number,
  worldRow: number,
  ponds?: readonly GroundPondMask[],
  river?: GroundRiverSpec | null
): { dWater: number; crossingKind: "bridge" | "ford" | null; isRiver: boolean } {
  let bestD = 9999;
  let isRiver = false;
  let crossingKind: "bridge" | "ford" | null = null;

  if (river) {
    const cRow = evalRiverCenterRow(river, x);
    const waveW = Math.sin(x * 0.031 + river.phase2) * 3.5;
    const halfW = river.halfWidth + waveW;
    const dRiv = Math.abs(worldRow - cRow) - halfW;
    if (dRiv < bestD) {
      bestD = dRiv;
      isRiver = true;
    }
    if (dRiv < 14) {
      for (let i = 0; i < river.crossings.length; i++) {
        const cr = river.crossings[i];
        if (Math.abs(x - cr.x) <= cr.halfWidth) {
          crossingKind = cr.kind;
          break;
        }
      }
    }
  }

  if (ponds && ponds.length > 0) {
    for (let i = 0; i < ponds.length; i++) {
      const p = ponds[i];
      let dLocal = 9999;
      const dx = x - p.x;
      const dy = worldRow - p.row;
      if (Math.abs(dx) <= p.rx * 1.24 + 28 && Math.abs(dy) <= p.ry * 1.24 + 28) {
        const ang = Math.atan2(dy, dx);
        const lobe =
          1 +
          0.11 * Math.sin(ang * 2 + p.seed) +
          0.07 * Math.cos(ang * 3 - p.seed * 1.7) +
          0.04 * Math.sin(ang * 5 + p.seed * 0.6);
        const nx = dx / (p.rx * lobe);
        const ny = dy / (p.ry * lobe);
        const r = Math.hypot(nx, ny);
        dLocal = (r - 1) * Math.min(p.rx, p.ry);
      }
      if (p.tributary) {
        const dTrib = evalTributaryDist(p.tributary, x, worldRow);
        if (dTrib < 9998) {
          dLocal = dLocal < 9998 ? sminWater(dLocal, dTrib, 9) : dTrib;
        }
      }
      if (dLocal < 9998) {
        const merged = bestD < 9998 ? sminWater(bestD, dLocal, 8) : dLocal;
        if (dLocal < bestD) isRiver = false;
        bestD = merged;
      }
    }
  }

  return { dWater: bestD, crossingKind, isRiver };
}

export type GroundBiomeFamily = "temperate" | "desert" | "snow" | "undead";

export function biomeToGroundFamily(biome?: string): GroundBiomeFamily {
  if (biome === "desert" || biome === "snow" || biome === "undead") return biome;
  return "temperate";
}

export interface GroundChunkPaintSpec {
  readonly width?: number;
  readonly northRow: number;
  readonly height: number;
  readonly forestShade: number;
  readonly prevForestShade?: number;
  readonly biome?: string;
  readonly prevBiome?: string;
  readonly dirtMasks?: readonly GroundDirtMask[];
  readonly ponds?: readonly GroundPondMask[];
  readonly river?: GroundRiverSpec | null;
  evalRoadX(row: number): number;
  evalPathRadius(row: number): number;
  evalForkXs?(row: number): readonly number[];
  evalStubRoads?(row: number): readonly GroundStubRoadSpan[];
}

export function legacyRoad(y: number): number {
  const s = y - 2432;
  return 640 / 2 + 49 * Math.sin(s / 179 + 0.7) + 25 * Math.sin(s / 83) + 13 * Math.sin(s / 49 + 1.4);
}

export function legacyPathRadius(y: number): number {
  const s = y - 2432;
  return Math.round(30 + 5 * Math.sin(s / 119 + 0.3) + 3 * Math.sin(s / 53) + 2 * Math.sin(s / 17));
}

let dynamicRoadFn: ((row: number) => number) | null = null;
let dynamicRadiusFn: ((row: number) => number) | null = null;

export function setDynamicRoadSampler(
  roadFn: ((row: number) => number) | null,
  radiusFn: ((row: number) => number) | null
): void {
  dynamicRoadFn = roadFn;
  dynamicRadiusFn = radiusFn;
}

export function road(y: number): number {
  return dynamicRoadFn ? dynamicRoadFn(y) : legacyRoad(y);
}

export function pathRadius(y: number): number {
  return dynamicRadiusFn ? dynamicRadiusFn(y) : legacyPathRadius(y);
}

interface TilesetPixels {
  readonly sheet: HTMLImageElement;
  readonly grass64: Uint32Array;
  readonly dirt64: Uint32Array;
  readonly darkEarth32: number;
  readonly grassShadow32: number;
  readonly grassMid32: number;
  readonly grassWarm32: number;
  readonly grassBright32: number;
}

interface BiomeTilePack {
  readonly family: GroundBiomeFamily;
  readonly ground64: Uint32Array;
  readonly road64: Uint32Array;
  readonly darkEarth32: number;
  readonly turfShadow32: number;
  readonly turfMid32: number;
  readonly turfWarm32: number;
  readonly turfBright32: number;
}

interface WaterTilePack {
  readonly water64: Uint32Array;
  readonly bankR: number;
  readonly bankG: number;
  readonly bankB: number;
}

let cachedTileset: TilesetPixels | null = null;
const biomeTilePacks = new Map<GroundBiomeFamily, BiomeTilePack>();
const waterTilePacks = new Map<GroundBiomeFamily, WaterTilePack[]>();

/**
 * Extract the seamless pure-water `64×64` tile from a PixelLab Pro `256×256` (4×4) Wang Water Tileset
 * (or standalone `64×64` water tile) by picking the cell with the coolest, calmest water signature.
 */
function extractWaterPackFromSheet(img: HTMLImageElement): WaterTilePack {
  const w = img.naturalWidth || 64;
  const h = img.naturalHeight || 64;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  const src32 = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);

  if (w < 128 || h < 128) {
    const water64 = extractTile64(img);
    const [wr, wg, wb] = avgTileRgb(water64);
    return { water64, bankR: wr * 0.9, bankG: wg * 0.86, bankB: wb * 0.72 };
  }

  // PixelLab tileset15_4x4 Pro Wang 256×256 sheets place `wang_0` (all-lower pure water) directly at (128, 64).
  const water64 = new Uint32Array(64 * 64);
  if (w === 256 && h === 256) {
    for (let ty = 0; ty < 64; ty++) {
      const rowOff = (64 + ty) * 256 + 128;
      const dstOff = ty * 64;
      for (let tx = 0; tx < 64; tx++) {
        water64[dstOff + tx] = src32[rowOff + tx];
      }
    }
    const [mr, mg, mb] = avgTileRgb(water64);
    return {
      water64,
      bankR: Math.max(36, Math.min(130, mr * 1.12)),
      bankG: Math.max(36, Math.min(124, mg * 0.94)),
      bankB: Math.max(32, Math.min(110, mb * 0.78)),
    };
  }

  const cols = Math.floor(w / 64);
  const rows = Math.floor(h / 64);
  let bestScore = -Infinity;
  let bankR = 78;
  let bankG = 70;
  let bankB = 54;

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let sr = 0, sg = 0, sb = 0, sLum = 0, sLumSq = 0;
      for (let ty = 0; ty < 64; ty += 2) {
        const rowOff = (cy * 64 + ty) * w + cx * 64;
        for (let tx = 0; tx < 64; tx += 2) {
          const px = src32[rowOff + tx];
          const r = px & 0xff;
          const gg = (px >>> 8) & 0xff;
          const b = (px >>> 16) & 0xff;
          sr += r; sg += gg; sb += b;
          const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
          sLum += lum;
          sLumSq += lum * lum;
        }
      }
      const n = 32 * 32;
      const mr = sr / n, mg = sg / n, mb = sb / n;
      const meanL = sLum / n;
      const stdL = Math.sqrt(Math.max(0, sLumSq / n - meanL * meanL));
      const coolness = (mb + mg * 0.55) - mr * 1.15 - meanL * 0.45;
      const score = coolness - stdL * 2.2;
      if (score > bestScore) {
        bestScore = score;
        for (let ty = 0; ty < 64; ty++) {
          const rowOff = (cy * 64 + ty) * w + cx * 64;
          const dstOff = ty * 64;
          for (let tx = 0; tx < 64; tx++) {
            water64[dstOff + tx] = src32[rowOff + tx];
          }
        }
        bankR = Math.max(36, Math.min(130, mr * 1.12));
        bankG = Math.max(36, Math.min(124, mg * 0.94));
        bankB = Math.max(32, Math.min(110, mb * 0.78));
      }
    }
  }
  return { water64, bankR, bankG, bankB };
}

/** Register optional PixelLab Pro Wang Water Tilesets per biome (supports multi-variant pond/river variety). */
export function registerWaterGroundTiles(
  sheets: Partial<Record<GroundBiomeFamily, readonly (HTMLImageElement | null | undefined)[]>>
): void {
  for (const fam of ["temperate", "desert", "snow", "undead"] as const) {
    const list = sheets[fam];
    if (!list || list.length === 0) continue;
    const packs: WaterTilePack[] = [];
    for (let i = 0; i < list.length; i++) {
      const im = list[i];
      if (im && im.naturalWidth >= 64 && im.naturalHeight >= 64) {
        packs.push(extractWaterPackFromSheet(im));
      }
    }
    if (packs.length > 0) waterTilePacks.set(fam, packs);
  }
}

function extractTile64(img: HTMLImageElement): Uint32Array {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, 64, 64);
  return new Uint32Array(g.getImageData(0, 0, 64, 64).data.buffer);
}

function packRgba32(r: number, g: number, b: number): number {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return (0xff << 24) | (cb << 16) | (cg << 8) | cr;
}

function avgTileRgb(tile: Uint32Array): [number, number, number] {
  let sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < tile.length; i += 4) {
    const px = tile[i];
    sr += px & 0xff;
    sg += (px >>> 8) & 0xff;
    sb += (px >>> 16) & 0xff;
  }
  const n = tile.length / 4;
  return [sr / n, sg / n, sb / n];
}

/**
 * Extract a clean 7-stop PixelLab ground/road palette from a standalone 64×64 biome tile (filtering out
 * baked-on 3D grass tufts, rocks, and non-wrapping border clutter) and remap it onto the proven seamless
 * `21940b27` micro-grain carrier so biome terrain tiles seamlessly with zero wallpaper streaks.
 */
function buildCleanBiomeGrain64(
  rawTile64: Uint32Array,
  carrier64: Uint32Array,
  filterFn: (r: number, g: number, b: number, lum: number) => boolean
): Uint32Array {
  const clean: { px: number; lum: number }[] = [];
  const all: { px: number; lum: number }[] = [];
  for (let i = 0; i < rawTile64.length; i++) {
    const px = rawTile64[i];
    const r = px & 0xff;
    const g = (px >>> 8) & 0xff;
    const b = (px >>> 16) & 0xff;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const entry = { px: (0xff << 24) | (b << 16) | (g << 8) | r, lum };
    all.push(entry);
    if (filterFn(r, g, b, lum)) clean.push(entry);
  }
  const src = clean.length >= 256 ? clean : all;
  src.sort((a, b) => a.lum - b.lum);
  const quantiles = [0.10, 0.25, 0.40, 0.55, 0.70, 0.84, 0.94] as const;
  const ramp = new Uint32Array(quantiles.length);
  for (let k = 0; k < quantiles.length; k++) {
    ramp[k] = src[Math.min(src.length - 1, Math.floor(src.length * quantiles[k]))].px;
  }

  let cMin = Infinity;
  let cMax = -Infinity;
  const cLum = new Float32Array(carrier64.length);
  for (let i = 0; i < carrier64.length; i++) {
    const px = carrier64[i];
    const l = 0.299 * (px & 0xff) + 0.587 * ((px >>> 8) & 0xff) + 0.114 * ((px >>> 16) & 0xff);
    cLum[i] = l;
    if (l < cMin) cMin = l;
    if (l > cMax) cMax = l;
  }
  const invSpan = cMax > cMin + 1 ? 1 / (cMax - cMin) : 0;
  const out = new Uint32Array(64 * 64);
  for (let ty = 0; ty < 64; ty++) {
    const rowOff = ty * 64;
    for (let tx = 0; tx < 64; tx++) {
      const idx = rowOff + tx;
      const norm = (cLum[idx] - cMin) * invSpan;
      const dither = (hash2(tx, ty) - 0.5) * 0.10;
      const t = Math.max(0, Math.min(0.9999, norm + dither));
      out[idx] = ramp[Math.floor(t * ramp.length)];
    }
  }
  return out;
}

/** Register optional biome ground/road 64×64 tile sprites for Desert, Snow & Undead crossfades. */
export function registerBiomeGroundTiles(tiles: {
  desertGround?: HTMLImageElement | null;
  desertRoad?: HTMLImageElement | null;
  snowGround?: HTMLImageElement | null;
  snowRoad?: HTMLImageElement | null;
  undeadGround?: HTMLImageElement | null;
  baseSheet?: HTMLImageElement | null;
}): void {
  const baseTs = tiles.baseSheet ? getTilesetPixels(tiles.baseSheet) : cachedTileset;
  if (tiles.desertGround && tiles.desertRoad) {
    const rawG = extractTile64(tiles.desertGround);
    const rawR = extractTile64(tiles.desertRoad);
    const g64 = baseTs
      ? buildCleanBiomeGrain64(rawG, baseTs.dirt64, (r, g, b, lum) => lum >= 150 && (r - g) >= 36 && (r - b) >= 74)
      : rawG;
    const r64 = baseTs
      ? buildCleanBiomeGrain64(rawR, baseTs.dirt64, (r, _g, b, lum) => lum >= 98 && lum <= 146 && (r - b) >= 70)
      : rawR;
    const [gr, gg, gb] = avgTileRgb(g64);
    const [rr, rg, rb] = avgTileRgb(r64);
    biomeTilePacks.set("desert", {
      family: "desert",
      ground64: g64,
      road64: r64,
      darkEarth32: packRgba32(rr * 0.68, rg * 0.63, rb * 0.56),
      turfShadow32: packRgba32(gr * 0.80, gg * 0.76, gb * 0.70),
      turfMid32: packRgba32(gr * 0.94, gg * 0.91, gb * 0.86),
      turfWarm32: packRgba32(gr * 1.03, gg * 1.01, gb * 0.94),
      turfBright32: packRgba32(gr * 1.11, gg * 1.08, gb * 1.01),
    });
  }
  if (tiles.snowGround && tiles.snowRoad) {
    const rawG = extractTile64(tiles.snowGround);
    const rawR = extractTile64(tiles.snowRoad);
    const g64 = baseTs
      ? buildCleanBiomeGrain64(rawG, baseTs.grass64, (r, _g, b, lum) => lum >= 200 && b >= r - 18)
      : rawG;
    const r64 = baseTs
      ? buildCleanBiomeGrain64(rawR, baseTs.dirt64, (_r, _g, _b, lum) => lum >= 74 && lum <= 178)
      : rawR;
    const [gr, gg, gb] = avgTileRgb(g64);
    const [rr, rg, rb] = avgTileRgb(r64);
    biomeTilePacks.set("snow", {
      family: "snow",
      ground64: g64,
      road64: r64,
      darkEarth32: packRgba32(rr * 0.62, rg * 0.66, rb * 0.74),
      turfShadow32: packRgba32(gr * 0.76, gg * 0.81, gb * 0.90),
      turfMid32: packRgba32(gr * 0.91, gg * 0.95, gb * 0.99),
      turfWarm32: packRgba32(gr * 0.98, gg * 1.0, gb * 1.03),
      turfBright32: packRgba32(Math.min(252, gr * 1.07), Math.min(254, gg * 1.08), Math.min(255, gb * 1.10)),
    });
  }
  if (tiles.undeadGround && baseTs) {
    const rawG = extractTile64(tiles.undeadGround);
    const g64 = buildCleanBiomeGrain64(
      rawG,
      baseTs.grass64,
      (r, g, _b, lum) => lum >= 42 && lum <= 82 && !(g > r * 0.84 && lum > 68)
    );
    const r64 = new Uint32Array(64 * 64);
    for (let i = 0; i < r64.length; i++) {
      const px = baseTs.dirt64[i];
      const r = px & 0xff;
      const g = (px >>> 8) & 0xff;
      const b = (px >>> 16) & 0xff;
      const lum = r * 0.32 + g * 0.52 + b * 0.16;
      r64[i] = packRgba32(lum * 0.52 + 8, lum * 0.51 + 8, lum * 0.50 + 10);
    }
    const [gr, gg, gb] = avgTileRgb(g64);
    const [rr, rg, rb] = avgTileRgb(r64);
    biomeTilePacks.set("undead", {
      family: "undead",
      ground64: g64,
      road64: r64,
      darkEarth32: packRgba32(rr * 0.58, rg * 0.58, rb * 0.62),
      turfShadow32: packRgba32(gr * 0.74, gg * 0.78, gb * 0.76),
      turfMid32: packRgba32(gr * 0.93, gg * 0.95, gb * 0.93),
      turfWarm32: packRgba32(gr * 1.04, gg * 1.06, gb * 1.02),
      turfBright32: packRgba32(gr * 1.14, gg * 1.17, gb * 1.11),
    });
  }
}

function getBiomeTilePack(sheet: HTMLImageElement, family: GroundBiomeFamily): BiomeTilePack {
  const ts = getTilesetPixels(sheet);
  if (family !== "temperate") {
    const custom = biomeTilePacks.get(family);
    if (custom) return custom;
  }
  return {
    family: "temperate",
    ground64: ts.grass64,
    road64: ts.dirt64,
    darkEarth32: ts.darkEarth32,
    turfShadow32: ts.grassShadow32,
    turfMid32: ts.grassMid32,
    turfWarm32: ts.grassWarm32,
    turfBright32: ts.grassBright32,
  };
}

function getTilesetPixels(sheet: HTMLImageElement): TilesetPixels {
  if (cachedTileset && cachedTileset.sheet === sheet) {
    return cachedTileset;
  }
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  g.drawImage(sheet, 0, 0);
  const img = g.getImageData(0, 0, 256, 256);
  const src32 = new Uint32Array(img.data.buffer);

  const grass64 = new Uint32Array(64 * 64);
  const dirt64 = new Uint32Array(64 * 64);
  for (let ty = 0; ty < 64; ty++) {
    const dirtRowOff = ty * 256;
    const grassRowOff = (64 + ty) * 256 + 128;
    const dstOff = ty * 64;
    for (let tx = 0; tx < 64; tx++) {
      dirt64[dstOff + tx] = src32[dirtRowOff + tx];
      grass64[dstOff + tx] = src32[grassRowOff + tx];
    }
  }

  // Sample exact endian-native pixel-art transition lip colors directly from 21940b27 tiles (3,1) & (1,3).
  const darkEarth32 = src32[(192 + 37) * 256 + (64 + 16)];
  const grassShadow32 = src32[(64 + 16) * 256 + (192 + 35)];
  const grassMid32 = src32[(192 + 32) * 256 + (64 + 16)];
  const grassWarm32 = src32[(64 + 16) * 256 + (192 + 32)];
  const grassBright32 = src32[(64 + 16) * 256 + (192 + 33)];

  cachedTileset = {
    sheet,
    grass64,
    dirt64,
    darkEarth32,
    grassShadow32,
    grassMid32,
    grassWarm32,
    grassBright32,
  };
  return cachedTileset;
}

const SLICE_BUF_MAX_ROWS = 128;
let cachedSliceWidth = 0;
let cachedSliceImgData: ImageData | null = null;
let cachedSliceU32: Uint32Array | null = null;

function ensureSliceBuffer(ctx: CanvasRenderingContext2D, width: number): {
  imgData: ImageData;
  buf32: Uint32Array;
} {
  if (!cachedSliceImgData || !cachedSliceU32 || cachedSliceWidth !== width) {
    cachedSliceImgData = ctx.createImageData(width, SLICE_BUF_MAX_ROWS);
    cachedSliceU32 = new Uint32Array(cachedSliceImgData.data.buffer);
    cachedSliceWidth = width;
  }
  return { imgData: cachedSliceImgData, buf32: cachedSliceU32 };
}

function sminPoly(a: number, b: number, k: number): number {
  const diff = Math.abs(a - b);
  if (diff >= k) return a < b ? a : b;
  const h = (k - diff) / k;
  return (a < b ? a : b) - h * h * k * 0.25;
}

/** Fast deterministic world-locked 2D hash in `[0..1]`. */
function hash2(ix: number, iy: number): number {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * (1 / 4294967295);
}

/** Smooth Hermite-interpolated 2D value noise in `[0..1]`, seamless across chunk boundaries. */
function vnoise(x: number, y: number): number {
  const ix = x >= 0 ? (x | 0) : ((x | 0) === x ? (x | 0) : (x | 0) - 1);
  const iy = y >= 0 ? (y | 0) : ((y | 0) === y ? (y | 0) : (y | 0) - 1);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix, iy);
  const n10 = hash2(ix + 1, iy);
  const n01 = hash2(ix, iy + 1);
  const n11 = hash2(ix + 1, iy + 1);
  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

/** 2-octave centered fractal noise in `[-1..+1]` for organic road/campsite edge erosion. */
function fbm2(x: number, y: number, invScale1: number, invScale2: number): number {
  const a = vnoise(x * invScale1, y * invScale1) - 0.5;
  const b = vnoise(x * invScale2 + 31.7, y * invScale2 - 19.3) - 0.5;
  return a * 1.32 + b * 0.68;
}

/** Subtle integer RGB brightness/warmth nudge on an ABGR Uint32 pixel (little-endian canvas ImageData). */
function tintPixel32(px: number, dr: number, dg: number, db: number): number {
  let r = (px & 0xff) + dr;
  let g = ((px >>> 8) & 0xff) + dg;
  let b = ((px >>> 16) & 0xff) + db;
  if (r < 0) r = 0; else if (r > 255) r = 255;
  if (g < 0) g = 0; else if (g > 255) g = 255;
  if (b < 0) b = 0; else if (b > 255) b = 255;
  return (px & 0xff000000) | (b << 16) | (g << 8) | r;
}

/** World-locked 2px clump + 1px grass-blade tip contour offset (`[-2.1..+2.4]` px, seamless across chunks). */
function grassTuftJitter(x: number, worldRow: number): number {
  const cx = x >> 1;
  const cy = worldRow >> 1;
  let h = Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const clump = ((h >>> 24) & 255) / 255; // 0..1

  let b = Math.imul(x, 2246822519) ^ Math.imul(worldRow >> 1, 3266489917);
  b = Math.imul(b ^ (b >>> 15), 668265263);
  const blade = ((b >>> 24) & 255) / 255; // 0..1

  return (clump - 0.45) * 2.85 + (blade - 0.5) * 1.45;
}

function ellipseSdf(dx: number, dy: number, rx: number, ry: number): number {
  const nx = dx / rx;
  const ny = dy / ry;
  const q = Math.hypot(nx, ny);
  if (q < 1e-4) return -Math.min(rx, ry);
  const grad = Math.hypot(dx / (rx * rx), dy / (ry * ry));
  return grad > 1e-6 ? ((q - 1) * q) / grad : (q - 1) * Math.min(rx, ry);
}

function glazePixel32(px: number, keep256: number, addR: number, addG: number, addB: number): number {
  let r = ((px & 0xff) * keep256 + addR) >> 8;
  let g = (((px >>> 8) & 0xff) * keep256 + addG) >> 8;
  let b = (((px >>> 16) & 0xff) * keep256 + addB) >> 8;
  if (r > 255) r = 255;
  if (g > 255) g = 255;
  if (b > 255) b = 255;
  return 0xff000000 | (b << 16) | (g << 8) | r;
}

interface ActiveCampMask {
  x: number;
  row: number;
  rx: number;
  ry: number;
  hasTurnout: boolean;
  nearRoadX: number;
  turnoutX0: number;
  turnoutX1: number;
  turnoutRad: number;
  turnoutBendY: number;
  turnoutJoinY: number;
  turnoutY0: number;
  turnoutY1: number;
  seedOff: number;
  yPad: number;
  boundX0: number;
  boundX1: number;
}

// Zero-GC per-row road lane buffers & active camp mask scratch list.
const MAX_ROW_LANES = 8;
const rowLaneX = new Float64Array(MAX_ROW_LANES);
const rowLaneRad = new Float64Array(MAX_ROW_LANES);
const rowLaneInvHypot = new Float64Array(MAX_ROW_LANES);
const rowLaneAbsOff = new Float64Array(MAX_ROW_LANES);
const activeMasks: ActiveCampMask[] = [];

interface SdfSample {
  d: number;
  /** Signed distance to nearest road centerline (for subtle wagon ruts & center grass strips). */
  roadCenterAbs: number;
  roadRad: number;
  /** Distance to nearest camp center (for packed-earth firepit core vs grassy camp fringe). */
  campCoreFrac: number;
}

const sdfScratch: SdfSample = { d: 1e6, roadCenterAbs: 1e6, roadRad: 30, campCoreFrac: 1e6 };

function evalPixelSdf(
  x: number,
  worldRow: number,
  laneCount: number,
  maskCount: number,
  writeScratch = true
): number {
  // O(1) horizontal distance pre-pass: enables both outer early-reject (>29px) and solid road-interior fast-path (<-13.8px).
  let minRawLane = 1e6;
  let nearCenterAbs = 1e6;
  let nearLaneRad = 30;
  for (let i = 0; i < laneCount; i++) {
    const absOff = Math.abs(x - rowLaneX[i]) * rowLaneInvHypot[i];
    const rad = rowLaneRad[i];
    rowLaneAbsOff[i] = absOff;
    if (absOff < nearCenterAbs) {
      nearCenterAbs = absOff;
      nearLaneRad = rad;
    }
    const g = absOff - rad;
    if (g < minRawLane) minRawLane = g;
  }

  if (minRawLane > 29.0 || minRawLane < -13.8) {
    let inAnyMask = false;
    for (let m = 0; m < maskCount; m++) {
      const mk = activeMasks[m];
      if (Math.abs(worldRow - mk.row) <= mk.yPad && x >= mk.boundX0 && x <= mk.boundX1) {
        inAnyMask = true;
        break;
      }
    }
    if (!inAnyMask) {
      if (minRawLane > 29.0) {
        if (writeScratch) {
          sdfScratch.d = 100;
          sdfScratch.roadCenterAbs = 1e6;
          sdfScratch.campCoreFrac = 1e6;
        }
        return 100;
      }
      if (!(laneCount === 1 && nearLaneRad >= 24 && nearCenterAbs < 9.5)) {
        if (writeScratch) {
          sdfScratch.d = -10;
          sdfScratch.roadCenterAbs = nearCenterAbs;
          sdfScratch.roadRad = nearLaneRad;
          sdfScratch.campCoreFrac = 1e6;
        }
        return -10;
      }
    }
  }

  // Multi-scale organic domain warp breaks up straight ribbons and mathematical ovals.
  const macroErode = fbm2(x, worldRow, 1 / 52, 1 / 21);
  const mesoErode = vnoise(x * (1 / 11) + 7.3, worldRow * (1 / 11) - 13.1) - 0.5;
  const shoulderWave = macroErode * 7.4 + mesoErode * 5.2;

  let d = 1e6;
  for (let i = 0; i < laneCount; i++) {
    const absOff = rowLaneAbsOff[i];
    const rad = rowLaneRad[i];
    // Asymmetric organic road shoulders: eroded coves + subtle grassy encroachment fingers.
    let dl = absOff - rad + shoulderWave;

    // Occasional sparse grass islands poking up along the quiet center strip of wider dirt roads.
    if (laneCount === 1 && rad >= 24 && absOff < 9.5) {
      const stripNoise = vnoise(x * (1 / 14) + 51.2, worldRow * (1 / 24) - 9.4);
      const microStrip = vnoise(x * (1 / 6) - 3.7, worldRow * (1 / 8) + 17.5);
      const ridge = stripNoise * 0.72 + microStrip * 0.28;
      if (ridge > 0.67) {
        const centerStrength = (1 - absOff / 9.5) * (ridge - 0.67) * 32;
        if (centerStrength > 0) {
          // Carve a small organic grass patch inside the middle of the worn track.
          const grassIsland = centerStrength - 1.2;
          if (grassIsland > dl) dl = Math.min(3.4, dl + grassIsland);
        }
      }
    }

    d = i === 0 ? dl : sminPoly(d, dl, 12);
  }

  let bestCampCoreSq = 1e12;
  for (let m = 0; m < maskCount; m++) {
    const mk = activeMasks[m];
    const dy = worldRow - mk.row;
    if (Math.abs(dy) > mk.yPad || x < mk.boundX0 || x > mk.boundX1) continue;

    // Warp camp coordinates with multi-scale FBM so clearings are irregular worn earth, never plain ovals!
    const wx = (x - mk.x) + fbm2(x + mk.seedOff, worldRow - mk.seedOff, 1 / 46, 1 / 19) * (mk.rx * 0.28);
    const wy = dy + fbm2(x - mk.seedOff * 0.7, worldRow + mk.seedOff, 1 / 42, 1 / 17) * (mk.ry * 0.28);

    // Core trodden clearing around firepit/camp center (shrunk slightly vs raw mask so outer fringe breaks into grass).
    const coreRx = mk.rx * 0.78;
    const coreRy = mk.ry * 0.76;
    const nx = wx / coreRx;
    const ny = wy / coreRy;
    const normCoreSq = nx * nx + ny * ny;
    if (normCoreSq < bestCampCoreSq) bestCampCoreSq = normCoreSq;

    const minCoreR = coreRx < coreRy ? coreRx : coreRy;
    if (minCoreR >= 36 && normCoreSq < 0.36) {
      // Deep inside packed firepit core (dm < -14.4 < -3.6): skips ellipseSdf, wearField, and turnout math.
      d = sminPoly(d, -15, 16);
      continue;
    }

    const outRatio = 1 + 26 / Math.max(8, minCoreR);
    let dm: number;
    if (normCoreSq > outRatio * outRatio) {
      dm = 100;
    } else {
      dm = ellipseSdf(wx, wy, coreRx, coreRy);
      // Break up the outer campsite rim with dappled worn soil & creeping grass tufts (eliminates oval blob look!).
      if (dm > -14 && dm < 24) {
        const wearField =
          vnoise((x + mk.seedOff) * (1 / 17), (worldRow - mk.seedOff) * (1 / 17)) * 0.65 +
          vnoise((x - mk.seedOff) * (1 / 7.5), (worldRow + mk.seedOff) * (1 / 7.5)) * 0.35;
        // Stronger grass encroachment along the outer third of the campsite; solid trodden earth near the firepit.
        dm += (wearField - 0.44) * 20;
      }
    }

    // Gently curved, narrow worn footpath connecting roadside camps to the road (replaces stiff horizontal pill bar).
    if (
      mk.hasTurnout &&
      worldRow >= mk.turnoutY0 &&
      worldRow <= mk.turnoutY1 &&
      x >= mk.turnoutX0 - 38 &&
      x <= mk.turnoutX1 + 38
    ) {
      const span = Math.max(1, mk.turnoutX1 - mk.turnoutX0);
      const t = Math.max(0, Math.min(1, (x - mk.turnoutX0) / span));
      // Orient `u = 0` at road edge and `u = 1` at camp center.
      const campOnRight = mk.x >= mk.nearRoadX;
      const u = campOnRight ? t : 1 - t;
      // Smooth S-bend footpath centerline that meets the road at a natural angle (`turnoutJoinY`).
      const arch = Math.sin(u * Math.PI);
      const pathCenterY = mk.row + mk.turnoutJoinY * (1 - u) * (1 - u) + mk.turnoutBendY * arch;
      const pathDy = worldRow - pathCenterY;
      // Narrower in the middle (boot trail), flaring softly at the road mouth & camp entry.
      const pinch = 1 - 0.34 * arch;
      const effRad = mk.turnoutRad * pinch + mesoErode * 3.8 + macroErode * 3.2;
      const clampedX = x < mk.turnoutX0 ? mk.turnoutX0 : x > mk.turnoutX1 ? mk.turnoutX1 : x;
      let dt = Math.hypot(x - clampedX, pathDy) - effRad;
      // Occasional faint grass-scuff breaks along the edges of the footpath so it looks softly trodden.
      if (dt > -4 && dt < 9) {
        const trailScuff = vnoise(x * (1 / 10) + 19.4, worldRow * (1 / 10) - 7.1);
        dt += (trailScuff - 0.48) * 6.5;
      }
      dm = sminPoly(dm, dt, 15);
    }

    d = sminPoly(d, dm, 16);
  }

  // Organic roadside verge scatter: tiny trampled bare-earth scuffs fading out 2..15px off the road edge.
  if (d > 1.2 && d < 15.5) {
    const scuffMacro = vnoise(x * (1 / 18) + 11.1, worldRow * (1 / 18) + 27.3);
    const scuffMicro = vnoise(x * (1 / 6.5) - 21.4, worldRow * (1 / 6.5) + 4.9);
    const scuff = scuffMacro * 0.6 + scuffMicro * 0.4;
    const falloff = 1 - (d - 1.2) / 14.3;
    const threshold = 0.72 - falloff * 0.16;
    if (scuff > threshold) {
      const pull = (scuff - threshold) * 24 * falloff;
      d = Math.min(d, 2.2 - pull);
    }
  }

  if (writeScratch) {
    sdfScratch.d = d;
    sdfScratch.roadCenterAbs = nearCenterAbs;
    sdfScratch.roadRad = nearLaneRad;
    sdfScratch.campCoreFrac = bestCampCoreSq < 0.53 ? Math.sqrt(bestCampCoreSq) : 1e6;
  }
  return d;
}

function populateRowLanes(spec: GroundChunkPaintSpec, worldRow: number): number {
  const baseRad = spec.evalPathRadius(worldRow);
  const lanes = spec.evalForkXs ? spec.evalForkXs(worldRow) : null;
  let count = 0;

  if (baseRad > 1) {
    if (lanes && lanes.length > 1) {
      const laneRad = Math.max(21, Math.round(baseRad * 0.9));
      const lanesNext = spec.evalForkXs ? spec.evalForkXs(worldRow + 2) : null;
      const lanesPrev = spec.evalForkXs ? spec.evalForkXs(worldRow - 2) : null;
      for (let i = 0; i < lanes.length && count < MAX_ROW_LANES; i++) {
        const cx = lanes[i];
        let slope = 0;
        if (lanesNext && lanesPrev && i < lanesNext.length && i < lanesPrev.length) {
          slope = (lanesNext[i] - lanesPrev[i]) * 0.25;
        }
        rowLaneX[count] = cx;
        rowLaneRad[count] = laneRad;
        rowLaneInvHypot[count] = 1 / Math.sqrt(1 + slope * slope);
        count++;
      }
    } else if (count < MAX_ROW_LANES) {
      const cx = lanes && lanes.length === 1 ? lanes[0] : spec.evalRoadX(worldRow);
      const slope = (spec.evalRoadX(worldRow + 2) - spec.evalRoadX(worldRow - 2)) * 0.25;
      rowLaneX[count] = cx;
      rowLaneRad[count] = baseRad;
      rowLaneInvHypot[count] = 1 / Math.sqrt(1 + slope * slope);
      count++;
    }
  }

  if (spec.evalStubRoads) {
    const stubs = spec.evalStubRoads(worldRow);
    for (let s = 0; s < stubs.length && count < MAX_ROW_LANES; s++) {
      const st = stubs[s];
      if (st.radius >= 5) {
        rowLaneX[count] = st.x;
        rowLaneRad[count] = st.radius;
        rowLaneInvHypot[count] = st.invHypot ?? 1;
        count++;
      }
    }
  }
  return count;
}

const CROSSFADE_ROWS = 768; // 512–1024px smooth organic dithered biome border crossfade

const GLAZE_RGBA: Record<GroundBiomeFamily, readonly [number, number, number, number]> = {
  temperate: [255, 221, 149, 0.09],
  desert: [255, 196, 112, 0.11],
  snow: [205, 232, 255, 0.10],
  undead: [28, 38, 44, 0.16],
};

function prepareActiveMasks(spec: GroundChunkPaintSpec, y0: number, y1: number): number {
  const minWorldRow = spec.northRow + y0 - 48;
  const maxWorldRow = spec.northRow + y1 + 48;
  let maskCount = 0;
  const masks = spec.dirtMasks;
  if (masks && masks.length > 0) {
    for (let m = 0; m < masks.length; m++) {
      const mk = masks[m];
      const rx = Math.max(10, mk.rx);
      const ry = Math.max(10, mk.ry);
      if (mk.row + ry + 36 < minWorldRow || mk.row - ry - 36 > maxWorldRow) continue;

      let nearRoadX = spec.evalRoadX(mk.row);
      if (spec.evalForkXs) {
        const fk = spec.evalForkXs(mk.row);
        if (fk.length > 0) {
          let bestD = Infinity;
          for (let i = 0; i < fk.length; i++) {
            const d = Math.abs(fk[i] - mk.x);
            if (d < bestD) {
              bestD = d;
              nearRoadX = fk[i];
            }
          }
        }
      }
      const roadRad = spec.evalPathRadius(mk.row);
      const gap = Math.abs(mk.x - nearRoadX) - (rx + roadRad);
      const hasTurnout = !mk.noTurnout && gap <= 112;
      // Narrow organic boot-trail turnout (instead of a bulky oval-to-road bar).
      const turnoutRad = Math.max(11, Math.min(16, Math.round(ry * 0.22)));
      const h1 = hash2(Math.round(mk.x * 0.13), Math.round(mk.row * 0.13));
      const h2 = hash2(Math.round(mk.x * 0.27) + 19, Math.round(mk.row * 0.27) - 7);
      const turnoutBendY = (h1 - 0.5) * 34;
      const turnoutJoinY = (h2 - 0.5) * 38;
      const turnoutX0 = Math.min(mk.x, nearRoadX);
      const turnoutX1 = Math.max(mk.x, nearRoadX);
      const minCurveY = Math.min(0, turnoutJoinY) + Math.min(0, turnoutBendY);
      const maxCurveY = Math.max(0, turnoutJoinY) + Math.max(0, turnoutBendY);
      const yPad = Math.max(ry + 38, Math.abs(turnoutJoinY) + Math.abs(turnoutBendY) + 42);
      const campPadX = rx * 1.08 + 34;

      let slot = activeMasks[maskCount];
      if (!slot) {
        slot = {
          x: 0,
          row: 0,
          rx: 0,
          ry: 0,
          hasTurnout: false,
          nearRoadX: 0,
          turnoutX0: 0,
          turnoutX1: 0,
          turnoutRad: 0,
          turnoutBendY: 0,
          turnoutJoinY: 0,
          turnoutY0: 0,
          turnoutY1: 0,
          seedOff: 0,
          yPad: 0,
          boundX0: 0,
          boundX1: 0,
        };
        activeMasks[maskCount] = slot;
      }
      slot.x = mk.x;
      slot.row = mk.row;
      slot.rx = rx;
      slot.ry = ry;
      slot.hasTurnout = hasTurnout;
      slot.nearRoadX = nearRoadX;
      slot.turnoutX0 = turnoutX0;
      slot.turnoutX1 = turnoutX1;
      slot.turnoutRad = turnoutRad;
      slot.turnoutBendY = turnoutBendY;
      slot.turnoutJoinY = turnoutJoinY;
      slot.turnoutY0 = mk.row + minCurveY - turnoutRad - 16;
      slot.turnoutY1 = mk.row + maxCurveY + turnoutRad + 16;
      slot.seedOff = (h1 * 173 + h2 * 89) % 251;
      slot.yPad = yPad;
      slot.boundX0 = Math.min(mk.x - campPadX, hasTurnout ? turnoutX0 - 54 : Infinity);
      slot.boundX1 = Math.max(mk.x + campPadX, hasTurnout ? turnoutX1 + 54 : -Infinity);
      maskCount++;
    }
  }
  return maskCount;
}

function paintSubSlicePixels(
  curPack: BiomeTilePack,
  prevPack: BiomeTilePack,
  curFamily: GroundBiomeFamily,
  prevFamily: GroundBiomeFamily,
  hasBiomeCrossfade: boolean,
  maskCount: number,
  spec: GroundChunkPaintSpec,
  subY0: number,
  subH: number,
  outBuf32: Uint32Array,
  flipRowsInSubSlice: boolean
): void {
  const w = spec.width ?? PLAY_CHUNK_WIDTH;
  const h = spec.height;
  const hDenom = Math.max(1, h);
  const northShade = Math.max(0, spec.forestShade);
  const southShade = Math.max(0, spec.prevForestShade ?? Math.max(0, northShade - 0.35));

  const cg = GLAZE_RGBA[curFamily];
  const pg = GLAZE_RGBA[prevFamily];
  const curGlazeA = cg[3];
  const curGlazePR = cg[0] * curGlazeA;
  const curGlazePG = cg[1] * curGlazeA;
  const curGlazePB = cg[2] * curGlazeA;
  const prevGlazeA = pg[3];
  const prevGlazePR = pg[0] * prevGlazeA;
  const prevGlazePG = pg[1] * prevGlazeA;
  const prevGlazePB = pg[2] * prevGlazeA;

  const hasCanopyShade =
    (northShade > 0.001 || southShade > 0.001) &&
    (curFamily === "temperate" || prevFamily === "temperate");
  const canopyNorthAlpha = curFamily === "temperate" ? northShade * 0.16 : 0;
  const canopySouthAlpha = prevFamily === "temperate" ? southShade * 0.16 : 0;

  for (let localY = 0; localY < subH; localY++) {
    const y = subY0 + localY;
    const worldRow = spec.northRow + y;
    const tileRow = ((worldRow % 64) + 64) & 63;
    const grassRowOff = tileRow * 64;
    const dirtRowOff = tileRow * 64;
    const outRowOff = (flipRowsInSubSlice ? subH - 1 - localY : localY) * w;
    const rowShade = northShade + (southShade - northShade) * (y / hDenom);

    const distFromSouth = h - 1 - y;
    const inCrossfade = hasBiomeCrossfade && distFromSouth < CROSSFADE_ROWS;
    const tNorth = inCrossfade ? distFromSouth / CROSSFADE_ROWS : 1;
    const needTemp = curFamily === "temperate" || (inCrossfade && prevFamily === "temperate");
    const needDesert = curFamily === "desert" || (inCrossfade && prevFamily === "desert");
    const needSnow = curFamily === "snow" || (inCrossfade && prevFamily === "snow");
    const needUndead = curFamily === "undead" || (inCrossfade && prevFamily === "undead");

    // Precompute per-row biome glaze & south->north temperate canopy shade (fused directly into Step 1 & Step 3 writes).
    const uGlaze =
      hasBiomeCrossfade && y > h - CROSSFADE_ROWS
        ? Math.min(1, Math.max(0, (y - (h - CROSSFADE_ROWS)) / CROSSFADE_ROWS))
        : 0;
    const a1 = curGlazeA + (prevGlazeA - curGlazeA) * uGlaze;
    const pr1 = curGlazePR + (prevGlazePR - curGlazePR) * uGlaze;
    const pg1 = curGlazePG + (prevGlazePG - curGlazePG) * uGlaze;
    const pb1 = curGlazePB + (prevGlazePB - curGlazePB) * uGlaze;
    const a2 = hasCanopyShade
      ? Math.max(0, Math.min(1, canopyNorthAlpha + (canopySouthAlpha - canopyNorthAlpha) * (y / hDenom)))
      : 0;
    const oneMinusA2 = 1 - a2;
    const keep256 = Math.round((1 - a1) * oneMinusA2 * 256);
    const addR = Math.round((pr1 * oneMinusA2 + 18 * a2) * 256) + 128;
    const addG = Math.round((pg1 * oneMinusA2 + 36 * a2) * 256) + 128;
    const addB = Math.round((pb1 * oneMinusA2 + 14 * a2) * 256) + 128;

    // 1) Organic world-aligned biome ground floor (4px-block crossfade + conditional biome relief + fused glaze).
    const macroY1 = worldRow * (1 / 112);
    const macroY2 = worldRow * (1 / 44) - 13.7;
    const fleckY = worldRow * (1 / 13) + 5.1;
    const fleckThreshold =
      0.875 - rowShade * 0.065 + (curFamily === "undead" && !inCrossfade ? 0.045 : 0);

    for (let gx = 0; gx < w; gx += 4) {
      const m1 = vnoise(gx * (1 / 112), macroY1) - 0.5;
      const m2 = vnoise(gx * (1 / 44) + 23.4, macroY2) - 0.5;
      const meadowShift = m1 * 1.15 + m2 * 0.7; // ~[-0.9..+0.9]

      let tempDr = 0, tempDg = 0, tempDb = 0;
      if (needTemp) {
        tempDr = Math.round(meadowShift * 7.5);
        tempDg = Math.round(meadowShift * 9.5);
        tempDb = Math.round(meadowShift * 3.5);
      }

      // Smooth domain-warped lookup offsets for non-temperate biomes so micro-grain never aligns on a 64px grid.
      const warpX = Math.round(m2 * 19);
      const warpRowOff = ((((worldRow + Math.round(m1 * 19)) % 64) + 64) & 63) * 64;

      // Biome-specific world-space macro relief computed ONLY for active biomes on this row.
      let desertDr = 0, desertDg = 0, desertDb = 0;
      if (needDesert) {
        const desertRipple =
          Math.sin(gx * 0.21 + worldRow * 0.31 + m1 * 18 + m2 * 9) *
          (0.45 + 0.55 * Math.max(0, m1 + 0.5));
        const desertTone = Math.round(meadowShift * 8.5 + desertRipple * 6.5);
        desertDr = desertTone;
        desertDg = Math.round(desertTone * 0.78);
        desertDb = Math.round(desertTone * 0.48);
      }

      let snowDr = 0, snowDg = 0, snowDb = 0;
      if (needSnow) {
        const snowDrift = Math.sin(gx * 0.08 + worldRow * 0.13 + m1 * 14) * 0.55;
        const snowTone = Math.round(meadowShift * 6.5 + snowDrift * 5.5);
        snowDr = snowTone;
        snowDg = Math.round(snowTone * 0.95);
        snowDb = Math.round(snowTone * 0.78);
      }

      let undeadDr = 0, undeadDg = 0, undeadDb = 0;
      if (needUndead) {
        const undeadTone = Math.round(meadowShift * 4.6);
        undeadDr = undeadTone;
        undeadDg = undeadTone;
        undeadDb = Math.round(undeadTone * 0.85);
      }

      // Evaluate slow 28..96px crossfade field ONCE per 4px block instead of per 1px!
      const crossOrg =
        inCrossfade && distFromSouth > 2 && distFromSouth < CROSSFADE_ROWS - 2
          ? fbm2(gx, worldRow, 1 / 96, 1 / 28) * 0.34
          : 0;

      const fleckVal = vnoise(gx * (1 / 13) - 9.2, fleckY);
      const hasFleck = fleckVal > fleckThreshold;

      const blockEnd = Math.min(w, gx + 4);
      for (let x = gx; x < blockEnd; x++) {
        let pk = curPack;
        if (inCrossfade) {
          if (distFromSouth <= 2) pk = prevPack;
          else if (distFromSouth < CROSSFADE_ROWS - 2) {
            const dith = (hash2(x >> 1, worldRow >> 1) - 0.5) * 0.14;
            pk = 0.5 + crossOrg + dith < tNorth ? curPack : prevPack;
          }
        }
        const fam = pk.family;
        const sx = fam === "temperate" ? (x & 63) : ((x + warpX) & 63);
        const sRowOff = fam === "temperate" ? grassRowOff : warpRowOff;
        let px = pk.ground64[sRowOff + sx];
        if (hasFleck) {
          const sub = hash2(x >> 1, worldRow >> 1);
          if (sub > 0.68) {
            px = sub > 0.78 ? pk.road64[sRowOff + sx] : pk.turfShadow32;
          }
        }
        const dr = fam === "desert" ? desertDr : fam === "snow" ? snowDr : fam === "undead" ? undeadDr : tempDr;
        const dg = fam === "desert" ? desertDg : fam === "snow" ? snowDg : fam === "undead" ? undeadDg : tempDg;
        const db = fam === "desert" ? desertDb : fam === "snow" ? snowDb : fam === "undead" ? undeadDb : tempDb;
        if (dr !== 0 || dg !== 0 || db !== 0) px = tintPixel32(px, dr, dg, db);
        outBuf32[outRowOff + x] = glazePixel32(px, keep256, addR, addG, addB);
      }
    }

    // 2) Populate active road/fork/stub lanes and tight horizontal dirty span `[minX..maxX]`.
    const laneCount = populateRowLanes(spec, worldRow);
    let minX = w;
    let maxX = -1;
    for (let i = 0; i < laneCount; i++) {
      const span = rowLaneRad[i] / Math.max(0.45, rowLaneInvHypot[i]) + 34;
      const lx = Math.floor(rowLaneX[i] - span);
      const rx = Math.ceil(rowLaneX[i] + span);
      if (lx < minX) minX = lx;
      if (rx > maxX) maxX = rx;
    }
    for (let m = 0; m < maskCount; m++) {
      const mk = activeMasks[m];
      if (Math.abs(worldRow - mk.row) <= mk.yPad) {
        const lx = Math.floor(mk.boundX0);
        const rx = Math.ceil(mk.boundX1);
        if (lx < minX) minX = lx;
        if (rx > maxX) maxX = rx;
      }
    }

    if (minX < 0) minX = 0;
    if (maxX >= w) maxX = w - 1;

    // 3) Evaluate unified 2D organic dirt SDF + wagon ruts + packed firepit soil + 360-deg pixel-art overhangs.
    if (minX <= maxX) {
      let roadBlockKey = -1;
      let roadCrossOrg = 0;
      let roadWarpX = 0;
      let roadWarpRowOff = dirtRowOff;
      for (let x = minX; x <= maxX; x++) {
        const d = evalPixelSdf(x, worldRow, laneCount, maskCount, true);
        if (d > 5.8) continue;
        const bKey = x >> 2;
        if (bKey !== roadBlockKey) {
          roadBlockKey = bKey;
          const bx = bKey << 2;
          roadCrossOrg =
            inCrossfade && distFromSouth > 2 && distFromSouth < CROSSFADE_ROWS - 2
              ? fbm2(bx, worldRow, 1 / 96, 1 / 28) * 0.34
              : 0;
          if (curFamily !== "temperate" || (inCrossfade && prevFamily !== "temperate")) {
            roadWarpX = Math.round((vnoise(bx * (1 / 44) + 23.4, macroY2) - 0.5) * 17);
            roadWarpRowOff =
              ((((worldRow + Math.round((vnoise(bx * (1 / 72), macroY1) - 0.5) * 17)) % 64) + 64) & 63) * 64;
          }
        }
        let pk = curPack;
        if (inCrossfade) {
          if (distFromSouth <= 2) pk = prevPack;
          else if (distFromSouth < CROSSFADE_ROWS - 2) {
            const dith = (hash2(x >> 1, worldRow >> 1) - 0.5) * 0.14;
            pk = 0.5 + roadCrossOrg + dith < tNorth ? curPack : prevPack;
          }
        }
        const roadSampleIdx =
          pk.family === "temperate" ? dirtRowOff + (x & 63) : roadWarpRowOff + ((x + roadWarpX) & 63);

        if (d < -3.6) {
          let px = pk.road64[roadSampleIdx];
          // Subtle packed-earth wagon wheel ruts along the road & warm trodden earth inside camp cores.
          const roadR = sdfScratch.roadRad;
          const absOff = sdfScratch.roadCenterAbs;
          let toneDelta = 0;
          if (roadR >= 18 && absOff < roadR - 2) {
            const rutCenter = roadR * 0.44;
            const rutDist = Math.abs(absOff - rutCenter);
            if (rutDist < 4.5) {
              const rutMask = (1 - rutDist / 4.5) * (0.55 + 0.45 * vnoise(x * (1 / 18), worldRow * (1 / 36)));
              toneDelta -= rutMask * 11;
            } else if (absOff < roadR * 0.22) {
              toneDelta += (1 - absOff / (roadR * 0.22)) * 5.5;
            }
          }
          if (sdfScratch.campCoreFrac < 0.72) {
            toneDelta -= (1 - sdfScratch.campCoreFrac / 0.72) * 9;
          }
          toneDelta += (vnoise(x * (1 / 34) + 14.2, worldRow * (1 / 34) - 8.6) - 0.5) * 11;
          const td = Math.round(toneDelta);
          if (td !== 0) {
            px = tintPixel32(px, td, Math.round(td * 0.85), Math.round(td * 0.65));
          }
          outBuf32[outRowOff + x] = glazePixel32(px, keep256, addR, addG, addB);
          continue;
        }

        const dj = d + grassTuftJitter(x, worldRow);
        if (dj <= -1.35) {
          outBuf32[outRowOff + x] = glazePixel32(pk.road64[roadSampleIdx], keep256, addR, addG, addB);
        } else {
          const dSE = evalPixelSdf(x + 2, worldRow + 2, laneCount, maskCount, false);
          const northWestOverhang = dSE < d - 0.35;
          if (dj <= 0.0) {
            const rawPx =
              northWestOverhang || ((x ^ worldRow) & 1) === 0
                ? pk.darkEarth32
                : pk.road64[roadSampleIdx];
            outBuf32[outRowOff + x] = glazePixel32(rawPx, keep256, addR, addG, addB);
          } else if (dj <= 1.35) {
            outBuf32[outRowOff + x] = glazePixel32(pk.turfShadow32, keep256, addR, addG, addB);
          } else if (dj <= (northWestOverhang ? 3.5 : 2.35)) {
            const rawPx = northWestOverhang
              ? dj > 2.4
                ? pk.turfBright32
                : pk.turfWarm32
              : pk.turfMid32;
            outBuf32[outRowOff + x] = glazePixel32(rawPx, keep256, addR, addG, addB);
          }
        }
      }
    }

    // 4) Slice 11: 2D World-UV Rivers, Bridges/Fords & Ponds (zero cost on water-free rows).
    const ponds = spec.ponds;
    const river = spec.river;
    const hasWater = Boolean((ponds && ponds.length > 0) || river);
    if (hasWater) {
      let rowMayHitRiver = false;
      if (river) {
        const rivMaxAmp = Math.abs(river.amp1) + Math.abs(river.amp2) + river.halfWidth + 22;
        if (Math.abs(worldRow - river.baseRow) <= rivMaxAmp) rowMayHitRiver = true;
      }
      let rowMinPondX = w;
      let rowMaxPondX = -1;
      if (ponds) {
        for (let pi = 0; pi < ponds.length; pi++) {
          const p = ponds[pi];
          if (Math.abs(worldRow - p.row) <= p.ry * 1.24 + 18) {
            const lx = Math.max(0, Math.floor(p.x - p.rx * 1.24 - 18));
            const rx = Math.min(w - 1, Math.ceil(p.x + p.rx * 1.24 + 18));
            if (lx < rowMinPondX) rowMinPondX = lx;
            if (rx > rowMaxPondX) rowMaxPondX = rx;
          }
          if (p.tributary) {
            const tb = p.tributary;
            const tPad = tb.halfWidth + 24;
            const tMinR = Math.min(tb.fromRow, tb.ctrlRow, tb.toRow) - tPad;
            const tMaxR = Math.max(tb.fromRow, tb.ctrlRow, tb.toRow) + tPad;
            if (worldRow >= tMinR && worldRow <= tMaxR) {
              const lx = Math.max(0, Math.floor(Math.min(tb.fromX, tb.ctrlX, tb.toX) - tPad));
              const rx = Math.min(w - 1, Math.ceil(Math.max(tb.fromX, tb.ctrlX, tb.toX) + tPad));
              if (lx < rowMinPondX) rowMinPondX = lx;
              if (rx > rowMaxPondX) rowMaxPondX = rx;
            }
          }
        }
      }
      const wx0 = rowMayHitRiver ? 0 : rowMinPondX;
      const wx1 = rowMayHitRiver ? w - 1 : rowMaxPondX;
      if (wx0 <= wx1) {
        // Biome-tuned semi-realistic, slightly desaturated medieval water palettes (or PixelLab Wang water tile when registered)
        const fam = curFamily;
        const wPacks = waterTilePacks.get(fam);
        const waterPack =
          wPacks && wPacks.length > 0
            ? wPacks[Math.abs(Math.floor((river ? river.phase1 : ponds?.[0]?.seed ?? 0) * 13)) % wPacks.length]
            : null;
        const shallowR = fam === "desert" ? 82 : fam === "snow" ? 80 : fam === "undead" ? 58 : 66;
        const shallowG = fam === "desert" ? 116 : fam === "snow" ? 105 : fam === "undead" ? 74 : 96;
        const shallowB = fam === "desert" ? 106 : fam === "snow" ? 120 : fam === "undead" ? 64 : 90;
        const deepR = fam === "desert" ? 42 : fam === "snow" ? 39 : fam === "undead" ? 30 : 37;
        const deepG = fam === "desert" ? 76 : fam === "snow" ? 58 : fam === "undead" ? 42 : 62;
        const deepB = fam === "desert" ? 74 : fam === "snow" ? 74 : fam === "undead" ? 39 : 66;
        const bankR = waterPack ? waterPack.bankR : fam === "desert" ? 114 : fam === "snow" ? 102 : fam === "undead" ? 50 : 78;
        const bankG = waterPack ? waterPack.bankG : fam === "desert" ? 104 : fam === "snow" ? 108 : fam === "undead" ? 52 : 70;
        const bankB = waterPack ? waterPack.bankB : fam === "desert" ? 76 : fam === "snow" ? 114 : fam === "undead" ? 48 : 54;

        for (let x = wx0; x <= wx1; x++) {
          const wInfo = evalWaterAt(x, worldRow, ponds, rowMayHitRiver ? river : null);
          const dw = wInfo.dWater;
          if (dw > 9.5) continue;

          const jit = (vnoise(x * 0.14, worldRow * 0.14) - 0.5) * 2.6;
          const dwj = dw + jit;
          if (dwj > 8.5) continue;

          // Bridge deck sits on top of water — paint water cleanly underneath and subtle timber shadow on banks
          if (dwj > 0) {
            // Wet shoreline bank (mud / damp pebbles / oasis silt / frost shingle)
            const tBank = Math.max(0, Math.min(1, 1 - dwj / 8.5));
            const basePx = outBuf32[outRowOff + x];
            const br0 = basePx & 0xff;
            const bg0 = (basePx >>> 8) & 0xff;
            const bb0 = (basePx >>> 16) & 0xff;
            const k = tBank * (wInfo.crossingKind === "bridge" ? 0.55 : 0.72);
            const pebble = hash2(x >> 1, worldRow >> 1) > 0.84 && dwj < 4.5 ? 14 : 0;
            const nr = br0 + (bankR - br0) * k + pebble;
            const ng = bg0 + (bankG - bg0) * k + pebble * 0.95;
            const nb = bb0 + (bankB - bb0) * k + pebble * 0.85;
            outBuf32[outRowOff + x] = packRgba32(nr, ng, nb);
          } else {
            const depthT = Math.max(0, Math.min(1, -dwj / 22));
            const iceRim = fam === "snow" && dwj > -2.8 ? 48 : 0;
            const foam = dwj > -1.8 && hash2(x >> 1, worldRow >> 1) > 0.62 ? 22 : 0;
            if (waterPack) {
              const warpX = Math.round((vnoise(x * 0.045, worldRow * 0.045) - 0.5) * 10);
              const warpY = Math.round((vnoise(x * 0.045 + 11.7, worldRow * 0.045 - 6.3) - 0.5) * 10);
              const tPx = waterPack.water64[((((worldRow + warpY) % 64) + 64) & 63) * 64 + (((x + warpX) % 64 + 64) & 63)];
              const shade = 1.12 - depthT * 0.24;
              const wr = (tPx & 0xff) * shade + iceRim + foam;
              const wg = ((tPx >>> 8) & 0xff) * shade + iceRim + foam;
              const wb = ((tPx >>> 16) & 0xff) * shade + iceRim * 1.1 + foam;
              outBuf32[outRowOff + x] = glazePixel32(packRgba32(wr, wg, wb), keep256, addR, addG, addB);
            } else {
              const wave =
                Math.sin(x * 0.11 + worldRow * 0.23 + vnoise(x * 0.06, worldRow * 0.06) * 5.2) * 0.5 + 0.5;
              const glint = wave > 0.86 && depthT > 0.18 ? 12 : wave < 0.14 ? -6 : 0;
              const wr = shallowR + (deepR - shallowR) * depthT + glint + iceRim + foam;
              const wg = shallowG + (deepG - shallowG) * depthT + glint + iceRim + foam;
              const wb = shallowB + (deepB - shallowB) * depthT + glint + iceRim * 1.1 + foam;
              outBuf32[outRowOff + x] = glazePixel32(packRgba32(wr, wg, wb), keep256, addR, addG, addB);
            }
          }
        }
      }
    }
  }
}

/**
 * Time-sliced chunk painter (`[yStart, yEnd)` out of `0..spec.height`).
 * Renders an organic, world-locked grass/dirt terrain with eroded roadsides, subtle wagon ruts,
 * dappled non-blob campsites with winding boot-path turnouts, and authentic 360-degree pixel-art
 * grass-blade overhangs from `21940b27`.
 */
export function paintChunkSlice(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  spec: GroundChunkPaintSpec,
  yStart: number,
  yEnd: number
): void {
  const w = spec.width ?? PLAY_CHUNK_WIDTH;
  const h = spec.height;
  const y0 = Math.max(0, Math.floor(yStart));
  const y1 = Math.min(h, Math.ceil(yEnd));
  if (y0 >= y1) return;

  const curFamily = biomeToGroundFamily(spec.biome);
  const prevFamily = biomeToGroundFamily(spec.prevBiome ?? spec.biome);
  const curPack = getBiomeTilePack(sheet, curFamily);
  const prevPack = prevFamily === curFamily ? curPack : getBiomeTilePack(sheet, prevFamily);
  const hasBiomeCrossfade = curPack !== prevPack;
  const { imgData, buf32 } = ensureSliceBuffer(ctx, w);
  const maskCount = prepareActiveMasks(spec, y0, y1);

  for (let subY0 = y0; subY0 < y1; subY0 += SLICE_BUF_MAX_ROWS) {
    const subH = Math.min(SLICE_BUF_MAX_ROWS, y1 - subY0);
    paintSubSlicePixels(
      curPack,
      prevPack,
      curFamily,
      prevFamily,
      hasBiomeCrossfade,
      maskCount,
      spec,
      subY0,
      subH,
      buf32,
      false
    );
    ctx.putImageData(imgData, 0, subY0, 0, 0, w, subH);
  }
}

/**
 * Zero-canvas WebGL2 streaming painter: renders `[yStart, yEnd)` directly into a Y-flipped
 * RGBA `Uint32Array` ready for `gl.texSubImage2D(..., UNPACK_FLIP_Y_WEBGL = false)` at
 * `yoffset = spec.height - y1`. Returns the number of rows painted.
 */
export function paintChunkSliceToRgbaFlipped(
  sheet: HTMLImageElement,
  spec: GroundChunkPaintSpec,
  yStart: number,
  yEnd: number,
  dstU32: Uint32Array
): number {
  const h = spec.height;
  const y0 = Math.max(0, Math.floor(yStart));
  const y1 = Math.min(h, Math.ceil(yEnd));
  const subH = y1 - y0;
  if (subH <= 0) return 0;

  const curFamily = biomeToGroundFamily(spec.biome);
  const prevFamily = biomeToGroundFamily(spec.prevBiome ?? spec.biome);
  const curPack = getBiomeTilePack(sheet, curFamily);
  const prevPack = prevFamily === curFamily ? curPack : getBiomeTilePack(sheet, prevFamily);
  const hasBiomeCrossfade = curPack !== prevPack;
  const maskCount = prepareActiveMasks(spec, y0, y1);

  paintSubSlicePixels(
    curPack,
    prevPack,
    curFamily,
    prevFamily,
    hasBiomeCrossfade,
    maskCount,
    spec,
    y0,
    subH,
    dstU32,
    true
  );
  return subH;
}

/** Legacy synchronous single-call painter (used by `?editor` 640x3648 single-chunk mode). */
export function paint(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, rowOffset = 0, forestShade = 0) {
  paintChunkSlice(
    ctx,
    sheet,
    {
      width: EDITOR_CHUNK_WIDTH,
      northRow: rowOffset,
      height: CHUNK_HEIGHT,
      forestShade,
      prevForestShade: Math.max(0, forestShade - 0.5),
      evalRoadX: legacyRoad,
      evalPathRadius: legacyPathRadius,
    },
    0,
    CHUNK_HEIGHT
  );
}
