import woodland from "../../woodland.json";
import { PLAY_CHUNK_WIDTH, PLAY_ROAD_CENTER_X } from "../ground";
import additions from "../library.json";
import type { SeededRng } from "../rng";
import type { MobKind } from "./creatures";

export type BiomeId = "grasslands" | "meadow" | "woodland" | "forest";

export const BIOME_LABELS: Record<BiomeId, string> = {
  grasslands: "Grasslands",
  meadow: "Meadow",
  woodland: "Woodland",
  forest: "Deep Forest",
};

export type WeirdEventId =
  | "bandit_vs_bear"
  | "abandoned_warm_camp"
  | "coin_trail_ambush"
  | "sieged_trader"
  | "eccentric_duelist";

export const ALL_WEIRD_EVENTS: readonly WeirdEventId[] = [
  "bandit_vs_bear",
  "abandoned_warm_camp",
  "coin_trail_ambush",
  "sieged_trader",
  "eccentric_duelist",
] as const;

export const WEIRD_EVENT_TITLES: Record<WeirdEventId, string> = {
  bandit_vs_bear: "Bandit vs. Bear Brawl",
  abandoned_warm_camp: "Abandoned Warm Camp",
  coin_trail_ambush: "Glittering Coin Trail",
  sieged_trader: "Besieged Caravan",
  eccentric_duelist: "Roadside Duel Ring",
};

export type BranchKind = "main" | "safe" | "elite" | "mystery";
export type CrossroadLane = "left" | "main" | "right";
export type CrossroadTopology = "three_way" | "two_way_split" | "side_right" | "side_left";

export interface DirtPatchMask {
  x: number;
  row: number;
  rx: number;
  ry: number;
  /** Omit smooth dirt turnout bridge to the main road (used by hidden off-road camps). */
  noTurnout?: boolean;
}

export type PlacementTuple =
  | [string, number, number]
  | [string, number, number, number, number];

/** Elliptical exclusion zone preventing random biome tree/bush scatter from intruding on set-pieces. */
export interface ClearingZone {
  x: number;
  row: number;
  rx: number;
  ry: number;
}

export interface PrefabCampSpec {
  x: number;
  row: number;
  startLit: boolean;
  burnSec: number;
  rx?: number;
  ry?: number;
  isOverrun?: boolean;
  isWarmAbandoned?: boolean;
  isHidden?: boolean;
}

export interface PrefabEncounterSpec {
  id: string;
  kind: MobKind;
  x: number;
  row: number;
  epbMult?: number;
  forceSingle?: boolean;
  forceShortSparse?: boolean;
  isOverrunGarrison?: boolean;
  brawlFaction?: "bandit" | "wildlife";
  isAmbushHidden?: boolean;
  ambushTriggerX?: number;
  ambushTriggerRow?: number;
  isSiegeRaider?: boolean;
  customTitle?: string;
  forceTreasure?: boolean;
  forceLeader?: boolean;
}

export interface PrefabGroundDropSpec {
  kind: "gold" | "item" | "chest";
  x: number;
  row: number;
  goldValue?: number;
  itemId?: string;
  chestId?: string;
}

export interface PrefabWeirdMeta {
  id: WeirdEventId;
  title: string;
  centerRow: number;
  centerX: number;
  ambushChestRow?: number;
  ambushChestX?: number;
  siegedTraderRow?: number;
  siegedTraderX?: number;
}

interface PlacedFootprint {
  readonly x: number;
  readonly row: number;
  readonly rx: number;
  readonly ry: number;
  readonly solid: boolean;
}

const FOOTPRINT_CELL = 96;

export interface StampAccumulator {
  placements: PlacementTuple[];
  dirtMasks: DirtPatchMask[];
  clearings: ClearingZone[];
  camps: PrefabCampSpec[];
  encounters: PrefabEncounterSpec[];
  groundDrops: PrefabGroundDropSpec[];
  footprintGrid?: Map<number, PlacedFootprint[]>;
}

interface RawCatalogProp {
  id: string;
  kind: string;
  family: string;
  size: number;
  abandoned?: boolean;
}

const ALL_CATALOG_PROPS: readonly RawCatalogProp[] = [
  ...(woodland.scenery as RawCatalogProp[]),
  ...(additions as RawCatalogProp[]),
];

const PROP_BY_ID = new Map<string, RawCatalogProp>(ALL_CATALOG_PROPS.map(p => [p.id, p]));
const VALID_PROP_IDS = new Set<string>(ALL_CATALOG_PROPS.map(p => p.id));

/** Campfire UUIDs matching `world.ts` (`FIRE_ROARING_KEY` / `FIRE_EMBERS_KEY` / `FIRE_COLD_KEY`). */
export const PREFAB_FIRE_ROARING_KEY = "cf68a6a9-b59d-4559-a5da-219afad286e7";
export const PREFAB_FIRE_EMBERS_KEY = "93630188-d917-47ba-8e0a-1092b6c8bbe2";
export const PREFAB_FIRE_COLD_KEY = "9286cb08-a7de-4d9e-bdc2-9af17c250a5d";

/** Hand-gatherable 32×32 loose stone clusters (`world.ts` `SMALL_STONE_PROP_IDS`, keep scale <= 1.2). */
export const SMALL_STONE_PROP_LIST: readonly string[] = [
  "6e222877-ff45-4a57-8efc-c8a750eeca86",
  "5876b3ab-4975-4533-b43a-cf86a35a9221",
  "5a991ac6-0126-4756-9d51-8762d39047f1",
  "a085f7cd-fdc6-434b-8db8-b7992c9b5ec1",
  "7dfc0ae7-b5c2-4084-9948-8d33c4e2e833",
  "1a8db47f-9b25-4592-849c-3492110d028e",
  "85be2807-22ba-40fd-a90e-bb63859b1310",
].filter(id => VALID_PROP_IDS.has(id));

/** Hand-gatherable warm yellow / dry grass tufts (`world.ts` `YELLOW_DRY_GRASS_PROP_IDS`). */
export const YELLOW_DRY_GRASS_PROP_LIST: readonly string[] = [
  "9a94b0c9-c0f1-491c-b75a-c259647c8a88",
  "e62d62dc-a213-4da9-bfdd-c5c031fa3685",
  "45f630e0-e65b-42eb-9889-0f233e0af622",
  "1344d0a6-3a8b-451e-81ed-0d195e76202d",
  "b818cb85-b21e-433f-acb1-5554de90b804",
  "528cb880-9f4c-4d1a-8286-e9d789337379",
  "ccb31212-e0e1-4d38-9c7c-a4799343c2d9",
  "e012ebdf-e740-46af-b51a-def2a2382515",
  "574bc8fc-660d-47af-909d-1cc2856d3ffe",
  "df7aacb3-0456-4585-a797-e844c65cedb7",
  "59f5ba99-5e88-4889-94b3-4b7a9409c946",
  "b0a91628-f19a-40cc-8160-0ca206c98d68",
  "6283e1f8-fc64-4778-8418-ca9ecca1643a",
  "c64f1b17-25c3-4465-87e9-917ec84f0688",
].filter(id => VALID_PROP_IDS.has(id));

const SMALL_STONE_SET = new Set<string>(SMALL_STONE_PROP_LIST);
const YELLOW_GRASS_SET = new Set<string>(YELLOW_DRY_GRASS_PROP_LIST);

