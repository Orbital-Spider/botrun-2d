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

export interface GroundChunkPaintSpec {
  readonly width?: number;
  readonly northRow: number;
  readonly height: number;
  readonly forestShade: number;
  readonly prevForestShade?: number;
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

let cachedTileset: TilesetPixels | null = null;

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

/** World-locked 2px clump + 1px grass-blade tip contour offset (`[-1.75..+2.05]` px, seamless across chunks). */
function grassTuftJitter(x: number, worldRow: number): number {
  const cx = x >> 1;
  const cy = worldRow >> 1;
  let h = Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const clump = ((h >>> 24) & 255) / 255; // 0..1

  let b = Math.imul(x, 2246822519) ^ Math.imul(worldRow >> 1, 3266489917);
  b = Math.imul(b ^ (b >>> 15), 668265263);
  const blade = ((b >>> 24) & 255) / 255; // 0..1

  return (clump - 0.46) * 2.4 + (blade - 0.5) * 1.35;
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
  turnoutX0: number;
  turnoutX1: number;
  turnoutRad: number;
}

// Zero-GC per-row road lane buffers & active camp mask scratch list.
const MAX_ROW_LANES = 8;
const rowLaneX = new Float64Array(MAX_ROW_LANES);
const rowLaneRad = new Float64Array(MAX_ROW_LANES);
const rowLaneInvHypot = new Float64Array(MAX_ROW_LANES);
const activeMasks: ActiveCampMask[] = [];

function evalPixelSdf(x: number, worldRow: number, laneCount: number, maskCount: number): number {
  let d = 1e6;
  for (let i = 0; i < laneCount; i++) {
    const dl = Math.abs(x - rowLaneX[i]) * rowLaneInvHypot[i] - rowLaneRad[i];
    d = i === 0 ? dl : sminPoly(d, dl, 10);
  }
  for (let m = 0; m < maskCount; m++) {
    const mk = activeMasks[m];
    const dy = worldRow - mk.row;
    if (Math.abs(dy) > mk.ry + 28) continue;
    let dm = ellipseSdf(x - mk.x, dy, mk.rx, mk.ry);
    if (mk.hasTurnout && Math.abs(dy) <= mk.turnoutRad + 22) {
      const clampedX = x < mk.turnoutX0 ? mk.turnoutX0 : x > mk.turnoutX1 ? mk.turnoutX1 : x;
      const dt = Math.hypot(x - clampedX, dy) - mk.turnoutRad;
      dm = sminPoly(dm, dt, 14);
    }
    d = sminPoly(d, dm, 16);
  }
  return d;
}

function populateRowLanes(spec: GroundChunkPaintSpec, worldRow: number): number {
  const baseRad = spec.evalPathRadius(worldRow);
  const lanes = spec.evalForkXs ? spec.evalForkXs(worldRow) : null;
  let count = 0;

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
 * Renders a unified 2D world-UV grass/dirt field with smooth camp-to-road turnouts and authentic
 * 360-degree pixel-art grass-blade edges from `21940b27` (zero opaque-grass overwrites or seams).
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

  const ts = getTilesetPixels(sheet);
  const { grass64, dirt64, darkEarth32, grassShadow32, grassMid32, grassWarm32, grassBright32 } = ts;
  const { imgData, buf32 } = ensureSliceBuffer(ctx, w);

  // Prefilter dirt masks overlapping `[y0, y1)` and compute smooth roadside turnout bridges.
  const minWorldRow = spec.northRow + y0 - 32;
  const maxWorldRow = spec.northRow + y1 + 32;
  let maskCount = 0;
  const masks = spec.dirtMasks;
  if (masks && masks.length > 0) {
    for (let m = 0; m < masks.length; m++) {
      const mk = masks[m];
      const rx = Math.max(10, mk.rx);
      const ry = Math.max(10, mk.ry);
      if (mk.row + ry < minWorldRow || mk.row - ry > maxWorldRow) continue;

      // Connect nearby roadside camp clearings smoothly into the nearest road/fork lane.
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
      const hasTurnout = !mk.noTurnout && gap <= 104;
      const turnoutRad = Math.max(20, Math.min(32, Math.round(ry * 0.44)));

      let slot = activeMasks[maskCount];
      if (!slot) {
        slot = {
          x: 0,
          row: 0,
          rx: 0,
          ry: 0,
          hasTurnout: false,
          turnoutX0: 0,
          turnoutX1: 0,
          turnoutRad: 0,
        };
        activeMasks[maskCount] = slot;
      }
      slot.x = mk.x;
      slot.row = mk.row;
      slot.rx = rx;
      slot.ry = ry;
      slot.hasTurnout = hasTurnout;
      slot.turnoutX0 = Math.min(mk.x, nearRoadX);
      slot.turnoutX1 = Math.max(mk.x, nearRoadX);
      slot.turnoutRad = turnoutRad;
      maskCount++;
    }
  }

  for (let subY0 = y0; subY0 < y1; subY0 += SLICE_BUF_MAX_ROWS) {
    const subH = Math.min(SLICE_BUF_MAX_ROWS, y1 - subY0);
    for (let localY = 0; localY < subH; localY++) {
      const y = subY0 + localY;
      const worldRow = spec.northRow + y;
      const tileRow = ((worldRow % 64) + 64) & 63;
      const grassRowOff = tileRow * 64;
      const dirtRowOff = tileRow * 64;
      const outRowOff = localY * w;

      // 1) World-aligned 64px pure grass baseline row.
      for (let gx = 0; gx < w; gx += 64) {
        const copyLen = Math.min(64, w - gx);
        for (let k = 0; k < copyLen; k++) {
          buf32[outRowOff + gx + k] = grass64[grassRowOff + k];
        }
      }

      // 2) Populate active road/fork/stub lanes and tight horizontal dirty span `[minX..maxX]`.
      const laneCount = populateRowLanes(spec, worldRow);
      let minX = w;
      let maxX = -1;
      for (let i = 0; i < laneCount; i++) {
        const span = rowLaneRad[i] / Math.max(0.45, rowLaneInvHypot[i]) + 22;
        const lx = Math.floor(rowLaneX[i] - span);
        const rx = Math.ceil(rowLaneX[i] + span);
        if (lx < minX) minX = lx;
        if (rx > maxX) maxX = rx;
      }
      for (let m = 0; m < maskCount; m++) {
        const mk = activeMasks[m];
        if (Math.abs(worldRow - mk.row) <= mk.ry + 26) {
          const lx = Math.floor((mk.hasTurnout ? mk.turnoutX0 : mk.x) - mk.rx - 24);
          const rx = Math.ceil((mk.hasTurnout ? mk.turnoutX1 : mk.x) + mk.rx + 24);
          if (lx < minX) minX = lx;
          if (rx > maxX) maxX = rx;
        }
      }

      if (minX < 0) minX = 0;
      if (maxX >= w) maxX = w - 1;
      if (minX > maxX) continue;

      // 3) Evaluate unified 2D dirt SDF + world-UV pebbles + 360-deg pixel-art grass-tuft overhang.
      for (let x = minX; x <= maxX; x++) {
        const d = evalPixelSdf(x, worldRow, laneCount, maskCount);
        if (d > 5.8) continue;

        if (d < -3.6) {
          buf32[outRowOff + x] = dirt64[dirtRowOff + (x & 63)];
          continue;
        }

        const dj = d + grassTuftJitter(x, worldRow);
        if (dj <= -1.35) {
          buf32[outRowOff + x] = dirt64[dirtRowOff + (x & 63)];
        } else {
          // 3/4 top-down sunlight: grass on the North/West lip casts dark earth shadow & bright tuft rim.
          const dSE = evalPixelSdf(x + 2, worldRow + 2, laneCount, maskCount);
          const northWestOverhang = dSE < d - 0.35;
          if (dj <= 0.0) {
            buf32[outRowOff + x] =
              northWestOverhang || ((x ^ worldRow) & 1) === 0
                ? darkEarth32
                : dirt64[dirtRowOff + (x & 63)];
          } else if (dj <= 1.35) {
            buf32[outRowOff + x] = grassShadow32;
          } else if (dj <= (northWestOverhang ? 3.35 : 2.3)) {
            buf32[outRowOff + x] = northWestOverhang
              ? dj > 2.35
                ? grassBright32
                : grassWarm32
              : grassMid32;
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, subY0, 0, 0, w, subH);
  }

  // 4) Per-slice warm sunlight glaze & smooth south->north forest canopy shade gradient inside `[y0, y1)`.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0, w, y1 - y0);
  ctx.clip();
  ctx.fillStyle = "rgba(255,221,149,.09)";
  ctx.fillRect(0, y0, w, y1 - y0);
  const northShade = Math.max(0, spec.forestShade);
  const southShade = Math.max(0, spec.prevForestShade ?? Math.max(0, northShade - 0.35));
  if (northShade > 0.001 || southShade > 0.001) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgba(18,36,14,${(northShade * 0.16).toFixed(3)})`);
    grad.addColorStop(1, `rgba(18,36,14,${(southShade * 0.16).toFixed(3)})`);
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
