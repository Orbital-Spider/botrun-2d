import {
  type AuthoredFullChunk,
  pickAuthoredFullChunk,
  stampAuthoredFullChunk,
  toPlayChunkX,
  tryStampAuthoredArea,
} from "./data/authored-stamps";
import type { MobKind } from "./data/creatures";
import {
  ALL_WEIRD_EVENTS,
  BIOME_LABELS,
  type BiomeId,
  type BranchKind,
  type CrossroadLane,
  type CrossroadTopology,
  type DirtPatchMask,
  type PlacementTuple,
  type StampAccumulator,
  type WeirdEventId,
  isInsideClearing,
  scatterBiomeScenery,
  stampBanditOverrunCamp,
  stampCrossroadsPlaza,
  stampHiddenOffroadCamp,
  stampNarrowAmbushPass,
  stampProceduralRoadsideLandmark,
  stampRoadsideCamp,
  stampStarterHaven,
  stampTrailGate,
  stampWeirdEvent,
} from "./data/prefabs";
import { type GroundStubRoadSpan, PLAY_CHUNK_HEIGHT, PLAY_CHUNK_WIDTH, PLAY_ROAD_CENTER_X } from "./ground";
import { type SeededRng, createChunkRng, createRng, hashSeed } from "./rng";

export {
  ALL_WEIRD_EVENTS,
  BIOME_LABELS,
  PLAY_CHUNK_HEIGHT,
  PLAY_CHUNK_WIDTH,
  PLAY_ROAD_CENTER_X,
  type BiomeId,
  type BranchKind,
  type CrossroadLane,
  type CrossroadTopology,
  type DirtPatchMask,
  type PlacementTuple,
  type WeirdEventId,
};

export const PLAY_ORIGIN_ROW = 3648;

// Wide-angle Crossroad exit targets on `1280px` chunks (`±460px` / `±420px` from `640` center -> well off-camera!).
const CROSSROAD_WIDE_LEFT_X = 180;
const CROSSROAD_SPLIT_LEFT_X = 220;
const CROSSROAD_MAIN_X = PLAY_ROAD_CENTER_X; // 640
const CROSSROAD_SPLIT_RIGHT_X = 1060;
const CROSSROAD_WIDE_RIGHT_X = 1100;

export interface CrossroadOption {
  lane: CrossroadLane;
  branchId: string;
  kind: BranchKind;
  label: string;
  revealTitle: string;
  epbMult: number;
  rareMult: number;
  targetX: number;
}

export interface CrossroadsPlan {
  topology: CrossroadTopology;
  defaultLane: CrossroadLane;
  entryRow: number;
  apexRow: number;
  exitRow: number;
  options: readonly CrossroadOption[];
}

export interface PlannedCamp {
  x: number;
  row: number;
  startLit: boolean;
  burnSec: number;
  rx?: number;
  ry?: number;
  campTier?: "small" | "medium" | "large";
  hasForge?: boolean;
  isOverrun?: boolean;
  isWarmAbandoned?: boolean;
  isHidden?: boolean;
}