const BROAD_TREES = ALL_CATALOG_PROPS.filter(
  p => p.kind === "tree" && !/pine|birch/i.test(p.family)
).map(p => p.id);
const BIRCH_TREES = ALL_CATALOG_PROPS.filter(
  p => p.kind === "tree" && /birch/i.test(p.family)
).map(p => p.id);
const PINE_TREES = ALL_CATALOG_PROPS.filter(
  p => p.kind === "tree" && /pine/i.test(p.family)
).map(p => p.id);
const ALL_TREES = ALL_CATALOG_PROPS.filter(p => p.kind === "tree").map(p => p.id);

const BUSH_IDS = ALL_CATALOG_PROPS.filter(p => /bush|sap/i.test(p.family)).map(p => p.id);
const GREEN_GRASS_IDS = ALL_CATALOG_PROPS.filter(
  p => p.kind === "grass" && !YELLOW_GRASS_SET.has(p.id)
).map(p => p.id);
const FLOWER_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "flowers").map(p => p.id);
const BOULDER_IDS = ALL_CATALOG_PROPS.filter(
  p => (p.kind === "rock" || /boulder/i.test(p.family)) && !SMALL_STONE_SET.has(p.id)
).map(p => p.id);
const LOG_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "log").map(p => p.id);
const TWIG_AND_BRANCH_IDS = ALL_CATALOG_PROPS.filter(p => /twig|branch/i.test(p.family)).map(
  p => p.id
);
const FIREWOOD_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "firewood").map(p => p.id);
const TENT_IDS = ALL_CATALOG_PROPS.filter(p => /tent/i.test(p.family)).map(p => p.id);

const MULTI_DIR_PROP_IDS = new Set<string>([
  "5f3c4bbf-8e2b-44a6-89d2-7ec0e910085b",
  "9b2cfb96-491b-4a62-aa10-2690467f972e",
  "88b29bc5-a757-4322-9238-4b611a1d9f39",
  "f09f4fa1-bd8e-4fcc-98ee-63c413017fca",
]);

function expandPropVariants(id: string): string[] {
  if (!MULTI_DIR_PROP_IDS.has(id)) return [id];
  return [`${id}-south`, `${id}-south-east`, `${id}-south-west`, `${id}-north-east`, `${id}-north-west`];
}

const SMALL_FENCE_IDS = ALL_CATALOG_PROPS.filter(
  p => p.kind === "fence" && p.size <= 72
).flatMap(p => expandPropVariants(p.id));
const WIDE_FENCE_IDS = ALL_CATALOG_PROPS.filter(
  p => p.kind === "fence" && p.size > 72
).flatMap(p => expandPropVariants(p.id));
const BARRICADE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "barricade").flatMap(p =>
  expandPropVariants(p.id)
);

function clampX(x: number, margin = 32): number {
  return Math.max(margin, Math.min(PLAY_CHUNK_WIDTH - margin, Math.round(x)));
}

function resolveBaseProp(key: string): RawCatalogProp | undefined {
  const direct = PROP_BY_ID.get(key);
  if (direct) return direct;
  if (key.length > 37 && key[36] === "-") {
    return PROP_BY_ID.get(key.slice(0, 36));
  }
  return undefined;
}

/** Physical ground footprint `(rx, ry, solid)` preventing object overlap in camps, forks, and groves. */
function getPropFootprintSpec(
  prop: RawCatalogProp,
  sx = 1,
  sy = 1
): { rx: number; ry: number; solid: boolean } {
  const fam = prop.family;
  const kind = prop.kind;
  if (fam.includes("campfire") || prop.id === PREFAB_FIRE_COLD_KEY) {
    return { rx: 38 * sx, ry: 32 * sy, solid: true };
  }
  if (fam.includes("tent")) {
    return { rx: 64 * sx, ry: 48 * sy, solid: true };
  }
  if (kind === "firewood") {
    return { rx: 30 * sx, ry: 24 * sy, solid: true };
  }
  if (kind === "fence") {
    const isWide = prop.size > 72;
    return { rx: (isWide ? 58 : 32) * sx, ry: (isWide ? 28 : 22) * sy, solid: true };
  }
  if (kind === "barricade") {
    return { rx: 40 * sx, ry: 28 * sy, solid: true };
  }
  if (kind === "tree") {
    const baseR = prop.size >= 220 ? 44 : 34;
    return { rx: baseR * sx, ry: baseR * 0.8 * sy, solid: true };
  }
  if (SMALL_STONE_SET.has(prop.id)) {
    return { rx: 18 * sx, ry: 15 * sy, solid: true };
  }
  if (kind === "rock" || /boulder/i.test(fam)) {
    const r = Math.max(22, prop.size * 0.44);
    return { rx: r * sx, ry: r * 0.78 * sy, solid: true };
  }
  if (kind === "log") {
    return { rx: 30 * sx, ry: 21 * sy, solid: true };
  }
  if (/bush|sap/i.test(fam)) {
    return { rx: 21 * sx, ry: 17 * sy, solid: true };
  }
  // Grass, wildflowers, small twigs: soft turf (never overlaps solid objects; keeps natural tuft spacing).
  return { rx: 12 * sx, ry: 10 * sy, solid: false };
}

function cellKey(cx: number, cy: number): number {
  return ((cx + 4096) << 16) ^ ((cy + 32768) & 0xffff);
}

function ensureFootprintGrid(acc: StampAccumulator): Map<number, PlacedFootprint[]> {
  if (!acc.footprintGrid) acc.footprintGrid = new Map();
  return acc.footprintGrid;
}

function hasFootprintCollision(
  grid: Map<number, PlacedFootprint[]>,
  x: number,
  row: number,
  rx: number,
  ry: number,
  solid: boolean
): boolean {
  const c0x = Math.floor((x - rx - 72) / FOOTPRINT_CELL);
  const c1x = Math.floor((x + rx + 72) / FOOTPRINT_CELL);
  const c0y = Math.floor((row - ry - 58) / FOOTPRINT_CELL);
  const c1y = Math.floor((row + ry + 58) / FOOTPRINT_CELL);

  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++) {
      const bucket = grid.get(cellKey(cx, cy));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const o = bucket[i];
        if (!solid && !o.solid) {
          // Soft grass/flower tufts can nestle organically in clusters as long as centers aren't stacked (< ~13px).
          const dx = (x - o.x) / 13;
          const dy = (row - o.row) / 11;
          if (dx * dx + dy * dy < 1) return true;
          continue;
        }
        // Solid-vs-solid or turf-vs-solid: enforce clean physical separation!
        const sumRx = solid && o.solid ? rx + o.rx : (solid ? rx : 10) + (o.solid ? o.rx : 10);
        const sumRy = solid && o.solid ? ry + o.ry : (solid ? ry : 8) + (o.solid ? o.ry : 8);
        const dx = (x - o.x) / sumRx;
        const dy = (row - o.row) / sumRy;
        if (dx * dx + dy * dy < 1) return true;
      }
    }
  }
  return false;
}

function registerFootprint(
  grid: Map<number, PlacedFootprint[]>,
  fp: PlacedFootprint
): void {
  const k = cellKey(Math.floor(fp.x / FOOTPRINT_CELL), Math.floor(fp.row / FOOTPRINT_CELL));
  let bucket = grid.get(k);
  if (!bucket) {
    bucket = [];
    grid.set(k, bucket);
  }
  bucket.push(fp);
}

/**
 * Place a prop with spatial collision protection:
 * - `allowNudge = true` (used by camp/set-piece landmarks): tries exact `(x, row)` first, then spirals
 *   outward slightly so camp structures never overlap each other even near road bends.
 * - `allowNudge = false` (used by biome scatter): skips placement cleanly if `(x, row)` is occupied.
 */
