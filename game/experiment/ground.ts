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
  readonly ground64: Uint32Array;
  readonly road64: Uint32Array;
  readonly darkEarth32: number;
  readonly turfShadow32: number;
  readonly turfMid32: number;
  readonly turfWarm32: number;
  readonly turfBright32: number;
}

let cachedTileset: TilesetPixels | null = null;
const biomeTilePacks = new Map<GroundBiomeFamily, BiomeTilePack>();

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
    const g64 = extractTile64(tiles.desertGround);
    const r64 = extractTile64(tiles.desertRoad);
    const [gr, gg, gb] = avgTileRgb(g64);
    const [rr, rg, rb] = avgTileRgb(r64);
    biomeTilePacks.set("desert", {
      ground64: g64,
      road64: r64,
      darkEarth32: packRgba32(rr * 0.64, rg * 0.6, rb * 0.56),
      turfShadow32: packRgba32(gr * 0.78, gg * 0.74, gb * 0.68),
      turfMid32: packRgba32(gr * 0.94, gg * 0.91, gb * 0.86),
      turfWarm32: packRgba32(gr * 1.04, gg * 1.02, gb * 0.94),
      turfBright32: packRgba32(gr * 1.13, gg * 1.1, gb * 1.02),
    });
  }
  if (tiles.snowGround && tiles.snowRoad) {
    const g64 = extractTile64(tiles.snowGround);
    const r64 = extractTile64(tiles.snowRoad);
    const [gr, gg, gb] = avgTileRgb(g64);
    const [rr, rg, rb] = avgTileRgb(r64);
    biomeTilePacks.set("snow", {
      ground64: g64,
      road64: r64,
      darkEarth32: packRgba32(rr * 0.62, rg * 0.66, rb * 0.74),
      turfShadow32: packRgba32(gr * 0.74, gg * 0.8, gb * 0.9),
      turfMid32: packRgba32(gr * 0.9, gg * 0.94, gb * 0.99),
      turfWarm32: packRgba32(gr * 0.98, gg * 1.0, gb * 1.03),
      turfBright32: packRgba32(Math.min(252, gr * 1.08), Math.min(254, gg * 1.09), Math.min(255, gb * 1.12)),
    });
  }
  if (tiles.undeadGround && baseTs) {
    const g64 = extractTile64(tiles.undeadGround);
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
      ground64: g64,
      road64: r64,
      darkEarth32: packRgba32(rr * 0.58, rg * 0.58, rb * 0.62),
      turfShadow32: packRgba32(gr * 0.72, gg * 0.76, gb * 0.74),
      turfMid32: packRgba32(gr * 0.92, gg * 0.94, gb * 0.92),
      turfWarm32: packRgba32(gr * 1.04, gg * 1.06, gb * 1.02),
      turfBright32: packRgba32(gr * 1.15, gg * 1.18, gb * 1.12),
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
  const ix = Math.floor(x);
  const iy = Math.floor(y);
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
  seedOff: number;
}