export interface PlannedEncounter {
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

export interface PlannedGroundDrop {
  kind: "gold" | "item" | "chest";
  x: number;
  row: number;
  goldValue?: number;
  itemId?: string;
  chestId?: string;
  requireClosePickup?: boolean;
}

export interface WeirdEventPlan {
  id: WeirdEventId;
  title: string;
  centerRow: number;
  centerX: number;
  ambushChestRow?: number;
  ambushChestX?: number;
  siegedTraderRow?: number;
  siegedTraderX?: number;
}

export interface ChunkPlan {
  chunkIndex: number;
  runSeed: number;
  branchId: string;
  branchKind: BranchKind;
  branchLabel: string;
  epbMult: number;
  rareMult: number;
  biome: BiomeId;
  biomeLabel: string;
  forestShade: number;
  treeDensity: number;
  pacing: "onboarding" | "tension" | "release" | "curiosity" | "crossroads";
  southRow: number;
  northRow: number;
  entryX: number;
  exitX: number;
  placements: PlacementTuple[];
  dirtMasks: DirtPatchMask[];
  camps: PlannedCamp[];
  encounters: PlannedEncounter[];
  groundDrops: PlannedGroundDrop[];
  weirdEvent: WeirdEventPlan | null;
  crossroads: CrossroadsPlan | null;
  authoredChunkId?: string;
  evalRoadX(row: number): number;
  evalPathRadius(row: number): number;
  evalForkXs(row: number): readonly number[];
  evalLaneX(lane: CrossroadLane, row: number): number;
  evalStubRoads(row: number): readonly GroundStubRoadSpan[];
}

const BRANCH_MODIFIERS: Record<
  BranchKind,
  { label: string; epbMult: number; rareMult: number }
> = {
  main: {
    label: "Main Road",
    epbMult: 1.0,
    rareMult: 1.0,
  },
  safe: {
    label: "Haven Trail",
    epbMult: 0.72,
    rareMult: 0.92,
  },
  elite: {
    label: "Warlord's Pass",
    epbMult: 1.42,
    rareMult: 1.35,
  },
  mystery: {
    label: "Wild Detour",
    epbMult: 1.08,
    rareMult: 1.22,
  },
};

const MAIN_ROAD_REGION_TITLES: Record<BiomeId, readonly string[]> = {
  grasslands: ["Sunlit Plains", "Windward Pasture", "Pilgrim's Highroad"],
  meadow: ["King's Highroad", "Golden Meadowway", "Old Stoneway"],
  woodland: ["Whispering Woods", "Bramblewood Road", "Timberline Trail"],
  forest: ["Deepwood Reach", "Elder Canopy Road", "Blackpine Highroad"],
  desert: ["Sunscorched Dunes", "Caravan Saltway", "Redrock Waste"],
  snow: ["Frostbound Pass", "Winterpine Trail", "Whiteout Ridge"],
  undead: ["Cursed Deadwood", "Withered Highroad", "Blighted Hollow"],
};

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/** Cubic Hermite smoothstep (`h(0)=0, h(1)=1, h'(0)=h'(1)=0`). */
function smoothHermite(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

/** Deterministic meandering seam X (`470..810`) so every Bot gets a unique road trajectory from step 1. */
export function resolveMainTrunkBoundaryX(runSeed: number, boundaryIndex: number): number {
  const rng = createRng(hashSeed(runSeed, "trunk-seam-x", boundaryIndex));
  const spread = boundaryIndex === 0 ? 120 : 168;
  return Math.round(PLAY_ROAD_CENTER_X + rng.range(-spread, spread));
}

function resolveEarlyOverrunChunk(runSeed: number): 3 | 4 {
  const rng = createRng(hashSeed(runSeed, "early-overrun-chunk"));
  return rng.chance(0.55) ? 3 : 4;
}

function isCrossroadsChunk(runSeed: number, chunkIndex: number): boolean {
  if (chunkIndex < 2) return false;
  const earlyOverrun = resolveEarlyOverrunChunk(runSeed);
  if (chunkIndex === earlyOverrun) return false;

  const firstRng = createRng(hashSeed(runSeed, "xr-cadence-first"));
  let cursor = firstRng.chance(0.58) ? 2 : 3;
  if (cursor === earlyOverrun) cursor = 2;
  let stepOrdinal = 0;
  while (cursor < chunkIndex) {
    const stepRng = createRng(hashSeed(runSeed, "xr-cadence-step", stepOrdinal++));
    cursor += stepRng.chance(0.46) ? 2 : 3;
  }
  return cursor === chunkIndex;
}

/**
 * Seeded biome & tree-density curve:
 * 1) Opening Grasslands (`2..3` chunks per seed: dense organic grass colonies, very few lone trees, weak wildlife).
 * 2) Gradual approach (`4..5` chunks per seed) climbing smoothly through Meadow -> Woodland -> Deep Forest.
 * 3) After reaching Deep Forest: seeded 2-chunk macro-pockets randomizing organically across biomes.
 */
const MACRO_BIOME_BAG: readonly BiomeId[] = ["desert", "snow", "undead", "forest", "woodland"] as const;

function resolveBiomeAndShade(
  runSeed: number,
  chunkIndex: number,
  biomeOverride?: BiomeId | null
): { biome: BiomeId; forestShade: number; treeDensity: number } {
  const detailRng = createRng(hashSeed(runSeed, "biome-detail", chunkIndex));
  if (biomeOverride) {
    if (biomeOverride === "desert") return { biome: "desert", forestShade: 0, treeDensity: 0.12 };
    if (biomeOverride === "snow") return { biome: "snow", forestShade: 0.18, treeDensity: 0.48 };
    if (biomeOverride === "undead") return { biome: "undead", forestShade: 0.65, treeDensity: 0.56 };
    if (biomeOverride === "forest") return { biome: "forest", forestShade: 0.9, treeDensity: 0.9 };
    if (biomeOverride === "woodland") return { biome: "woodland", forestShade: 0.55, treeDensity: 0.58 };
    if (biomeOverride === "meadow") return { biome: "meadow", forestShade: 0.2, treeDensity: 0.22 };
    return { biome: "grasslands", forestShade: 0.03, treeDensity: 0.04 };
  }

  if (chunkIndex <= 0) {
    const c0Rng = createRng(hashSeed(runSeed, "c0-shade"));
    return {
      biome: "grasslands",
      forestShade: +c0Rng.range(0, 0.035).toFixed(3),
      treeDensity: +c0Rng.range(0.018, 0.042).toFixed(3),
    };
  }

  const curveRng = createRng(hashSeed(runSeed, "biome-curve-spans"));
  const grasslandLast = curveRng.chance(0.5) ? 3 : 2; // 3-4 opening Grasslands chunks
  const approachLen = curveRng.int(4, 5);             // Meadow -> Woodland -> Deep Forest
  const macroStart = grasslandLast + approachLen;

  if (chunkIndex <= grasslandLast) {
    const gProg = chunkIndex / Math.max(1, grasslandLast + 1);
    return {
      biome: "grasslands",
      forestShade: +(0.02 + gProg * 0.06 + detailRng.range(-0.01, 0.015)).toFixed(3),
      treeDensity: +(0.03 + gProg * 0.065 + detailRng.range(-0.01, 0.02)).toFixed(3),
    };
  }

  if (chunkIndex < macroStart) {
    const aProg = (chunkIndex - grasslandLast) / approachLen;
    const biome: BiomeId = aProg < 0.34 ? "meadow" : aProg < 0.78 ? "woodland" : "forest";
    const shade = Math.max(0.12, Math.min(0.92, 0.12 + aProg * 0.78 + detailRng.range(-0.03, 0.03)));
    const density = Math.max(0.14, Math.min(0.92, 0.14 + aProg * 0.78 + detailRng.range(-0.03, 0.03)));
    return {
      biome,
      forestShade: +shade.toFixed(3),
      treeDensity: +density.toFixed(3),
    };
  }

  // Post-approach: seeded 2-chunk macro-pockets cycling a shuffle-bag across Desert, Snow, Undead, Forest & Woodland!
  const pocketIdx = Math.floor((chunkIndex - macroStart) / 2);
  const bagEpoch = Math.floor(pocketIdx / MACRO_BIOME_BAG.length);
  const bagPerm = createRng(hashSeed(runSeed, "biome-macro-bag", bagEpoch)).shuffle(MACRO_BIOME_BAG);
  const picked = bagPerm[pocketIdx % MACRO_BIOME_BAG.length];
  if (picked === "desert") {
    return { biome: "desert", forestShade: 0, treeDensity: +detailRng.range(0.1, 0.16).toFixed(3) };
  }
  if (picked === "snow") {
    return { biome: "snow", forestShade: +detailRng.range(0.14, 0.24).toFixed(3), treeDensity: +detailRng.range(0.42, 0.58).toFixed(3) };
  }
  if (picked === "undead") {
    return { biome: "undead", forestShade: +detailRng.range(0.56, 0.74).toFixed(3), treeDensity: +detailRng.range(0.48, 0.66).toFixed(3) };
  }
  if (picked === "forest") {
    return { biome: "forest", forestShade: +detailRng.range(0.84, 0.96).toFixed(3), treeDensity: +detailRng.range(0.84, 0.95).toFixed(3) };
  }
  return { biome: "woodland", forestShade: +detailRng.range(0.42, 0.66).toFixed(3), treeDensity: +detailRng.range(0.45, 0.68).toFixed(3) };
}

/** Whether a non-crossroad chunk naturally rolls a Weird Event on standard branches. */
function isNaturalCuriosityChunk(runSeed: number, chunkIndex: number): boolean {
  if (chunkIndex < 3 || isCrossroadsChunk(runSeed, chunkIndex)) return false;
  const rng = createRng(hashSeed(runSeed, "curiosity-roll", chunkIndex));
  return rng.chance(0.24);
}

function getShuffleBagCard(runSeed: number, ordinal: number): WeirdEventId {
  const targetEpoch = Math.max(0, Math.floor(ordinal / ALL_WEIRD_EVENTS.length));
  let prevLast: WeirdEventId | null = null;
  let prevSecondLast: WeirdEventId | null = null;
  let currentPerm: WeirdEventId[] = ALL_WEIRD_EVENTS.slice();

  for (let ep = 0; ep <= targetEpoch; ep++) {
    const rng = createRng(hashSeed(runSeed, "weird-shuffle-epoch", ep));
    currentPerm = rng.shuffle(ALL_WEIRD_EVENTS);
    if (prevLast !== null) {
      if (currentPerm[0] === prevLast || currentPerm[0] === prevSecondLast) {
        for (let k = 1; k < currentPerm.length; k++) {
          if (currentPerm[k] !== prevLast && currentPerm[k] !== prevSecondLast) {
            const tmp = currentPerm[0];
            currentPerm[0] = currentPerm[k];
            currentPerm[k] = tmp;
            break;
          }
        }
      }
      if (currentPerm[1] === prevLast && currentPerm.length >= 3) {
        const tmp = currentPerm[1];
        currentPerm[1] = currentPerm[2];
        currentPerm[2] = tmp;
      }
    }
    prevSecondLast = currentPerm[currentPerm.length - 2] ?? null;
    prevLast = currentPerm[currentPerm.length - 1] ?? null;
  }

  return currentPerm[ordinal % ALL_WEIRD_EVENTS.length];
}

function getNaturalWeirdEventAt(runSeed: number, chunkIndex: number): WeirdEventId | null {
  if (!isNaturalCuriosityChunk(runSeed, chunkIndex)) return null;
  let ordinal = 0;
  for (let c = 3; c < chunkIndex; c++) {
    if (isNaturalWeirdEventAtHelper(runSeed, c)) ordinal++;
  }
  return getShuffleBagCard(runSeed, ordinal);
}

function isNaturalWeirdEventAtHelper(runSeed: number, chunkIndex: number): boolean {
  return isNaturalCuriosityChunk(runSeed, chunkIndex);
}

/**
 * Pick the Weird Event for `(runSeed, chunkIndex, branchKind)` with strict no-back-to-back repeat
 * across both Main curiosity chunks and Mystery sidequest detours.
 */
function resolveChunkWeirdEventId(
  runSeed: number,
  chunkIndex: number,
  branchKind: BranchKind
): WeirdEventId | null {
  if (chunkIndex < 2 || isCrossroadsChunk(runSeed, chunkIndex) || chunkIndex === resolveEarlyOverrunChunk(runSeed)) {
    return null;
  }
  const natural = getNaturalWeirdEventAt(runSeed, chunkIndex);
  if (natural !== null) return natural;
  if (branchKind !== "mystery") return null;

  const forbidden = new Set<WeirdEventId>();
  for (let prev = chunkIndex - 1; prev >= 3; prev--) {
    const ev = getNaturalWeirdEventAt(runSeed, prev);
    if (ev) {
      forbidden.add(ev);
      break;
    }
  }
  for (let next = chunkIndex + 1; next <= chunkIndex + 8; next++) {
    const ev = getNaturalWeirdEventAt(runSeed, next);
    if (ev) {
      forbidden.add(ev);
      break;
    }
  }
  for (let prevM = chunkIndex - 1; prevM >= Math.max(3, chunkIndex - 4); prevM--) {
    if (!isCrossroadsChunk(runSeed, prevM)) {
      const pm = resolveChunkWeirdEventId(runSeed, prevM, "mystery");
      if (pm) {
        forbidden.add(pm);
        break;
      }
    }
  }

  const allowed = ALL_WEIRD_EVENTS.filter(e => !forbidden.has(e));
  const pool = allowed.length > 0 ? allowed : ALL_WEIRD_EVENTS;
  const rng = createRng(hashSeed(runSeed, "mystery-detour-card", chunkIndex));
  return rng.pick(pool);
}

function buildCrossroadOption(
  runSeed: number,
  lane: CrossroadLane,
  kind: BranchKind,
  nextChunkIndex: number,
  targetX: number
): CrossroadOption {
  const mod = BRANCH_MODIFIERS[kind];
  const branchId = kind === "main" ? `main-${nextChunkIndex}` : `${kind}-${nextChunkIndex}-${lane}`;
  let revealTitle = mod.label;
  if (kind === "main") {
    const nextBiome = resolveBiomeAndShade(runSeed, nextChunkIndex).biome;
    const titleRng = createRng(hashSeed(runSeed, "main-region-title", nextChunkIndex, lane));
    revealTitle = titleRng.pick(MAIN_ROAD_REGION_TITLES[nextBiome]);
  }
  return {
    lane,
    branchId,
    kind,
    label: mod.label,
    revealTitle,
    epbMult: mod.epbMult,
    rareMult: mod.rareMult,
    targetX,
  };
}

/**
 * Build a varied AFK-safe Crossroad junction supporting:
 * - `"three_way"` (Left `180` | Main `640` [AUTO] | Right `1100`)
 * - `"two_way_split"` (Y-split into 2 wide roads: Left `220` vs Right `1060`, one of which is `Main Road` [AUTO])
 * - `"side_right"` (Main `640` [AUTO] + wide Right side road `1100`)
 * - `"side_left"` (wide Left side road `180` + Main `640` [AUTO])
 */
function buildCrossroadsPlan(
  runSeed: number,
  rng: SeededRng,
  chunkIndex: number,
  southRow: number,
  northRow: number
): CrossroadsPlan {
  const apexJitter = rng.int(-85, 85);
  const entryRow = southRow - 410 + apexJitter;
  const apexRow = southRow - 920 + apexJitter;
  const exitRow = northRow;

  const sidePool: readonly BranchKind[] = ["safe", "elite", "mystery"];
  const shuffledSides = rng.shuffle(sidePool);
  const nextChunk = chunkIndex + 1;

  const topRoll = rng.next();
  let topology: CrossroadTopology;
  if (topRoll < 0.36) {
    topology = "three_way";
  } else if (topRoll < 0.70) {
    topology = "two_way_split";
  } else if (topRoll < 0.85) {
    topology = "side_right";
  } else {
    topology = "side_left";
  }

  if (topology === "two_way_split") {
    const mainOnLeft = rng.chance(0.5);
    const leftKind: BranchKind = mainOnLeft ? "main" : shuffledSides[0];
    const rightKind: BranchKind = mainOnLeft ? shuffledSides[0] : "main";
    return {
      topology,
      defaultLane: mainOnLeft ? "left" : "right",
      entryRow,
      apexRow,
      exitRow,
      options: [
        buildCrossroadOption(runSeed, "left", leftKind, nextChunk, CROSSROAD_SPLIT_LEFT_X),
        buildCrossroadOption(runSeed, "right", rightKind, nextChunk, CROSSROAD_SPLIT_RIGHT_X),
      ],
    };
  }

  if (topology === "side_right") {
    return {
      topology,
      defaultLane: "main",
      entryRow,
      apexRow,
      exitRow,
      options: [
        buildCrossroadOption(runSeed, "main", "main", nextChunk, CROSSROAD_MAIN_X),
        buildCrossroadOption(runSeed, "right", shuffledSides[0], nextChunk, CROSSROAD_WIDE_RIGHT_X),
      ],
    };
  }

  if (topology === "side_left") {
    return {
      topology,
      defaultLane: "main",
      entryRow,
      apexRow,
      exitRow,
      options: [
        buildCrossroadOption(runSeed, "left", shuffledSides[0], nextChunk, CROSSROAD_WIDE_LEFT_X),
        buildCrossroadOption(runSeed, "main", "main", nextChunk, CROSSROAD_MAIN_X),
      ],
    };
  }

  return {
    topology: "three_way",
    defaultLane: "main",
    entryRow,
    apexRow,
    exitRow,
    options: [
      buildCrossroadOption(runSeed, "left", shuffledSides[0], nextChunk, CROSSROAD_WIDE_LEFT_X),
      buildCrossroadOption(runSeed, "main", "main", nextChunk, CROSSROAD_MAIN_X),
      buildCrossroadOption(runSeed, "right", shuffledSides[1], nextChunk, CROSSROAD_WIDE_RIGHT_X),
    ],
  };
}

function pickEncounterKindForBiome(
  rng: SeededRng,
  biome: BiomeId,
  chunkIndex: number,
  branchKind: BranchKind
): MobKind {
  // Early Grasslands chunks (1..2): pure base starter wildlife so the player learns baseline mobs first.
  if (chunkIndex <= 2) {
    const earlyPool: readonly MobKind[] = ["chicken", "pig", "slime", "cow", "chicken"];
    return rng.pick(earlyPool);
  }
  // Chunks 3..4: gentle intro of first meadow progression variants (Barn Rooster, Brood Sow) + Haven Trail exclusives.
  if (chunkIndex <= 4) {
    const gentlePool: readonly MobKind[] =
      branchKind === "safe"
        ? ["speckled_hen", "highland_cow", "chicken", "pig", "barn_rooster"]
        : ["chicken", "pig", "cow", "slime", "boar", "barn_rooster", "brood_sow"];
    return rng.pick(gentlePool);
  }
  // Location-exclusive fork pools (Haven Trail / Wild Detour / Warlord's Pass) layered with biome progression:
  if (branchKind === "safe") {
    const safePool: readonly MobKind[] =
      biome === "grasslands" || biome === "meadow"
        ? ["speckled_hen", "highland_cow", "speckled_hen", "barn_rooster", "brood_sow", "cow", "pig"]
        : ["highland_cow", "speckled_hen", "brood_sow", "boar", "shroom", "slime", "barn_rooster"];
    return rng.pick(safePool);
  }
  if (branchKind === "mystery") {
    const detourPool: readonly MobKind[] =
      biome === "grasslands" || biome === "meadow"
        ? ["amber_ooze", "lantern_shroom", "bog_slime", "feral_mudback", "brood_sow", "slime", "human"]
        : ["amber_ooze", "lantern_shroom", "amber_ooze", "lantern_shroom", "bog_slime", "blightcap_shroom", "nightfang_widow", "skeleton", "human"];
    return rng.pick(detourPool);
  }
  if (branchKind === "elite") {
    if (biome === "grasslands" || biome === "meadow") {
      return rng.pick(["pasture_bull", "warboar_tusker", "feral_mudback", "human", "boar", "wolf"] as const);
    }
    if (biome === "woodland") {
      return rng.pick([
        "warboar_tusker",
        "boneback_spider",
        "ash_warhound",
        "skeleton",
        "human",
        "ironback_boar",
        "bear",
      ] as const);
    }
    // Deep Forest Warlord's Pass — apex exclusives!
    return rng.pick([
      "warboar_tusker",
      "boneback_spider",
      "ash_warhound",
      "scarred_war_bear",
      "skeleton",
      "human",
      "silverback_grizzly",
    ] as const);
  }

  // Main Road biome progression (visible progression as player pushes further north):
  if (biome === "grasslands") {
    return rng.pick(["chicken", "barn_rooster", "pig", "brood_sow", "cow", "pasture_bull", "slime", "boar"] as const);
  }
  if (biome === "meadow") {
    return rng.pick([
      "barn_rooster",
      "brood_sow",
      "pasture_bull",
      "feral_mudback",
      "slime",
      "boar",
      "human",
      "cow",
    ] as const);
  }
  if (biome === "woodland") {
    return rng.pick([
      "feral_mudback",
      "bog_slime",
      "boar",
      "ironback_boar",
      "wolf",
      "spider",
      "shroom",
      "skeleton",
      "human",
      "pasture_bull",
    ] as const);
  }
  if (biome === "desert") {
    return rng.pick([
      "boar",
      "ironback_boar",
      "warboar_tusker",
      "spider",
      "boneback_spider",
      "amber_ooze",
      "wolf",
      "ash_warhound",
      "skeleton",
      "human",
    ] as const);
  }
  if (biome === "snow") {
    return rng.pick([
      "wolf",
      "blackfang_wolf",
      "ash_warhound",
      "bear",
      "silverback_grizzly",
      "scarred_war_bear",
      "highland_cow",
      "ironback_boar",
      "skeleton",
      "human",
    ] as const);
  }
  if (biome === "undead") {
    return rng.pick([
      "skeleton",
      "skeleton",
      "skeleton",
      "skeleton",
      "boneback_spider",
      "nightfang_widow",
      "blightcap_shroom",
      "bog_slime",
      "blackfang_wolf",
      "human",
    ] as const);
  }
  // Deep Forest Main Road — high-tier forest variants!
  return rng.pick([
    "ironback_boar",
    "blightcap_shroom",
    "nightfang_widow",
    "blackfang_wolf",
    "silverback_grizzly",
    "bog_slime",
    "wolf",
    "spider",
    "bear",
    "skeleton",
    "human",
  ] as const);
}

/**
 * Generate a deterministic, pure `1280×2048` `ChunkPlan` for `(runSeed, chunkIndex, branchId, branchKind, entryX)`.
 */
export function generateChunkPlan(opts: {
  runSeed: number;
  chunkIndex: number;
  branchId?: string;
  branchKind?: BranchKind;
  entryX?: number;
  unchosenForkExits?: readonly number[];
  biomeOverride?: BiomeId | null;
  roadOriginDeadEnd?: boolean;
}): ChunkPlan {
  const { runSeed, chunkIndex } = opts;
  const branchKind: BranchKind = opts.branchKind ?? "main";
  const branchId = opts.branchId ?? (branchKind === "main" ? "main" : `${branchKind}-${chunkIndex}`);
  const southRow = PLAY_ORIGIN_ROW - chunkIndex * PLAY_CHUNK_HEIGHT;
  const northRow = southRow - PLAY_CHUNK_HEIGHT;

  const mod = BRANCH_MODIFIERS[branchKind];
  const { biome, forestShade, treeDensity } = resolveBiomeAndShade(runSeed, chunkIndex, opts.biomeOverride);
  const biomeLabel = BIOME_LABELS[biome];

  const hasCrossroads = isCrossroadsChunk(runSeed, chunkIndex);
  const earlyOverrunChunk = resolveEarlyOverrunChunk(runSeed);
  const authoredFullChunk: AuthoredFullChunk | null =
    !hasCrossroads && chunkIndex !== earlyOverrunChunk
      ? pickAuthoredFullChunk({ runSeed, chunkIndex, biome, branchKind })
      : null;

  const defaultEntryX = resolveMainTrunkBoundaryX(runSeed, chunkIndex);
  const entryX = Math.max(
    120,
    Math.min(PLAY_CHUNK_WIDTH - 120, opts.entryX ?? defaultEntryX)
  );
  const exitX = authoredFullChunk
    ? toPlayChunkX(authoredFullChunk, authoredFullChunk.exitX)
    : hasCrossroads
      ? CROSSROAD_MAIN_X
      : resolveMainTrunkBoundaryX(runSeed, chunkIndex + 1);
  const unchosenForkExits = opts.unchosenForkExits ?? [];

  const splineRng = createChunkRng(runSeed, chunkIndex, branchId, "road-spline");
  const stampRng = createChunkRng(runSeed, chunkIndex, branchId, "setpieces");
  const mobRng = createChunkRng(runSeed, chunkIndex, branchId, "encounters");
  const sceneryRng = createChunkRng(runSeed, chunkIndex, branchId, "scenery");

  const crossroads = hasCrossroads
    ? buildCrossroadsPlan(
        runSeed,
        createChunkRng(runSeed, chunkIndex, branchId, "crossroads"),
        chunkIndex,
        southRow,
        northRow
      )
    : null;

  const activeCrossroadLanes: readonly CrossroadLane[] = crossroads
    ? crossroads.options.map(o => o.lane)
    : ["main"];
  const laneTargetMap = new Map<CrossroadLane, number>();
  if (crossroads) {
    for (let i = 0; i < crossroads.options.length; i++) {
      const o = crossroads.options[i];
      laneTargetMap.set(o.lane, o.targetX);
    }
  }

  // Continuous C1 Hermite road spline on `1280px` width (road radius unchanged at ~28-34px!):
  const amp1 =
    chunkIndex <= 0
      ? splineRng.range(38, 78) * (splineRng.chance(0.5) ? 1 : -1)
      : splineRng.range(48, 102) * (splineRng.chance(0.5) ? 1 : -1);
  const amp2 = splineRng.range(18, 42) * (splineRng.chance(0.5) ? 1 : -1);
  const phase1 = splineRng.range(0, Math.PI * 2);
  const phase2 = splineRng.range(0, Math.PI * 2);
  const authoredEntryX = authoredFullChunk ? toPlayChunkX(authoredFullChunk, authoredFullChunk.entryX) : entryX;

  const splitStartRow = crossroads ? crossroads.apexRow + 110 : northRow;
  const trunkSpan = Math.max(240, southRow - splitStartRow);
  // Steep ~45° fork spread over 540 rows so diverging roads quickly sweep +/-460px off-screen!
  const forkSpreadSpan = 540;

  const evalTrunkOrCenterX = (row: number): number => {
    if (authoredFullChunk) {
      const u = clamp01((southRow - row) / PLAY_CHUNK_HEIGHT);
      if (u <= 0.18) {
        return entryX + (authoredEntryX - entryX) * smoothHermite(u / 0.18);
      }
      const wps = authoredFullChunk.roadWaypoints;
      if (wps && wps.length > 0) {
        const dNorth = southRow - row;
        let prevD = 0;
        let prevX = authoredEntryX;
        for (let i = 0; i < wps.length; i++) {
          const wpD = wps[i].dRow;
          const wpX = toPlayChunkX(authoredFullChunk, wps[i].x);
          if (dNorth <= wpD) {
            const segT = wpD > prevD ? (dNorth - prevD) / (wpD - prevD) : 0;
            return prevX + (wpX - prevX) * smoothHermite(segT);
          }
          prevD = wpD;
          prevX = wpX;
        }
        const tailT = PLAY_CHUNK_HEIGHT > prevD ? (dNorth - prevD) / (PLAY_CHUNK_HEIGHT - prevD) : 1;
        return prevX + (exitX - prevX) * smoothHermite(tailT);
      }
      const innerT = (u - 0.18) / 0.82;
      return authoredEntryX + (exitX - authoredEntryX) * smoothHermite(innerT);
    }

    if (crossroads) {
      if (row >= splitStartRow) {
        const t = clamp01((southRow - row) / trunkSpan);
        const base = entryX + (CROSSROAD_MAIN_X - entryX) * smoothHermite(Math.min(1, t / 0.72));
        const env = Math.sin(Math.PI * t);
        const wiggle = env * env * (amp1 * 0.42 * Math.sin(2 * Math.PI * t + phase1));
        return Math.max(160, Math.min(PLAY_CHUNK_WIDTH - 160, base + wiggle));
      }
      const forkSpan = Math.max(240, splitStartRow - northRow);
      const tf = clamp01((splitStartRow - row) / forkSpan);
      const envF = Math.sin(Math.PI * tf);
      return CROSSROAD_MAIN_X + envF * envF * (amp2 * 0.2 * Math.sin(2 * Math.PI * tf + phase2));
    }

    const u = clamp01((southRow - row) / PLAY_CHUNK_HEIGHT);
    // Keep Starter Haven road straight north-south across rows 3648..3156 so hand-authored Haven layouts match 1:1.
    if (chunkIndex === 0) {
      if (u <= 0.24) return entryX;
      const t = (u - 0.24) / 0.76;
      const rejoin = entryX + (exitX - entryX) * smoothHermite(t);
      const env = Math.sin(Math.PI * t);
      const wave =
        amp1 * Math.sin(2 * Math.PI * t + phase1) + amp2 * Math.sin(4 * Math.PI * t + phase2);
      return Math.max(140, Math.min(PLAY_CHUNK_WIDTH - 140, rejoin + env * env * wave));
    }
    if (chunkIndex === -1) {
      if (u >= 0.82) return exitX;
      const t = u / 0.82;
      const rejoin = entryX + (exitX - entryX) * smoothHermite(t);
      const env = Math.sin(Math.PI * t);
      const wave =
        amp1 * Math.sin(2 * Math.PI * t + phase1) + amp2 * Math.sin(4 * Math.PI * t + phase2);
      return Math.max(140, Math.min(PLAY_CHUNK_WIDTH - 140, rejoin + env * env * wave));
    }
    // Smoothly connect incoming branch/seam `entryX` to `exitX` across the wide 1280px valley.
    const isWideBranchRejoin = Math.abs(entryX - PLAY_ROAD_CENTER_X) > 220;
    const rejoinSpan = isWideBranchRejoin ? 0.58 : 1.0;
    const rejoin = entryX + (exitX - entryX) * smoothHermite(Math.min(1, u / rejoinSpan));
    const env = Math.sin(Math.PI * u);
    const env2 = env * env;
    const wave =
      amp1 * Math.sin(2 * Math.PI * u + phase1) + amp2 * Math.sin(4 * Math.PI * u + phase2);
    return Math.max(140, Math.min(PLAY_CHUNK_WIDTH - 140, rejoin + env2 * wave));
  };

  const evalLaneX = (lane: CrossroadLane, row: number): number => {
    if (!crossroads || row >= splitStartRow) {
      return evalTrunkOrCenterX(row);
    }
    const resolvedLane = laneTargetMap.has(lane) ? lane : crossroads.defaultLane;
    if (resolvedLane === "main") {
      return evalTrunkOrCenterX(row);
    }
    const targetX =
      laneTargetMap.get(resolvedLane) ??
      (resolvedLane === "left" ? CROSSROAD_WIDE_LEFT_X : CROSSROAD_WIDE_RIGHT_X);
    const tFork = clamp01((splitStartRow - row) / forkSpreadSpan);
    // Quick, bold outward sweep (`tFork` smoothHermite reaches full 460px spread 450+ rows before northRow!)
    const h = smoothHermite(tFork);
    const trunkAtSplit = evalTrunkOrCenterX(splitStartRow);
    return trunkAtSplit + (targetX - trunkAtSplit) * h;
  };

  const evalRoadX = (row: number): number => {
    if (crossroads && row < splitStartRow) {
      return evalLaneX(crossroads.defaultLane, row);
    }
    return evalTrunkOrCenterX(row);
  };

  const evalForkXs = (row: number): readonly number[] => {
    if (opts.roadOriginDeadEnd && evalPathRadius(row) <= 1) {
      return [];
    }
    if (!crossroads || row > splitStartRow) {
      return [evalRoadX(row)];
    }
    if (activeCrossroadLanes.length === 2) {
      return [
        evalLaneX(activeCrossroadLanes[0], row),
        evalLaneX(activeCrossroadLanes[1], row),
      ];
    }
    return [evalLaneX("left", row), evalLaneX("main", row), evalLaneX("right", row)];
  };

  // Global seed-locked path radius wave keeps road width unchanged (~28-34px radius) with zero seam jump.
  const radPhaseA = ((runSeed & 0xff) / 255) * Math.PI * 2;
  const radPhaseB = (((runSeed >>> 8) & 0xff) / 255) * Math.PI * 2;
  let narrowPassCenterRow: number | null = null;

  const evalPathRadius = (row: number): number => {
    if (opts.roadOriginDeadEnd) {
      if (chunkIndex < 0 || row >= 3394) return 0;
    }
    let rad =
      30 +
      4.2 * Math.sin(row / 127 + radPhaseA) +
      2.4 * Math.sin(row / 57 + radPhaseB) +
      1.4 * Math.sin(row / 23);
    if (crossroads) {
      const dApex = Math.abs(row - crossroads.apexRow);
      if (dApex < 200) {
        const w = 1 - dApex / 200;
        rad += 6 * (w * w * (3 - 2 * w));
      }
    }
    if (narrowPassCenterRow !== null) {
      const dPass = Math.abs(row - narrowPassCenterRow);
      if (dPass < 150) {
        const w = 1 - dPass / 150;
        rad -= 4.5 * (w * w * (3 - 2 * w));
      }
    }
    const clamped = Math.max(23, Math.min(39, Math.round(rad)));
    if (opts.roadOriginDeadEnd && chunkIndex === 0 && row > 3326) {
      return Math.round(clamped * smoothHermite((3394 - row) / 68));
    }
    return clamped;
  };

  // Smoothly continue & taper any unchosen Crossroad exits across the southern 360 rows of `[Ahead]`
  // so no road EVER visibly cuts off at a chunk boundary even under manual panning.
  const evalStubRoads = (row: number): readonly GroundStubRoadSpan[] => {
    if (unchosenForkExits.length === 0) return [];
    const distNorth = southRow - row;
    if (distNorth < 0 || distNorth > 360) return [];
    const t = distNorth / 360;
    const h = smoothHermite(t);
    const baseR = Math.round(evalPathRadius(row) * 0.9 * (1 - h * 0.85));
    if (baseR < 6) return [];
    const out: GroundStubRoadSpan[] = [];
    for (let i = 0; i < unchosenForkExits.length; i++) {
      const sx = unchosenForkExits[i];
      const awayDir = sx < CROSSROAD_MAIN_X - 40 ? -1 : sx > CROSSROAD_MAIN_X + 40 ? 1 : entryX < CROSSROAD_MAIN_X ? 1 : -1;
      out.push({
        x: sx + awayDir * h * 170,
        radius: baseR,
      });
    }
    return out;
  };

  const acc: StampAccumulator = {
    placements: [],
    dirtMasks: [],
    clearings: [],
    camps: [],
    encounters: [],
    groundDrops: [],
  };

  if (chunkIndex < 0) {
    scatterBiomeScenery({
      acc,
      rng: sceneryRng,
      biome: "grasslands",
      forestShade: 0,
      treeDensity: 0.02,
      southRow,
      northRow,
      evalForkXs,
      evalPathRadius,
    });
    return {
      chunkIndex,
      runSeed,
      branchId,
      branchKind,
      branchLabel: mod.label,
      epbMult: mod.epbMult,
      rareMult: mod.rareMult,
      biome: "grasslands",
      biomeLabel: BIOME_LABELS.grasslands,
      forestShade: 0,
      treeDensity: 0.02,
      pacing: "release",
      southRow,
      northRow,
      entryX,
      exitX,
      placements: acc.placements,
      dirtMasks: acc.dirtMasks,
      camps: [],
      encounters: [],
      groundDrops: [],
      weirdEvent: null,
      crossroads: null,
      evalRoadX,
      evalPathRadius,
      evalForkXs,
      evalLaneX,
      evalStubRoads,
    };
  }

  const weirdEventId = authoredFullChunk ? null : resolveChunkWeirdEventId(runSeed, chunkIndex, branchKind);
  let pacing: ChunkPlan["pacing"];
  if (chunkIndex === 0) {
    pacing = "onboarding";
  } else if (hasCrossroads) {
    pacing = "crossroads";
  } else if (weirdEventId !== null) {
    pacing = "curiosity";
  } else if (branchKind === "safe" || (branchKind !== "elite" && stampRng.chance(chunkIndex % 2 === 0 ? 0.55 : 0.25))) {
    pacing = "release";
  } else {
    pacing = "tension";
  }

  let weirdEvent: WeirdEventPlan | null = null;

  // --- Set-Piece Stamping, Hand-Painted Locations & Guaranteed Camp Pity Floor (<= 2 chunks) ---
  if (authoredFullChunk) {
    stampAuthoredFullChunk(acc, authoredFullChunk, chunkIndex, southRow, mod.epbMult);
  } else if (chunkIndex === 0) {
    acc.clearings.push({ x: evalRoadX(3390), row: 3390, rx: 105, ry: 145 });
    const havenRow = 3352;
    const campSide: -1 | 1 = stampRng.chance(0.5) ? 1 : -1;
    stampStarterHaven(acc, stampRng, evalRoadX(havenRow), havenRow, campSide, Boolean(opts.roadOriginDeadEnd));

    const midCampRow = southRow - stampRng.int(920, 1280);
    stampRoadsideCamp(acc, stampRng, evalRoadX(midCampRow), midCampRow, (-campSide) as -1 | 1, true, false, biome, "medium");

    // Blend 1-2 seeded hand-painted or procedural roadside vignettes so every new Bot's opening road feels distinct.
    tryStampAuthoredArea({
      acc,
      rng: stampRng,
      biome,
      chunkIndex,
      southRow: southRow - 480,
      northRow,
      evalRoadX,
      epbMult: mod.epbMult,
      allowCampStamps: false,
    });
    const lmRow = southRow - stampRng.int(1480, 1820);
    if (!isInsideClearing(acc.clearings, evalRoadX(lmRow), lmRow, 95)) {
      stampProceduralRoadsideLandmark(
        acc,
        stampRng,
        evalRoadX(lmRow),
        lmRow,
        stampRng.chance(0.5) ? -1 : 1,
        biome
      );
    }
  } else if (chunkIndex === earlyOverrunChunk) {
    const overrunRow = southRow - stampRng.int(520, 1420);
    const overrunSide: -1 | 1 = stampRng.chance(0.5) ? -1 : 1;
    stampBanditOverrunCamp(
      acc,
      stampRng,
      chunkIndex,
      evalRoadX(overrunRow),
      overrunRow,
      overrunSide,
      mod.epbMult
    );
    if (stampRng.chance(0.75)) {
      tryStampAuthoredArea({
        acc,
        rng: stampRng,
        biome,
        chunkIndex,
        southRow,
        northRow,
        evalRoadX,
        epbMult: mod.epbMult,
        allowCampStamps: false,
      });
    }
  } else if (crossroads) {
    if ((branchKind === "safe" && stampRng.chance(0.45)) || stampRng.chance(0.18)) {
      const southCampRow = southRow - stampRng.int(210, 300);
      const side: -1 | 1 = stampRng.chance(0.5) ? -1 : 1;
      const startLit = branchKind === "safe" || stampRng.chance(0.68);
      stampRoadsideCamp(
        acc,
        stampRng,
        evalRoadX(southCampRow),
        southCampRow,
        side,
        startLit,
        branchKind === "safe",
        biome,
        branchKind === "safe" ? "large" : undefined
      );
    }
    stampCrossroadsPlaza(
      acc,
      stampRng,
      crossroads.apexRow,
      activeCrossroadLanes,
      evalRoadX,
      evalLaneX,
      evalPathRadius,
      crossroads.options
    );
  } else {
    if (weirdEventId !== null) {
      const eventRow = southRow - stampRng.int(640, 1380);
      const eventSide: -1 | 1 = stampRng.chance(0.5) ? -1 : 1;
      weirdEvent = stampWeirdEvent(
        acc,
        stampRng,
        weirdEventId,
        chunkIndex,
        evalRoadX(eventRow),
        eventRow,
        eventSide,
        mod.epbMult,
        biome
      );
    }

    const alreadyHasCamp = acc.camps.length > 0;
    const requiresPityCamp = chunkIndex >= 3 && chunkIndex % 3 === 0;
    const roadsideCampRoll = branchKind === "safe" ? stampRng.chance(0.3) : stampRng.chance(0.12);
    if (!alreadyHasCamp && (requiresPityCamp || roadsideCampRoll)) {
      const campRow =
        weirdEvent !== null
          ? southRow - (weirdEvent.centerRow < southRow - 1024 ? stampRng.int(340, 520) : stampRng.int(1480, 1690))
          : southRow - stampRng.int(460, 1520);
      const campSide: -1 | 1 = stampRng.chance(0.5) ? 1 : -1;
      const canRollOverrun =
        !requiresPityCamp &&
        weirdEvent === null &&
        chunkIndex >= 4 &&
        (pacing === "tension" || branchKind === "elite") &&
        stampRng.chance(0.36);
      if (canRollOverrun) {
        stampBanditOverrunCamp(
          acc,
          stampRng,
          chunkIndex,
          evalRoadX(campRow),
          campRow,
          campSide,
          mod.epbMult
        );
      } else {
        const startLit =
          branchKind === "safe" || pacing === "release" ? true : stampRng.chance(0.62);
        // Forge Camp pity: guarantee at least every 2nd pity camp (chunk 6, 12, ...) or Safe road hub is a Large Forge Camp.
        const forceForgeTier =
          (requiresPityCamp && chunkIndex % 6 === 0) || (branchKind === "safe" && stampRng.chance(0.6))
            ? ("large" as const)
            : undefined;
        stampRoadsideCamp(
          acc,
          stampRng,
          evalRoadX(campRow),
          campRow,
          campSide,
          startLit,
          branchKind === "safe",
          biome,
          forceForgeTier
        );
      }
    }

    if ((pacing === "tension" || branchKind === "elite") && chunkIndex >= 3) {
      const candidateRows = stampRng.shuffle([southRow - 520, southRow - 1040, southRow - 1540]);
      for (let i = 0; i < candidateRows.length; i++) {
        const pr = candidateRows[i];
        if (!isInsideClearing(acc.clearings, evalRoadX(pr), pr, 125)) {
          narrowPassCenterRow = pr;
          stampNarrowAmbushPass(acc, stampRng, evalRoadX, evalPathRadius, pr, biome);
          break;
        }
      }
    }

    // Improvised Trail Gate archway on biome border entries, Warlord's Pass toll roads, or occasional Wild Detours.
    if (chunkIndex >= 1) {
      const prevBiome = resolveBiomeAndShade(runSeed, chunkIndex - 1, opts.biomeOverride).biome;
      const isBiomeEntry =
        biome !== prevBiome &&
        (biome === "woodland" ||
          biome === "forest" ||
          biome === "desert" ||
          biome === "snow" ||
          biome === "undead");
      const gateStyle: "biome" | "elite" | "mystery" | null =
        isBiomeEntry
          ? "biome"
          : branchKind === "elite" && stampRng.chance(0.68)
            ? "elite"
            : branchKind === "mystery" && stampRng.chance(0.45)
              ? "mystery"
              : null;
      if (gateStyle) {
        const gateRow = southRow - stampRng.int(220, 360);
        const gx = evalRoadX(gateRow);
        if (!isInsideClearing(acc.clearings, gx, gateRow, 90)) {
          stampTrailGate(acc, stampRng, gx, gateRow, evalPathRadius(gateRow), gateStyle);
        }
      }
    }

    // Hidden off-road camps (no road turnout, discovery chest + supplies) reward exploring the 2x-wide wilderness (3x rarer).
    if (chunkIndex >= 2 && !crossroads && acc.camps.length === 0 && stampRng.chance(0.15)) {
      const hidRow = southRow - stampRng.int(420, 1620);
      const hidSide: -1 | 1 = stampRng.chance(0.5) ? 1 : -1;
      stampHiddenOffroadCamp(acc, stampRng, evalRoadX(hidRow), hidRow, hidSide, biome);
    }

    // Semi-procedural mix: blend hand-painted roadside area stamps & procedural micro-landmarks!
    if (stampRng.chance(0.58)) {
      tryStampAuthoredArea({
        acc,
        rng: stampRng,
        biome,
        chunkIndex,
        southRow,
        northRow,
        evalRoadX,
        epbMult: mod.epbMult,
        allowCampStamps: false,
      });
    } else if (stampRng.chance(0.65)) {
      const lmRow = southRow - stampRng.int(340, 1700);
      if (!isInsideClearing(acc.clearings, evalRoadX(lmRow), lmRow, 95)) {
        stampProceduralRoadsideLandmark(
          acc,
          stampRng,
          evalRoadX(lmRow),
          lmRow,
          stampRng.chance(0.5) ? -1 : 1,
          biome
        );
      }
    }
  }

  // --- Road Encounter Scheduling (100% seeded per Bot from Chunk 0 onward) ---
  if (!authoredFullChunk && chunkIndex === 0) {
    const c0Count = mobRng.int(3, 4);
    const c0Pool: readonly MobKind[] = ["chicken", "pig", "slime", "cow", "chicken", "pig"];
    const usableStart = southRow - 470; // keep Starter Haven camp + shrine calm
    const usableEnd = northRow + 170;
    const bandH = (usableStart - usableEnd) / c0Count;

    for (let i = 0; i < c0Count; i++) {
      const bandTop = usableStart - i * bandH;
      let pickedRow: number | null = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        const cand = Math.round(bandTop - mobRng.range(0.14, 0.86) * bandH);
        let clearOfCamp = true;
        for (let c = 0; c < acc.camps.length; c++) {
          if (Math.abs(cand - acc.camps[c].row) < 230) {
            clearOfCamp = false;
            break;
          }
        }
        if (clearOfCamp) {
          pickedRow = cand;
          break;
        }
      }
      if (pickedRow === null) continue;
      const kind: MobKind = i === 0 ? mobRng.pick(["chicken", "pig", "slime"] as const) : mobRng.pick(c0Pool);
      const dx = Math.round(mobRng.range(-26, 26));
      acc.encounters.push({
        id: `c0-onboard-${i}`,
        kind,
        x: Math.max(64, Math.min(PLAY_CHUNK_WIDTH - 64, Math.round(evalRoadX(pickedRow) + dx))),
        row: pickedRow,
        epbMult: +mobRng.range(0.72, 0.84).toFixed(2),
        forceSingle: true,
        forceShortSparse: true,
      });
    }
  } else if (!authoredFullChunk) {
    const isEarlyGrasslands = chunkIndex <= 6;
    const depthBonus = Math.min(2, Math.floor(Math.max(0, chunkIndex - 10) / 8));
    let targetRoadEncounters: number;
    if (chunkIndex <= 2) {
      targetRoadEncounters = 3;
    } else if (hasCrossroads) {
      targetRoadEncounters = 3;
    } else if (branchKind === "safe" || pacing === "release") {
      targetRoadEncounters = mobRng.int(3, 4);
    } else if (branchKind === "elite") {
      targetRoadEncounters = mobRng.int(4, 6) + Math.min(1, depthBonus);
    } else if (pacing === "curiosity") {
      targetRoadEncounters = mobRng.int(3, 4);
    } else {
      targetRoadEncounters = mobRng.int(3, 5) + depthBonus;
    }

    const isSafeEncounterRow = (r: number): boolean => {
      if (r > southRow - 150 || r < northRow + 150) return false;
      for (let i = 0; i < acc.camps.length; i++) {
        const minGap = acc.camps[i].isOverrun ? 220 : 240;
        if (Math.abs(r - acc.camps[i].row) < minGap) return false;
      }
      if (weirdEvent && Math.abs(r - weirdEvent.centerRow) < 225) return false;
      if (crossroads && Math.abs(r - crossroads.apexRow) < 190) return false;
      return true;
    };

    const usableSpan = PLAY_CHUNK_HEIGHT - 320;
    const bandHeight = usableSpan / Math.max(1, targetRoadEncounters);
    const earlyEpbDamp = chunkIndex <= 2 ? 0.78 : chunkIndex <= 5 ? 0.88 : 1.0;

    for (let i = 0; i < targetRoadEncounters; i++) {
      const bandTop = southRow - 160 - i * bandHeight;
      let pickedRow: number | null = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = Math.round(bandTop - mobRng.range(0.15, 0.85) * bandHeight);
        if (isSafeEncounterRow(candidate)) {
          pickedRow = candidate;
          break;
        }
      }
      if (pickedRow === null) continue;

      const lanes = evalForkXs(pickedRow);
      const laneX = lanes[i % lanes.length];
      const spawnX = Math.max(
        64,
        Math.min(PLAY_CHUNK_WIDTH - 64, Math.round(laneX + mobRng.range(-24, 24)))
      );
      const kind = pickEncounterKindForBiome(mobRng, biome, chunkIndex, branchKind);

      acc.encounters.push({
        id: `c${chunkIndex}-enc-${i}`,
        kind,
        x: spawnX,
        row: pickedRow,
        epbMult: +(mod.epbMult * earlyEpbDamp).toFixed(2),
        forceSingle: chunkIndex <= 4 ? true : undefined,
        forceShortSparse: isEarlyGrasslands ? true : undefined,
      });
    }
  }

  // --- Biome Scenery & Gatherables Scatter ---
  if (!authoredFullChunk || authoredFullChunk.fillOuterMarginsWithBiomeScatter !== false) {
    scatterBiomeScenery({
      acc,
      rng: sceneryRng,
      biome,
      forestShade,
      treeDensity,
      southRow,
      northRow,
      evalForkXs,
      evalPathRadius,
      extraGatherables: chunkIndex === 0 || branchKind === "safe",
    });
  }

  return {
    chunkIndex,
    runSeed,
    branchId,
    branchKind,
    branchLabel: mod.label,
    epbMult: mod.epbMult,
    rareMult: mod.rareMult,
    biome,
    biomeLabel,
    forestShade,
    treeDensity,
    pacing,
    southRow,
    northRow,
    entryX,
    exitX,
    placements: acc.placements,
    dirtMasks: acc.dirtMasks,
    camps: acc.camps,
    encounters: acc.encounters,
    groundDrops: acc.groundDrops,
    weirdEvent,
    crossroads,
    authoredChunkId: authoredFullChunk?.id,
    evalRoadX,
    evalPathRadius,
    evalForkXs,
    evalLaneX,
    evalStubRoads,
  };
}