function pushProp(
  acc: StampAccumulator,
  id: string | undefined,
  x: number,
  row: number,
  sx?: number,
  sy?: number,
  allowNudge = false
): boolean {
  if (!id) return false;
  const prop = resolveBaseProp(id);
  if (!prop) return false;

  const effSx = sx ?? 1;
  const effSy = sy ?? 1;
  const spec = getPropFootprintSpec(prop, effSx, effSy);
  const grid = ensureFootprintGrid(acc);
  const margin = Math.max(24, Math.ceil(spec.rx + 8));

  const tryAt = (tx: number, tr: number): boolean => {
    const cx = clampX(tx, margin);
    const cr = Math.round(tr);
    if (hasFootprintCollision(grid, cx, cr, spec.rx, spec.ry, spec.solid)) return false;
    registerFootprint(grid, { x: cx, row: cr, rx: spec.rx, ry: spec.ry, solid: spec.solid });
    if (sx !== undefined && sy !== undefined) {
      acc.placements.push([id, cx, cr, +sx.toFixed(2), +sy.toFixed(2)]);
    } else {
      acc.placements.push([id, cx, cr]);
    }
    return true;
  };

  if (tryAt(x, row)) return true;
  if (!allowNudge) return false;

  for (let ring = 1; ring <= 3; ring++) {
    const rad = ring * 18;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2 + ring * 0.39;
      if (tryAt(x + Math.cos(ang) * rad, row + Math.sin(ang) * rad * 0.85)) {
        return true;
      }
    }
  }
  return false;
}

export function isInsideClearing(
  clearings: readonly ClearingZone[],
  x: number,
  row: number,
  pad = 0
): boolean {
  for (let i = 0; i < clearings.length; i++) {
    const c = clearings[i];
    const rx = Math.max(8, c.rx + pad);
    const ry = Math.max(8, c.ry + pad);
    const dx = (x - c.x) / rx;
    const dy = (row - c.row) / ry;
    if (dx * dx + dy * dy <= 1) return true;
  }
  return false;
}

function pickBiomeTree(rng: SeededRng, biome: BiomeId): string {
  if (biome === "grasslands" || biome === "meadow") {
    if (BIRCH_TREES.length > 0 && rng.chance(0.42)) return rng.pick(BIRCH_TREES);
    if (BROAD_TREES.length > 0) return rng.pick(BROAD_TREES);
  } else if (biome === "woodland") {
    const r = rng.next();
    if (r < 0.34 && PINE_TREES.length > 0) return rng.pick(PINE_TREES);
    if (r < 0.64 && BIRCH_TREES.length > 0) return rng.pick(BIRCH_TREES);
    if (BROAD_TREES.length > 0) return rng.pick(BROAD_TREES);
  } else {
    if (PINE_TREES.length > 0 && rng.chance(0.68)) return rng.pick(PINE_TREES);
    if (BROAD_TREES.length > 0 && rng.chance(0.65)) return rng.pick(BROAD_TREES);
    if (BIRCH_TREES.length > 0) return rng.pick(BIRCH_TREES);
  }
  return rng.pick(ALL_TREES);
}

/** Scatter non-overlapping gatherable dry grass tufts & 32×32 loose stones on the outer camp perimeter. */
function scatterCampGatherables(
  acc: StampAccumulator,
  rng: SeededRng,
  campX: number,
  campRow: number,
  side: -1 | 1,
  extraRich = false
): void {
  const dryCount = extraRich ? 4 : 2;
  for (let i = 0; i < dryCount; i++) {
    const ang = -0.85 + (i / Math.max(1, dryCount - 1)) * 1.7 + rng.range(-0.14, 0.14);
    const rad = rng.range(96, 128);
    pushProp(
      acc,
      rng.pick(YELLOW_DRY_GRASS_PROP_LIST),
      campX + Math.cos(ang) * rad * side,
      campRow + Math.sin(ang) * rad * 0.84,
      undefined,
      undefined,
      true
    );
  }
  const stoneCount = extraRich ? 3 : 2;
  for (let i = 0; i < stoneCount; i++) {
    const ox = (i % 2 === 0 ? -side : side) * rng.range(82, 118);
    const oy = (i - 0.8) * 58 + rng.range(-10, 10);
    pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), campX + ox, campRow + oy, undefined, undefined, true);
  }
}

/**
 * 1) `starter_haven`: Spacious, non-overlapping lit starter camp off the Grasslands road
 * with tent, 2 firewood stacks, perimeter fence, dry grass, and small stones.
 */
export function stampStarterHaven(
  acc: StampAccumulator,
  rng: SeededRng,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1
): PrefabCampSpec {
  const campX = clampX(roadXAtCenter + side * 168, 155);
  const rx = 88;
  const ry = 70;
  acc.dirtMasks.push({ x: campX, row: centerRow, rx, ry });
  acc.clearings.push({ x: campX, row: centerRow, rx: 168, ry: 142 });

  const camp: PrefabCampSpec = {
    x: campX,
    row: centerRow,
    startLit: true,
    burnSec: 220,
    rx,
    ry,
  };
  acc.camps.push(camp);
  pushProp(acc, PREFAB_FIRE_ROARING_KEY, campX, centerRow, undefined, undefined, true);

  if (TENT_IDS.length > 0) {
    pushProp(acc, rng.pick(TENT_IDS), campX + side * 82, centerRow - 54, undefined, undefined, true);
  }
  if (FIREWOOD_IDS.length > 0) {
    pushProp(acc, rng.pick(FIREWOOD_IDS), campX - side * 50, centerRow + 44, undefined, undefined, true);
    pushProp(acc, rng.pick(FIREWOOD_IDS), campX + side * 46, centerRow + 56, undefined, undefined, true);
  }
  if (SMALL_FENCE_IDS.length > 0) {
    pushProp(acc, rng.pick(SMALL_FENCE_IDS), campX - side * 18, centerRow - 88, undefined, undefined, true);
  }
  scatterCampGatherables(acc, rng, campX, centerRow, side, true);
  return camp;
}

/**
 * 2) `roadside_camp`: Spacious traveller camp clearing with guaranteed zero object overlap.
 */
export function stampRoadsideCamp(
  acc: StampAccumulator,
  rng: SeededRng,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1,
  startLit: boolean,
  extraSupplies = false
): PrefabCampSpec {
  const campX = clampX(roadXAtCenter + side * 172, 155);
  const rx = 86;
  const ry = 68;
  acc.dirtMasks.push({ x: campX, row: centerRow, rx, ry });
  acc.clearings.push({ x: campX, row: centerRow, rx: 164, ry: 138 });

  const burnSec = startLit ? rng.int(95, 225) : 0;
  const camp: PrefabCampSpec = {
    x: campX,
    row: centerRow,
    startLit,
    burnSec,
    rx,
    ry,
  };
  acc.camps.push(camp);
  pushProp(
    acc,
    startLit ? PREFAB_FIRE_ROARING_KEY : PREFAB_FIRE_COLD_KEY,
    campX,
    centerRow,
    undefined,
    undefined,
    true
  );

  if (TENT_IDS.length > 0) {
    pushProp(acc, rng.pick(TENT_IDS), campX + side * 82, centerRow - 52, undefined, undefined, true);
  }
  if (FIREWOOD_IDS.length > 0) {
    pushProp(acc, rng.pick(FIREWOOD_IDS), campX - side * 48, centerRow + 44, undefined, undefined, true);
    if (extraSupplies || rng.chance(0.45)) {
      pushProp(acc, rng.pick(FIREWOOD_IDS), campX + side * 46, centerRow + 56, undefined, undefined, true);
    }
  }
  if (SMALL_FENCE_IDS.length > 0 && rng.chance(0.65)) {
    pushProp(acc, rng.pick(SMALL_FENCE_IDS), campX - side * 22, centerRow - 86, undefined, undefined, true);
  } else if (WIDE_FENCE_IDS.length > 0 && rng.chance(0.35)) {
    pushProp(acc, rng.pick(WIDE_FENCE_IDS), campX + side * 14, centerRow - 98, undefined, undefined, true);
  }
  scatterCampGatherables(acc, rng, campX, centerRow, side, extraSupplies);
  return camp;
}