// Zero-GC per-row road lane buffers & active camp mask scratch list.
const MAX_ROW_LANES = 8;
const rowLaneX = new Float64Array(MAX_ROW_LANES);
const rowLaneRad = new Float64Array(MAX_ROW_LANES);
const rowLaneInvHypot = new Float64Array(MAX_ROW_LANES);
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
  // Multi-scale organic domain warp breaks up straight ribbons and mathematical ovals.
  const macroErode = fbm2(x, worldRow, 1 / 52, 1 / 21);
  const mesoErode = vnoise(x * (1 / 11) + 7.3, worldRow * (1 / 11) - 13.1) - 0.5;

  let d = 1e6;
  let nearCenterAbs = 1e6;
  let nearLaneRad = 30;

  for (let i = 0; i < laneCount; i++) {
    const absOff = Math.abs(x - rowLaneX[i]) * rowLaneInvHypot[i];
    const rad = rowLaneRad[i];
    if (absOff < nearCenterAbs) {
      nearCenterAbs = absOff;
      nearLaneRad = rad;
    }
    // Asymmetric organic road shoulders: eroded coves + subtle grassy encroachment fingers.
    const shoulderWave = macroErode * 7.4 + mesoErode * 5.2;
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

  let bestCampCore = 1e6;
  for (let m = 0; m < maskCount; m++) {
    const mk = activeMasks[m];
    const dy = worldRow - mk.row;
    const yPad = Math.max(mk.ry + 38, Math.abs(mk.turnoutJoinY) + Math.abs(mk.turnoutBendY) + 42);
    if (Math.abs(dy) > yPad) continue;

    // Warp camp coordinates with multi-scale FBM so clearings are irregular worn earth, never plain ovals!
    const wx = (x - mk.x) + fbm2(x + mk.seedOff, worldRow - mk.seedOff, 1 / 46, 1 / 19) * (mk.rx * 0.28);
    const wy = dy + fbm2(x - mk.seedOff * 0.7, worldRow + mk.seedOff, 1 / 42, 1 / 17) * (mk.ry * 0.28);

    // Core trodden clearing around firepit/camp center (shrunk slightly vs raw mask so outer fringe breaks into grass).
    const coreRx = mk.rx * 0.78;
    const coreRy = mk.ry * 0.76;
    const normCore = Math.hypot(wx / coreRx, wy / coreRy);
    if (normCore < bestCampCore) bestCampCore = normCore;

    let dm = ellipseSdf(wx, wy, coreRx, coreRy);

    // Break up the outer campsite rim with dappled worn soil & creeping grass tufts (eliminates oval blob look!).
    if (dm > -14 && dm < 24) {
      const wearField =
        vnoise((x + mk.seedOff) * (1 / 17), (worldRow - mk.seedOff) * (1 / 17)) * 0.65 +
        vnoise((x - mk.seedOff) * (1 / 7.5), (worldRow + mk.seedOff) * (1 / 7.5)) * 0.35;
      // Stronger grass encroachment along the outer third of the campsite; solid trodden earth near the firepit.
      dm += (wearField - 0.44) * 20;
    }

    // Gently curved, narrow worn footpath connecting roadside camps to the road (replaces stiff horizontal pill bar).
    if (mk.hasTurnout) {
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
    sdfScratch.campCoreFrac = bestCampCore;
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
        rowLaneInvHypot[count] = 1;
        count++;
      }
    }
  }
  return count;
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
  const CROSSFADE_ROWS = 768; // 512–1024px smooth organic dithered biome border crossfade
  const { imgData, buf32 } = ensureSliceBuffer(ctx, w);

  // Prefilter dirt masks overlapping `[y0, y1)` and compute organic curved footpath turnouts.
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
          seedOff: 0,
        };
        activeMasks[maskCount] = slot;
      }
      slot.x = mk.x;
      slot.row = mk.row;
      slot.rx = rx;
      slot.ry = ry;
      slot.hasTurnout = hasTurnout;
      slot.nearRoadX = nearRoadX;
      slot.turnoutX0 = Math.min(mk.x, nearRoadX);
      slot.turnoutX1 = Math.max(mk.x, nearRoadX);
      slot.turnoutRad = turnoutRad;
      slot.turnoutBendY = turnoutBendY;
      slot.turnoutJoinY = turnoutJoinY;
      slot.seedOff = (h1 * 173 + h2 * 89) % 251;
      maskCount++;
    }
  }

  const northShade = Math.max(0, spec.forestShade);
  const southShade = Math.max(0, spec.prevForestShade ?? Math.max(0, northShade - 0.35));

  for (let subY0 = y0; subY0 < y1; subY0 += SLICE_BUF_MAX_ROWS) {
    const subH = Math.min(SLICE_BUF_MAX_ROWS, y1 - subY0);
    for (let localY = 0; localY < subH; localY++) {
      const y = subY0 + localY;
      const worldRow = spec.northRow + y;
      const tileRow = ((worldRow % 64) + 64) & 63;
      const grassRowOff = tileRow * 64;
      const dirtRowOff = tileRow * 64;
      const outRowOff = localY * w;
      const rowShade = northShade + (southShade - northShade) * (y / Math.max(1, h));

      const distFromSouth = h - 1 - y;
      const inCrossfade = hasBiomeCrossfade && distFromSouth < CROSSFADE_ROWS;
      const tNorth = inCrossfade ? distFromSouth / CROSSFADE_ROWS : 1;
      const pickPackAt = (pxX: number): BiomeTilePack => {
        if (!inCrossfade) return curPack;
        if (distFromSouth <= 2) return prevPack;
        if (distFromSouth >= CROSSFADE_ROWS - 2) return curPack;
        const nOrg = fbm2(pxX, worldRow, 1 / 96, 1 / 28) * 0.34;
        const dith = (hash2(pxX >> 1, worldRow >> 1) - 0.5) * 0.14;
        return 0.5 + nOrg + dith < tNorth ? curPack : prevPack;
      };

      // 1) Organic world-aligned biome ground floor (breaks up 64x64 tile repeat + 768px dithered border crossfade).
      const macroY1 = worldRow * (1 / 112);
      const macroY2 = worldRow * (1 / 44) - 13.7;
      const fleckY = worldRow * (1 / 13) + 5.1;
      const fleckThreshold = 0.875 - rowShade * 0.065;

      for (let gx = 0; gx < w; gx += 4) {
        const m1 = vnoise(gx * (1 / 112), macroY1) - 0.5;
        const m2 = vnoise(gx * (1 / 44) + 23.4, macroY2) - 0.5;
        const meadowShift = m1 * 1.15 + m2 * 0.7; // ~[-0.9..+0.9]
        const dr = Math.round(meadowShift * 7.5);
        const dg = Math.round(meadowShift * 9.5);
        const db = Math.round(meadowShift * 3.5);
        const fleckVal = vnoise(gx * (1 / 13) - 9.2, fleckY);
        const hasFleck = fleckVal > fleckThreshold;

        const blockEnd = Math.min(w, gx + 4);
        for (let x = gx; x < blockEnd; x++) {
          const pk = pickPackAt(x);
          let px = pk.ground64[grassRowOff + (x & 63)];
          if (hasFleck) {
            const sub = vnoise(x * (1 / 5.5) + 3.1, worldRow * (1 / 5.5) - 2.7);
            if (sub > 0.68) {
              px = sub > 0.78 ? pk.road64[dirtRowOff + (x & 63)] : pk.turfShadow32;
            }
          }
          buf32[outRowOff + x] = dr !== 0 || dg !== 0 ? tintPixel32(px, dr, dg, db) : px;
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
        const yPad = Math.max(mk.ry + 36, Math.abs(mk.turnoutJoinY) + Math.abs(mk.turnoutBendY) + 40);
        if (Math.abs(worldRow - mk.row) <= yPad) {
          const lx = Math.floor((mk.hasTurnout ? mk.turnoutX0 : mk.x) - mk.rx - 32);
          const rx = Math.ceil((mk.hasTurnout ? mk.turnoutX1 : mk.x) + mk.rx + 32);
          if (lx < minX) minX = lx;
          if (rx > maxX) maxX = rx;
        }
      }

      if (minX < 0) minX = 0;
      if (maxX >= w) maxX = w - 1;
      if (minX > maxX) continue;

      // 3) Evaluate unified 2D organic dirt SDF + wagon ruts + packed firepit soil + 360-deg pixel-art overhangs.
      for (let x = minX; x <= maxX; x++) {
        const d = evalPixelSdf(x, worldRow, laneCount, maskCount, true);
        if (d > 5.8) continue;
        const pk = pickPackAt(x);

        if (d < -3.6) {
          let px = pk.road64[dirtRowOff + (x & 63)];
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
          buf32[outRowOff + x] = px;
          continue;
        }

        const dj = d + grassTuftJitter(x, worldRow);
        if (dj <= -1.35) {
          buf32[outRowOff + x] = pk.road64[dirtRowOff + (x & 63)];
        } else {
          const dSE = evalPixelSdf(x + 2, worldRow + 2, laneCount, maskCount, false);
          const northWestOverhang = dSE < d - 0.35;
          if (dj <= 0.0) {
            buf32[outRowOff + x] =
              northWestOverhang || ((x ^ worldRow) & 1) === 0
                ? pk.darkEarth32
                : pk.road64[dirtRowOff + (x & 63)];
          } else if (dj <= 1.35) {
            buf32[outRowOff + x] = pk.turfShadow32;
          } else if (dj <= (northWestOverhang ? 3.5 : 2.35)) {
            buf32[outRowOff + x] = northWestOverhang
              ? dj > 2.4
                ? pk.turfBright32
                : pk.turfWarm32
              : pk.turfMid32;
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, subY0, 0, 0, w, subH);
  }

  // 4) Per-slice biome glaze & smooth south->north canopy shade gradient inside `[y0, y1)`.
  const glazeForFamily = (fam: GroundBiomeFamily): string =>
    fam === "desert"
      ? "rgba(255,196,112,.11)"
      : fam === "snow"
        ? "rgba(205,232,255,.10)"
        : fam === "undead"
          ? "rgba(28,38,44,.16)"
          : "rgba(255,221,149,.09)";
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0, w, y1 - y0);
  ctx.clip();
  if (hasBiomeCrossfade) {
    const gGrad = ctx.createLinearGradient(0, Math.max(0, h - CROSSFADE_ROWS), 0, h);
    gGrad.addColorStop(0, glazeForFamily(curFamily));
    gGrad.addColorStop(1, glazeForFamily(prevFamily));
    ctx.fillStyle = gGrad;
  } else {
    ctx.fillStyle = glazeForFamily(curFamily);
  }
  ctx.fillRect(0, y0, w, y1 - y0);
  if ((northShade > 0.001 || southShade > 0.001) && (curFamily === "temperate" || prevFamily === "temperate")) {
    const nAlpha = curFamily === "temperate" ? northShade * 0.16 : 0;
    const sAlpha = prevFamily === "temperate" ? southShade * 0.16 : 0;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgba(18,36,14,${nAlpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(18,36,14,${sAlpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, w, y1 - y0);
  }
  ctx.restore();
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