/**
 * 2b) `hidden_offroad_camp`: Secret off-road wilderness camp tucked far from the trail (no road turnout)
 * with warm firelight/smoke and a discovery stash to reward off-road exploring.
 */
export function stampHiddenOffroadCamp(
  acc: StampAccumulator,
  rng: SeededRng,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1
): PrefabCampSpec | null {
  const rawX = roadXAtCenter + side * rng.int(315, 435);
  const campX = clampX(rawX, 138);
  if (Math.abs(campX - roadXAtCenter) < 250) return null;
  if (isInsideClearing(acc.clearings, campX, centerRow, 150)) return null;

  const rx = 84;
  const ry = 68;
  acc.dirtMasks.push({ x: campX, row: centerRow, rx, ry, noTurnout: true });
  acc.clearings.push({ x: campX, row: centerRow, rx: 154, ry: 130 });

  const startLit = rng.chance(0.76);
  const burnSec = startLit ? rng.int(140, 235) : 0;
  const camp: PrefabCampSpec = {
    x: campX,
    row: centerRow,
    startLit,
    burnSec,
    rx,
    ry,
    isHidden: true,
  };
  acc.camps.push(camp);
  pushProp(
    acc,
    startLit ? PREFAB_FIRE_ROARING_KEY : PREFAB_FIRE_COLD_KEY,
    campX,
    centerRow,
    undefined,
    undefined,
    true
  );

  if (TENT_IDS.length > 0) {
    pushProp(acc, rng.pick(TENT_IDS), campX + side * 74, centerRow - 48, undefined, undefined, true);
  }
  if (FIREWOOD_IDS.length > 0) {
    pushProp(acc, rng.pick(FIREWOOD_IDS), campX - side * 48, centerRow + 42, undefined, undefined, true);
    pushProp(acc, rng.pick(FIREWOOD_IDS), campX + side * 44, centerRow + 52, undefined, undefined, true);
  }
  if (LOG_IDS.length > 0) {
    pushProp(acc, rng.pick(LOG_IDS), campX - side * 66, centerRow - 16, undefined, undefined, true);
  }
  scatterCampGatherables(acc, rng, campX, centerRow, side, true);

  // Off-road discovery stash: chest + warm camp supply (lard or cooked meal).
  acc.groundDrops.push({
    kind: "chest",
    x: campX - side * 34,
    row: centerRow - 20,
    chestId: rng.chance(0.32) ? "chest-red" : "chest-iron",
  });
  acc.groundDrops.push({
    kind: "item",
    x: campX + side * 26,
    row: centerRow + 26,
    itemId: rng.chance(0.45) ? "loot-lard" : "loot-wolf-cooked-2",
  });
  return camp;
}

/**
 * 3) `bandit_overrun_camp`: Spacious barricaded cold-campfire clearing with Bandit Chieftain Boss + 3 Raiders.
 */
export function stampBanditOverrunCamp(
  acc: StampAccumulator,
  rng: SeededRng,
  chunkIndex: number,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1,
  epbMult = 1
): PrefabCampSpec {
  const campX = clampX(roadXAtCenter + side * 178, 170);
  const rx = 96;
  const ry = 76;
  acc.dirtMasks.push({ x: campX, row: centerRow, rx, ry });
  acc.clearings.push({ x: campX, row: centerRow, rx: 178, ry: 150 });

  const camp: PrefabCampSpec = {
    x: campX,
    row: centerRow,
    startLit: false,
    burnSec: 0,
    rx,
    ry,
    isOverrun: true,
  };
  acc.camps.push(camp);
  pushProp(acc, PREFAB_FIRE_COLD_KEY, campX, centerRow, undefined, undefined, true);

  if (TENT_IDS.length > 0) {
    pushProp(acc, rng.pick(TENT_IDS), campX + side * 88, centerRow - 56, undefined, undefined, true);
    if (rng.chance(0.55)) {
      pushProp(acc, rng.pick(TENT_IDS), campX + side * 82, centerRow + 68, undefined, undefined, true);
    }
  }
  if (BARRICADE_IDS.length > 0) {
    pushProp(acc, rng.pick(BARRICADE_IDS), campX - side * 64, centerRow - 68, undefined, undefined, true);
    pushProp(acc, rng.pick(BARRICADE_IDS), campX - side * 60, centerRow + 72, undefined, undefined, true);
  }
  if (FIREWOOD_IDS.length > 0) {
    pushProp(acc, rng.pick(FIREWOOD_IDS), campX + side * 16, centerRow + 54, undefined, undefined, true);
  }
  if (LOG_IDS.length > 0) {
    pushProp(acc, rng.pick(LOG_IDS), campX - side * 74, centerRow + 8, undefined, undefined, true);
  }
  scatterCampGatherables(acc, rng, campX, centerRow, side, false);

  acc.encounters.push({
    id: `c${chunkIndex}-overrun-garrison`,
    kind: "human",
    x: campX,
    row: centerRow,
    epbMult,
    isOverrunGarrison: true,
  });

  return camp;
}

/**
 * 4) `narrow_ambush_pass`: Boulders/rocks + fallen logs framing the road shoulders without overlapping.
 */
export function stampNarrowAmbushPass(
  acc: StampAccumulator,
  rng: SeededRng,
  evalRoadX: (row: number) => number,
  evalPathRadius: (row: number) => number,
  centerRow: number
): void {
  const halfSpan = 126;
  acc.clearings.push({
    x: evalRoadX(centerRow),
    row: centerRow,
    rx: 154,
    ry: halfSpan + 32,
  });

  for (let dr = -halfSpan; dr <= halfSpan; dr += 42) {
    const r = centerRow + dr;
    const rx = evalRoadX(r);
    const rad = evalPathRadius(r);
    for (const side of [-1, 1] as const) {
      const edgeX = rx + side * (rad + rng.range(30, 52));
      if (BOULDER_IDS.length > 0 && rng.chance(0.74)) {
        pushProp(acc, rng.pick(BOULDER_IDS), edgeX, r + rng.range(-8, 8));
      } else if (LOG_IDS.length > 0) {
        pushProp(acc, rng.pick(LOG_IDS), edgeX + side * 10, r + rng.range(-8, 8));
      }
      if (SMALL_STONE_PROP_LIST.length > 0 && Math.abs(dr) <= 44 && rng.chance(0.45)) {
        pushProp(
          acc,
          rng.pick(SMALL_STONE_PROP_LIST),
          rx + side * (rad + rng.range(64, 86)),
          r + rng.range(14, 24)
        );
      }
    }
  }
}

/**
 * 5) `crossroads_plaza`: Wide-angle 2-way or 3-way crossroads junction on a `1280×2048` chunk
 * framing active lanes cleanly with waymarker islands and wildflowers while keeping every road clear.
 */
export function stampCrossroadsPlaza(
  acc: StampAccumulator,
  rng: SeededRng,
  apexRow: number,
  activeLanes: readonly CrossroadLane[],
  evalRoadX: (row: number) => number,
  evalLaneX: (lane: CrossroadLane, row: number) => number,
  evalPathRadius: (row: number) => number
): void {
  const apexX = evalRoadX(apexRow);
  const splitRow = apexRow + 110;
  const splitX = evalRoadX(splitRow);
  acc.dirtMasks.push({ x: splitX, row: splitRow - 12, rx: evalPathRadius(splitRow) + 14, ry: 74 });
  acc.dirtMasks.push({ x: apexX, row: apexRow, rx: 74, ry: 62 });

  // Protect all active lanes + junction plaza from random tree/boulder scatter.
  for (let r = apexRow + 360; r >= apexRow - 740; r -= 68) {
    const rad = evalPathRadius(r) + 52;
    if (r > splitRow) {
      acc.clearings.push({ x: evalRoadX(r), row: r, rx: rad + 28, ry: 62 });
    } else {
      for (let i = 0; i < activeLanes.length; i++) {
        acc.clearings.push({ x: evalLaneX(activeLanes[i], r), row: r, rx: rad, ry: 62 });
      }
    }
  }

  const isClearOfActiveLanes = (x: number, r: number, minMargin: number): boolean => {
    const rad = evalPathRadius(r) + minMargin;
    if (r > splitRow) return Math.abs(x - evalRoadX(r)) >= rad;
    for (let i = 0; i < activeLanes.length; i++) {
      if (Math.abs(x - evalLaneX(activeLanes[i], r)) < rad) return false;
    }
    return true;
  };

  // Waymarker islands between adjacent diverging lanes once they separate cleanly.
  const dividerRows = [apexRow - 150, apexRow - 310];
  for (let d = 0; d < dividerRows.length; d++) {
    const r = dividerRows[d];
    const xs = activeLanes.map(ln => evalLaneX(ln, r)).sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) {
      const midX = Math.round((xs[i] + xs[i + 1]) * 0.5);
      if (!isClearOfActiveLanes(midX, r, 28)) continue;
      if (d === 0 && SMALL_FENCE_IDS.length > 0) {
        pushProp(acc, rng.pick(SMALL_FENCE_IDS), midX, r, undefined, undefined, true);
        if (FLOWER_IDS.length > 0) {
          pushProp(acc, rng.pick(FLOWER_IDS), midX + 26, r + 20);
        }
      } else if (BOULDER_IDS.length > 0) {
        pushProp(acc, rng.pick(BOULDER_IDS), midX, r, undefined, undefined, true);
      }
    }
  }

  // Approach shoulder markers south of the junction split.
  for (const r of [apexRow + 220, apexRow + 115]) {
    const rx = evalRoadX(r);
    const rad = evalPathRadius(r);
    for (const side of [-1, 1] as const) {
      const ox = rx + side * (rad + 54);
      if (!isClearOfActiveLanes(ox, r, 26)) continue;
      if (SMALL_FENCE_IDS.length > 0 && rng.chance(0.6)) {
        pushProp(acc, rng.pick(SMALL_FENCE_IDS), ox, r);
      } else if (SMALL_STONE_PROP_LIST.length > 0) {
        pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), ox, r);
      }
      if (FLOWER_IDS.length > 0 && rng.chance(0.75)) {
        pushProp(acc, rng.pick(FLOWER_IDS), ox + side * 26, r + 18);
      }
    }
  }
}

/**
 * 6) Weird Event Deck Set-Pieces (5 distinct procedural encounters & non-overlapping clearings).
 */
export function stampWeirdEvent(
  acc: StampAccumulator,
  rng: SeededRng,
  eventId: WeirdEventId,
  chunkIndex: number,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1,
  epbMult = 1
): PrefabWeirdMeta {
  if (eventId === "bandit_vs_bear") {
    const cx = clampX(roadXAtCenter + side * 106, 150);
    acc.dirtMasks.push({ x: cx, row: centerRow, rx: 86, ry: 70 });
    acc.clearings.push({ x: cx, row: centerRow, rx: 162, ry: 136 });

    if (BARRICADE_IDS.length > 0) {
      pushProp(acc, rng.pick(BARRICADE_IDS), cx + side * 66, centerRow - 58, undefined, undefined, true);
    }
    if (LOG_IDS.length > 0) {
      pushProp(acc, rng.pick(LOG_IDS), cx - side * 58, centerRow + 54, undefined, undefined, true);
      pushProp(acc, rng.pick(LOG_IDS), cx + side * 56, centerRow + 48, undefined, undefined, true);
    }
    scatterCampGatherables(acc, rng, cx, centerRow, side, false);

    const banditOffsets: readonly [number, number][] = [
      [-22, 26],
      [18, 30],
      [-2, 40],
    ];
    for (let i = 0; i < banditOffsets.length; i++) {
      acc.encounters.push({
        id: `c${chunkIndex}-brawl-bandit-${i}`,
        kind: "human",
        x: clampX(cx + banditOffsets[i][0], 64),
        row: centerRow + banditOffsets[i][1],
        epbMult: epbMult * 0.95,
        forceSingle: true,
        brawlFaction: "bandit",
      });
    }
    acc.encounters.push({
      id: `c${chunkIndex}-brawl-bear`,
      kind: "bear",
      x: clampX(cx + side * 10, 64),
      row: centerRow - 26,
      epbMult: epbMult * 1.35,
      forceSingle: true,
      forceLeader: true,
      brawlFaction: "wildlife",
    });

    return {
      id: eventId,
      title: WEIRD_EVENT_TITLES[eventId],
      centerRow,
      centerX: cx,
    };
  }

  if (eventId === "abandoned_warm_camp") {
    const cx = clampX(roadXAtCenter + side * 172, 160);
    const rx = 88;
    const ry = 68;
    acc.dirtMasks.push({ x: cx, row: centerRow, rx, ry });
    acc.clearings.push({ x: cx, row: centerRow, rx: 170, ry: 142 });

    acc.camps.push({
      x: cx,
      row: centerRow,
      startLit: true,
      burnSec: 245,
      rx,
      ry,
      isWarmAbandoned: true,
    });
    pushProp(acc, PREFAB_FIRE_ROARING_KEY, cx, centerRow, undefined, undefined, true);

    if (TENT_IDS.length > 0) {
      pushProp(acc, TENT_IDS[0], cx + side * 86, centerRow - 54, undefined, undefined, true);
      pushProp(
        acc,
        TENT_IDS[TENT_IDS.length > 1 ? 1 : 0],
        cx - side * 12,
        centerRow - 88,
        undefined,
        undefined,
        true
      );
    }
    if (FIREWOOD_IDS.length > 0) {
      pushProp(acc, rng.pick(FIREWOOD_IDS), cx - side * 52, centerRow + 44, undefined, undefined, true);
      pushProp(acc, rng.pick(FIREWOOD_IDS), cx + side * 50, centerRow + 54, undefined, undefined, true);
    }
    scatterCampGatherables(acc, rng, cx, centerRow, side, true);

    const mealPool = ["loot-pork-cooked-2", "loot-wolf-cooked-2", "loot-cow-milk"] as const;
    acc.groundDrops.push(
      { kind: "item", x: clampX(cx - 24, 60), row: centerRow + 22, itemId: rng.pick(mealPool) },
      { kind: "item", x: clampX(cx + 26, 60), row: centerRow + 20, itemId: rng.pick(mealPool) },
      { kind: "chest", x: clampX(cx + side * 32, 64), row: centerRow - 18, chestId: "chest-iron" }
    );

    return {
      id: eventId,
      title: WEIRD_EVENT_TITLES[eventId],
      centerRow,
      centerX: cx,
    };
  }

  if (eventId === "coin_trail_ambush") {
    const chestX = clampX(roadXAtCenter + side * 168, 130);
    const chestRow = centerRow - 36;
    acc.dirtMasks.push({ x: chestX, row: chestRow, rx: 64, ry: 52 });
    acc.clearings.push({ x: chestX, row: chestRow, rx: 136, ry: 112 });
    acc.clearings.push({
      x: Math.round((roadXAtCenter + chestX) * 0.5),
      row: centerRow + 36,
      rx: 110,
      ry: 96,
    });

    const coinCount = 6;
    for (let i = 0; i < coinCount; i++) {
      const t = i / (coinCount - 1);
      const curve = Math.sin(t * Math.PI) * 22 * side;
      const gx = clampX(roadXAtCenter + side * 18 + (chestX - (roadXAtCenter + side * 18)) * t + curve, 56);
      const gr = Math.round(centerRow + 102 + (chestRow + 18 - (centerRow + 102)) * t);
      acc.groundDrops.push({
        kind: "gold",
        x: gx,
        row: gr,
        goldValue: rng.int(4, 8),
      });
    }

    acc.groundDrops.push({
      kind: "chest",
      x: chestX,
      row: chestRow,
      chestId: "chest-red",
    });

    if (BOULDER_IDS.length > 0) {
      pushProp(acc, rng.pick(BOULDER_IDS), chestX + side * 54, chestRow - 40, undefined, undefined, true);
    }
    if (BUSH_IDS.length > 0) {
      pushProp(acc, rng.pick(BUSH_IDS), chestX - side * 48, chestRow - 42, undefined, undefined, true);
      pushProp(acc, rng.pick(BUSH_IDS), chestX + side * 46, chestRow + 42, undefined, undefined, true);
    }

    const ambushArc: readonly [number, number][] = [
      [side * 38, -28],
      [-side * 36, -30],
      [side * 32, 34],
    ];
    for (let i = 0; i < ambushArc.length; i++) {
      acc.encounters.push({
        id: `c${chunkIndex}-coin-ambush-${i}`,
        kind: "human",
        x: clampX(chestX + ambushArc[i][0], 56),
        row: chestRow + ambushArc[i][1],
        epbMult: epbMult * 1.08,
        forceSingle: true,
        isAmbushHidden: true,
        ambushTriggerX: chestX,
        ambushTriggerRow: chestRow,
      });
    }

    return {
      id: eventId,
      title: WEIRD_EVENT_TITLES[eventId],
      centerRow,
      centerX: chestX,
      ambushChestX: chestX,
      ambushChestRow: chestRow,
    };
  }

  if (eventId === "sieged_trader") {
    const traderX = clampX(roadXAtCenter + side * 118, 140);
    const traderRow = centerRow;
    acc.dirtMasks.push({ x: traderX, row: traderRow, rx: 78, ry: 62 });
    acc.clearings.push({ x: traderX, row: traderRow, rx: 148, ry: 126 });

    if (BARRICADE_IDS.length > 0) {
      pushProp(acc, rng.pick(BARRICADE_IDS), traderX - side * 56, traderRow + 56, undefined, undefined, true);
      pushProp(acc, rng.pick(BARRICADE_IDS), traderX + side * 62, traderRow - 54, undefined, undefined, true);
    }
    if (SMALL_FENCE_IDS.length > 0) {
      pushProp(acc, rng.pick(SMALL_FENCE_IDS), traderX + side * 52, traderRow + 48, undefined, undefined, true);
    }
    if (FIREWOOD_IDS.length > 0) {
      pushProp(acc, rng.pick(FIREWOOD_IDS), traderX + side * 42, traderRow - 8, undefined, undefined, true);
    }
    scatterCampGatherables(acc, rng, traderX, traderRow, side, false);

    const raiderOffsets: readonly [number, number][] = [
      [-side * 38, 28],
      [-side * 26, -34],
      [side * 18, 38],
    ];
    for (let i = 0; i < raiderOffsets.length; i++) {
      acc.encounters.push({
        id: `c${chunkIndex}-siege-raider-${i}`,
        kind: "human",
        x: clampX(traderX + raiderOffsets[i][0], 60),
        row: traderRow + raiderOffsets[i][1],
        epbMult: epbMult * 1.05,
        forceSingle: true,
        isSiegeRaider: true,
      });
    }

    return {
      id: eventId,
      title: WEIRD_EVENT_TITLES[eventId],
      centerRow,
      centerX: traderX,
      siegedTraderX: traderX,
      siegedTraderRow: traderRow,
    };
  }

  // `eccentric_duelist`: Spacious stone-and-flower ring duel arena hosting a named champion or Golden Monster.
  const duelX = clampX(roadXAtCenter + side * 102, 140);
  acc.dirtMasks.push({ x: duelX, row: centerRow, rx: 66, ry: 56 });
  acc.clearings.push({ x: duelX, row: centerRow, rx: 136, ry: 116 });

  const ringPoints = 8;
  for (let i = 0; i < ringPoints; i++) {
    const ang = (i / ringPoints) * Math.PI * 2;
    const px = duelX + Math.cos(ang) * 66;
    const pr = centerRow + Math.sin(ang) * 54;
    if (Math.abs(px - roadXAtCenter) < 42) continue;
    if (i % 2 === 0) {
      const stoneId =
        i % 4 === 0 && BOULDER_IDS.length > 0
          ? rng.pick(BOULDER_IDS)
          : rng.pick(SMALL_STONE_PROP_LIST);
      pushProp(acc, stoneId, px, pr, undefined, undefined, true);
    } else if (FLOWER_IDS.length > 0) {
      pushProp(acc, rng.pick(FLOWER_IDS), px, pr);
    }
  }

  if (rng.chance(0.35)) {
    const treasureKinds: readonly MobKind[] = ["boar", "wolf", "bear", "human"];
    acc.encounters.push({
      id: `c${chunkIndex}-duelist-golden`,
      kind: rng.pick(treasureKinds),
      x: duelX,
      row: centerRow,
      epbMult: epbMult * 1.25,
      forceSingle: true,
      forceTreasure: true,
    });
  } else {
    const titles = ["Sir Bramble", "Gilded Cutthroat"] as const;
    acc.encounters.push({
      id: `c${chunkIndex}-duelist-champion`,
      kind: "human",
      x: duelX,
      row: centerRow,
      epbMult: epbMult * 1.45,
      forceSingle: true,
      forceLeader: true,
      customTitle: rng.pick(titles),
    });
  }

  return {
    id: eventId,
    title: WEIRD_EVENT_TITLES[eventId],
    centerRow,
    centerX: duelX,
  };
}

/** Smooth 2D multi-frequency organic meadow field (`0..1`) for natural grass/flower patch clustering. */
function evalOrganicPatchField(x: number, row: number, seedPhase: number): number {
  const a = Math.sin(x * 0.014 + row * 0.011 + seedPhase);
  const b = Math.cos(x * 0.029 - row * 0.023 + seedPhase * 1.7);
  const c = Math.sin((x + row) * 0.0075 - seedPhase * 0.6);
  return 0.5 + 0.24 * a + 0.16 * b + 0.1 * c;
}

/**
 * Scatter biome-authentic scenery across a `1280×2048` chunk:
 * - `grasslands`: lush, dense, naturally clustered grass colonies & wildflower ribbons with very few lone trees.
 * - `meadow` -> `woodland` -> `forest`: progressive tree-grove density, bushes, logs, and boulders with zero overlap.
 */
export function scatterBiomeScenery(opts: {
  acc: StampAccumulator;
  rng: SeededRng;
  biome: BiomeId;
  forestShade: number;
  treeDensity?: number;
  southRow: number;
  northRow: number;
  evalForkXs: (row: number) => readonly number[];
  evalPathRadius: (row: number) => number;
  extraGatherables?: boolean;
}): void {
  const {
    acc,
    rng,
    biome,
    forestShade,
    southRow,
    northRow,
    evalForkXs,
    evalPathRadius,
    extraGatherables = false,
  } = opts;

  const treeDensity =
    opts.treeDensity ??
    (biome === "grasslands"
      ? 0.035
      : biome === "meadow"
        ? 0.16 + forestShade * 0.25
        : biome === "woodland"
          ? 0.48 + forestShade * 0.28
          : 0.86 + forestShade * 0.14);

  const isNearAnyRoad = (x: number, row: number, extraMargin: number): boolean => {
    const lanes = evalForkXs(row);
    const rad = evalPathRadius(row) + extraMargin;
    for (let i = 0; i < lanes.length; i++) {
      if (Math.abs(x - lanes[i]) < rad) return true;
    }
    return false;
  };

  // 1) Guaranteed roadside world-gathering nodes (Yellow Dry Grass, 32×32 Small Stones, Firewood stack)
  const gatherBands = extraGatherables ? 6 : 4;
  const bandStep = (southRow - northRow - 240) / gatherBands;
  let placedRoadFirewood = false;
  for (let b = 0; b < gatherBands; b++) {
    const r = Math.round(southRow - 120 - (b + 0.5) * bandStep + rng.range(-36, 36));
    const lanes = evalForkXs(r);
    const anchorLane = lanes[Math.floor(lanes.length * 0.5)] ?? PLAY_ROAD_CENTER_X;
    const rad = evalPathRadius(r);
    const side = rng.chance(0.5) ? -1 : 1;
    const gx = clampX(anchorLane + side * (rad + rng.range(30, 74)), 44);
    if (!isNearAnyRoad(gx, r, 18) && !isInsideClearing(acc.clearings, gx, r, 14)) {
      if (!placedRoadFirewood && FIREWOOD_IDS.length > 0 && (b === 1 || b === gatherBands - 1)) {
        if (pushProp(acc, rng.pick(FIREWOOD_IDS), gx, r)) placedRoadFirewood = true;
      } else if (b % 2 === 0 && YELLOW_DRY_GRASS_PROP_LIST.length > 0) {
        pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), gx, r);
      } else if (SMALL_STONE_PROP_LIST.length > 0) {
        pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), gx, r);
      }
    }
  }

  const patchPhase = rng.range(0, Math.PI * 2);

  // 2) Trees & Woodland Groves (sparse lone landmarks in Grasslands -> dense groves in Forest)
  if (ALL_TREES.length > 0) {
    const treeRowStep =
      biome === "grasslands" ? 180 : biome === "meadow" ? 72 : biome === "woodland" ? 42 : 30;
    const triesPerRow =
      biome === "grasslands" ? 1 : biome === "meadow" ? 3 : biome === "woodland" ? 5 : 8;
    const spawnChance =
      biome === "grasslands"
        ? Math.min(0.45, 0.16 + treeDensity * 2.2)
        : Math.min(0.92, 0.25 + treeDensity * 0.72);

    for (let row = southRow - 48; row > northRow + 48; row -= treeRowStep) {
      for (let i = 0; i < triesPerRow; i++) {
        if (!rng.chance(spawnChance)) continue;
        // In Grasslands, keep rare lone trees well off the main road so open plains breathe.
        const roadKeepout = biome === "grasslands" ? 128 : biome === "meadow" ? 76 : 54;
        const x = rng.range(48, PLAY_CHUNK_WIDTH - 48);
        const jr = row + rng.range(-22, 22);
        if (isNearAnyRoad(x, jr, roadKeepout) || isInsideClearing(acc.clearings, x, jr, 26)) continue;
        const groveVal = evalOrganicPatchField(x * 0.7, jr * 0.7, patchPhase + 2.1);
        if (biome !== "forest" && groveVal < 0.44 - treeDensity * 0.28) continue;
        const sc = rng.range(0.88, 1.14);
        const treeId = pickBiomeTree(rng, biome);
        if (pushProp(acc, treeId, x, jr, sc, sc) && treeDensity >= 0.32 && rng.chance(treeDensity * 0.45)) {
          // Natural single-species grove companion nearby (non-overlapping via `pushProp` footprint guard).
          const ang = rng.range(0, Math.PI * 2);
          const dist = rng.range(68, 102);
          const gx = x + Math.cos(ang) * dist;
          const gr = jr + Math.sin(ang) * dist * 0.8;
          if (!isNearAnyRoad(gx, gr, roadKeepout - 8) && !isInsideClearing(acc.clearings, gx, gr, 22)) {
            const sc2 = rng.range(0.85, 1.08);
            pushProp(acc, treeId, gx, gr, sc2, sc2);
          }
        }
      }
    }
  }

  // 3) Bushes, boulders & fallen logs (very light in Grasslands, richer toward Woodland/Forest)
  const accentStep = biome === "grasslands" ? 68 : biome === "meadow" ? 48 : 34;
  for (let row = southRow - 40; row > northRow + 40; row -= accentStep) {
    const bushTries = biome === "grasslands" ? 1 : biome === "meadow" ? 2 : 4;
    for (let i = 0; i < bushTries; i++) {
      if (!BUSH_IDS.length || !rng.chance(biome === "grasslands" ? 0.24 : 0.42 + treeDensity * 0.38)) continue;
      const x = rng.range(36, PLAY_CHUNK_WIDTH - 36);
      const jr = row + rng.range(-16, 16);
      if (isNearAnyRoad(x, jr, 36) || isInsideClearing(acc.clearings, x, jr, 14)) continue;
      pushProp(acc, rng.pick(BUSH_IDS), x, jr);
    }

    const rockLogTries = biome === "grasslands" ? 2 : 3;
    for (let i = 0; i < rockLogTries; i++) {
      const x = rng.range(36, PLAY_CHUNK_WIDTH - 36);
      const jr = row + rng.range(-18, 18);
      if (isInsideClearing(acc.clearings, x, jr, 12)) continue;
      const roll = rng.next();
      if (roll < 0.42 && SMALL_STONE_PROP_LIST.length > 0 && !isNearAnyRoad(x, jr, 20)) {
        pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), x, jr);
      } else if (roll < 0.72 && BOULDER_IDS.length > 0 && !isNearAnyRoad(x, jr, 40) && rng.chance(0.45 + treeDensity * 0.35)) {
        pushProp(acc, rng.pick(BOULDER_IDS), x, jr);
      } else if (LOG_IDS.length > 0 && biome !== "grasslands" && !isNearAnyRoad(x, jr, 46) && rng.chance(0.25 + treeDensity * 0.55)) {
        pushProp(acc, rng.pick(LOG_IDS), x, jr);
      }
    }
  }

  // 4) Natural Organic Grass Colonies & Wildflower Meadows:
  //    Grasslands & Meadow get rich, dense, flowing colonies of mixed grass sprites (never grid-aligned);
  //    Woodland & Deep Forest retain forest-floor grass patches, wildflowers, and twigs between trees.
  const grassBandStep = biome === "grasslands" ? 24 : biome === "meadow" ? 28 : 36;
  const patchesPerBand =
    biome === "grasslands" ? 9 : biome === "meadow" ? 7 : biome === "woodland" ? 5 : 4;

  for (let row = southRow - 24; row > northRow + 24; row -= grassBandStep) {
    for (let p = 0; p < patchesPerBand; p++) {
      const cx = rng.range(26, PLAY_CHUNK_WIDTH - 26);
      const cr = row + rng.range(-14, 14);
      if (isNearAnyRoad(cx, cr, 16) || isInsideClearing(acc.clearings, cx, cr, 8)) continue;

      const field = evalOrganicPatchField(cx, cr, patchPhase);
      const threshold = biome === "grasslands" ? 0.30 : biome === "meadow" ? 0.36 : 0.44;
      if (field < threshold) continue;

      // Pick a cohesive patch theme (lush green grass colony, golden dry-grass pocket, or wildflower ribbon)
      // while mixing 2-3 sibling sprites inside the colony so identical tufts don't look stamped.
      const themeRoll = rng.next();
      const isDryPatch = themeRoll < (biome === "grasslands" ? 0.18 : 0.14);
      const isFlowerPatch =
        !isDryPatch &&
        themeRoll < (biome === "grasslands" ? 0.36 : biome === "meadow" ? 0.40 : 0.25);

      const tuftCount =
        biome === "grasslands"
          ? rng.int(3, field > 0.62 ? 6 : 4)
          : biome === "meadow"
            ? rng.int(2, 4)
            : rng.int(1, 3);

      for (let t = 0; t < tuftCount; t++) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = t === 0 ? 0 : rng.range(14, 36);
        const tx = cx + Math.cos(ang) * rad;
        const tr = cr + Math.sin(ang) * rad * 0.76;
        if (isNearAnyRoad(tx, tr, 15) || isInsideClearing(acc.clearings, tx, tr, 6)) continue;

        if (isFlowerPatch && FLOWER_IDS.length > 0 && (t === 0 || rng.chance(0.65))) {
          pushProp(acc, rng.pick(FLOWER_IDS), tx, tr);
        } else if (isDryPatch && YELLOW_DRY_GRASS_PROP_LIST.length > 0 && rng.chance(0.68)) {
          pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), tx, tr);
        } else if (GREEN_GRASS_IDS.length > 0) {
          pushProp(acc, rng.pick(GREEN_GRASS_IDS), tx, tr);
        } else if (TWIG_AND_BRANCH_IDS.length > 0 && biome === "forest") {
          pushProp(acc, rng.pick(TWIG_AND_BRANCH_IDS), tx, tr);
        }
      }
    }
  }
}

/**
 * Place a hand-painted `?editor` tuple into `acc` while registering its physical footprint so
 * subsequent procedural grass/tree/rock scatter never overlaps hand-painted compositions.
 */
export function placeAuthoredProp(
  acc: StampAccumulator,
  id: string,
  worldX: number,
  worldRow: number,
  sx?: number,
  sy?: number,
  honorExactEditorOverlap = true
): boolean {
  const prop = resolveBaseProp(id);
  if (!prop) return false;
  if (!honorExactEditorOverlap) {
    return pushProp(acc, id, worldX, worldRow, sx, sy, true);
  }
  const effSx = sx ?? 1;
  const effSy = sy ?? 1;
  const spec = getPropFootprintSpec(prop, effSx, effSy);
  const margin = Math.max(18, Math.ceil(spec.rx + 4));
  const cx = clampX(worldX, margin);
  const cr = Math.round(worldRow);
  const grid = ensureFootprintGrid(acc);
  registerFootprint(grid, { x: cx, row: cr, rx: spec.rx, ry: spec.ry, solid: spec.solid });
  if (sx !== undefined && sy !== undefined) {
    acc.placements.push([id, cx, cr, +sx.toFixed(2), +sy.toFixed(2)]);
  } else {
    acc.placements.push([id, cx, cr]);
  }
  return true;
}

/**
 * Stamp a varied procedural roadside micro-landmark (weathered pasture fence, mossy boulder cairn,
 * woodcutter's abandoned log pile, or wildflower glade) so even `Chunk 0` looks fresh on every Bot.
 */
export function stampProceduralRoadsideLandmark(
  acc: StampAccumulator,
  rng: SeededRng,
  roadX: number,
  row: number,
  side: -1 | 1,
  biome: BiomeId
): void {
  const cx = clampX(roadX + side * rng.range(108, 168), 88);
  acc.clearings.push({ x: cx, row, rx: 92, ry: 82 });
  const variant = rng.int(0, 3);

  if (variant === 0 && SMALL_FENCE_IDS.length > 0) {
    // Weathered roadside pasture fence + flower drift & loose gatherable stone
    pushProp(acc, rng.pick(SMALL_FENCE_IDS), cx - side * 18, row - 22, undefined, undefined, true);
    pushProp(acc, rng.pick(SMALL_FENCE_IDS), cx - side * 14, row + 20, undefined, undefined, true);
    if (BUSH_IDS.length > 0) pushProp(acc, rng.pick(BUSH_IDS), cx + side * 26, row - 18, undefined, undefined, true);
    if (FLOWER_IDS.length > 0) {
      for (let i = 0; i < 4; i++) {
        pushProp(acc, rng.pick(FLOWER_IDS), cx + rng.range(-36, 42), row + rng.range(-34, 34));
      }
    }
    if (SMALL_STONE_PROP_LIST.length > 0) {
      pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), cx - side * 34, row + 34);
    }
  } else if (variant === 1 && BOULDER_IDS.length > 0) {
    // Mossy waystone boulder cairn + dry grass tufts
    pushProp(acc, rng.pick(BOULDER_IDS), cx, row - 10, undefined, undefined, true);
    if (BOULDER_IDS.length > 1 && rng.chance(0.65)) {
      pushProp(acc, rng.pick(BOULDER_IDS), cx + side * 44, row + 18, undefined, undefined, true);
    }
    for (let i = 0; i < 2 && SMALL_STONE_PROP_LIST.length > 0; i++) {
      pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), cx - side * (28 + i * 20), row + (i === 0 ? -24 : 26));
    }
    for (let i = 0; i < 3 && YELLOW_DRY_GRASS_PROP_LIST.length > 0; i++) {
      pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), cx + rng.range(-44, 44), row + rng.range(-36, 38));
    }
  } else if (variant === 2 && FIREWOOD_IDS.length > 0) {
    // Woodcutter's roadside stack & fallen log
    acc.dirtMasks.push({ x: cx, row, rx: 46, ry: 36 });
    pushProp(acc, rng.pick(FIREWOOD_IDS), cx - side * 12, row - 8, undefined, undefined, true);
    if (LOG_IDS.length > 0) {
      pushProp(acc, rng.pick(LOG_IDS), cx + side * 32, row + 18, undefined, undefined, true);
    }
    if (BIRCH_TREES.length > 0 && rng.chance(biome === "grasslands" ? 0.55 : 0.85)) {
      pushProp(acc, rng.pick(BIRCH_TREES), cx + side * 58, row - 32, undefined, undefined, true);
    }
  } else {
    // Lone shade tree + wildflower & golden dry-grass pocket
    const treeId = pickBiomeTree(rng, biome);
    pushProp(acc, treeId, cx + side * 18, row - 14, undefined, undefined, true);
    if (BUSH_IDS.length > 0) {
      pushProp(acc, rng.pick(BUSH_IDS), cx - side * 26, row + 16, undefined, undefined, true);
    }
    for (let i = 0; i < 4 && FLOWER_IDS.length > 0; i++) {
      pushProp(acc, rng.pick(FLOWER_IDS), cx + rng.range(-46, 46), row + rng.range(-32, 42));
    }
    for (let i = 0; i < 2 && YELLOW_DRY_GRASS_PROP_LIST.length > 0; i++) {
      pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), cx - side * rng.range(18, 46), row + rng.range(-28, 32));
    }
  }
}
