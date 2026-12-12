import { EDITOR_CHUNK_WIDTH, PLAY_CHUNK_HEIGHT, PLAY_CHUNK_WIDTH } from "../ground";
import { type SeededRng, createRng, hashSeed } from "../rng";
import type { MobKind } from "./creatures";
import {
  type BiomeId,
  type BranchKind,
  type DirtPatchMask,
  type PlacementTuple,
  type PrefabCampSpec,
  type PrefabEncounterSpec,
  type StampAccumulator,
  isInsideClearing,
  placeAuthoredProp,
} from "./prefabs";

/**
 * Hand-painted location area stamp (`?editor`-compatible `[id, x, row, sx?, sy?]` tuples).
 * Paste raw tuples around `(anchorX, anchorRow)` from `placements.json`; the procedural Director
 * translates them beside the live road, optionally mirrors X, and registers footprints so
 * surrounding procedural grass/tree scatter blends cleanly without overlapping a single prop.
 */
export interface AuthoredAreaStamp {
  readonly id: string;
  readonly name: string;
  readonly biomes: readonly BiomeId[];
  readonly minChunk?: number;
  readonly weight?: number;
  readonly anchorX: number;
  readonly anchorRow: number;
  readonly clearingRx: number;
  readonly clearingRy: number;
  /** Distance from active road centerline to stamp anchor (`px`). */
  readonly roadOffsetMin?: number;
  readonly roadOffsetMax?: number;
  /** If true, horizontally mirrors `(x - anchorX)` when placed on the opposite side of the road. */
  readonly allowMirror?: boolean;
  /** Which side `(tupleX - anchorX)` originally faced away from road (`1` = right of road, `-1` = left). */
  readonly authoredSide?: -1 | 1;
  readonly placements: readonly PlacementTuple[];
  readonly dirtMasks?: readonly { dx: number; dRow: number; rx: number; ry: number }[];
  readonly camps?: readonly {
    dx: number;
    dRow: number;
    startLit: boolean;
    burnSec: number;
    isOverrun?: boolean;
  }[];
  readonly encounters?: readonly {
    kind: MobKind;
    dx: number;
    dRow: number;
    epbMult?: number;
    forceSingle?: boolean;
    customTitle?: string;
    forceLeader?: boolean;
  }[];
}

/**
 * Entire hand-painted `2048`-row chunk (`?editor` `640px` or `1280px` play coordinates).
 * When matched by the Seeded Director, incoming & outgoing `C1` roads spline seamlessly into
 * `(entryX, exitX)` (and optional interior `roadWaypoints`).
 */
export interface AuthoredFullChunk {
  readonly id: string;
  readonly name: string;
  readonly revealTitle?: string;
  readonly biomes: readonly BiomeId[];
  readonly branchKinds?: readonly BranchKind[];
  readonly minChunk?: number;
  readonly weight?: number;
  /** `640` if painted in `?editor` (auto-centered `+320px` onto `1280px` chunks), or `1280`. */
  readonly sourceWidth?: 640 | 1280;
  /** Southernmost row of the painted `2048`-row window in `?editor` (e.g. `3648` or `2048`). */
  readonly sourceSouthRow: number;
  /** Road X at `sourceSouthRow` and `sourceSouthRow - 2048` (in `sourceWidth` coordinates). */
  readonly entryX: number;
  readonly exitX: number;
  /** Optional interior road waypoints (`dRow` = `0..2048` north of `sourceSouthRow`, `x` in `sourceWidth` coords). */
  readonly roadWaypoints?: readonly { dRow: number; x: number }[];
  /** If true (default), procedural biome scatter fills empty outer margins outside `clearingPad` of authored props. */
  readonly fillOuterMarginsWithBiomeScatter?: boolean;
  readonly placements: readonly PlacementTuple[];
  readonly dirtMasks?: readonly DirtPatchMask[];
  readonly camps?: readonly PrefabCampSpec[];
  readonly encounters?: readonly Omit<PrefabEncounterSpec, "id">[];
}

/**
 * Helper to slice a rectangular box out of `?editor` `placements.json` tuples at runtime or build time
 * into a ready-to-use `AuthoredAreaStamp`.
 */
export function extractEditorRegionAsStamp(opts: {
  id: string;
  name: string;
  biomes: readonly BiomeId[];
  sourceTuples: readonly PlacementTuple[];
  minX: number;
  maxX: number;
  minRow: number;
  maxRow: number;
  authoredSide?: -1 | 1;
}): AuthoredAreaStamp {
  const anchorX = Math.round((opts.minX + opts.maxX) * 0.5);
  const anchorRow = Math.round((opts.minRow + opts.maxRow) * 0.5);
  const picked = opts.sourceTuples.filter(
    t => t[1] >= opts.minX && t[1] <= opts.maxX && t[2] >= opts.minRow && t[2] <= opts.maxRow
  );
  return {
    id: opts.id,
    name: opts.name,
    biomes: opts.biomes,
    anchorX,
    anchorRow,
    clearingRx: Math.max(56, Math.round((opts.maxX - opts.minX) * 0.55) + 18),
    clearingRy: Math.max(52, Math.round((opts.maxRow - opts.minRow) * 0.55) + 16),
    authoredSide: opts.authoredSide ?? 1,
    allowMirror: true,
    placements: picked,
  };
}

/**
 * Registry of hand-painted roadside locations blended semi-procedurally alongside procedural road chunks.
 * Add new `?editor`-painted vignettes here; every entry uses native `[id, x, row, sx?, sy?]` tuples.
 */
export const AUTHORED_AREA_STAMPS: readonly AuthoredAreaStamp[] = [
  {
    id: "sunlit_boulder_glade",
    name: "Sunlit Boulder Glade",
    biomes: ["grasslands", "meadow", "woodland"],
    weight: 1.0,
    anchorX: 505,
    anchorRow: 2485,
    clearingRx: 96,
    clearingRy: 84,
    roadOffsetMin: 118,
    roadOffsetMax: 175,
    authoredSide: 1,
    allowMirror: true,
    placements: [
      ["85be2807-22ba-40fd-a90e-bb63859b1310", 463, 2493],
      ["4e804414-5d54-4937-bcaf-c028befefa17", 467, 2459],
      ["78d4848e-1196-45e9-898d-336b3a1c23a4", 487, 2483],
      ["0d0d9c2a-6363-4dff-b3f4-55c8d145c71b", 512, 2519],
      ["128d9a09-3d99-4024-9d10-a1f18e9946f4", 512, 2464],
      ["db6e5f21-94d6-4a6e-a44a-04c573b9a9cf", 514, 2479],
      ["97843c4f-fd96-4d0f-920e-32cdd3285fb5", 519, 2493],
      ["e952ecff-b71c-4379-ad46-338650d34c55", 493, 2455],
      ["d23c9794-f4e1-4900-99a9-dd1bd0798c04", 508, 2448],
      ["b15092dc-43a8-4c48-b467-49c7d8754879", 495, 2514],
      ["fdea5413-00bc-47b4-8cd9-9dfbe559e0fc", 551, 2512],
    ],
  },
  {
    id: "shepherds_split_fence",
    name: "Shepherd's Split-Rail Fence",
    biomes: ["grasslands", "meadow"],
    weight: 1.0,
    anchorX: 215,
    anchorRow: 2325,
    clearingRx: 94,
    clearingRy: 86,
    roadOffsetMin: 112,
    roadOffsetMax: 164,
    authoredSide: -1,
    allowMirror: false,
    placements: [
      ["fa19c0f3-7a87-44c0-850e-cb0b46849d1d-north-east", 212, 2306],
      ["fa19c0f3-7a87-44c0-850e-cb0b46849d1d-north-east", 225, 2344],
      ["af7c42f6-3202-43d9-8e34-1d43ed279107", 237, 2300],
      ["e62d62dc-a213-4da9-bfdd-c5c031fa3685", 199, 2328],
      ["8de10f03-356d-4d26-a7a8-ca1c9f9159cb", 161, 2347],
      ["9a94b0c9-c0f1-491c-b75a-c259647c8a88", 175, 2323],
      ["1344d0a6-3a8b-451e-81ed-0d195e76202d", 172, 2338],
      ["e952ecff-b71c-4379-ad46-338650d34c55", 204, 2366],
    ],
  },
  {
    id: "mossy_woodcutter_rest",
    name: "Mossy Woodcutter's Rest",
    biomes: ["meadow", "woodland", "forest"],
    minChunk: 2,
    weight: 1.0,
    anchorX: 500,
    anchorRow: 2635,
    clearingRx: 98,
    clearingRy: 84,
    roadOffsetMin: 118,
    roadOffsetMax: 170,
    authoredSide: 1,
    allowMirror: true,
    dirtMasks: [{ dx: 12, dRow: 8, rx: 44, ry: 34 }],
    placements: [
      ["e5f6499f-6b20-4263-bc34-6dd09b100b69", 548, 2646],
      ["e5f6499f-6b20-4263-bc34-6dd09b100b69", 504, 2626],
      ["e5f6499f-6b20-4263-bc34-6dd09b100b69", 502, 2663],
      ["ccb31212-e0e1-4d38-9c7c-a4799343c2d9", 478, 2625],
      ["9cf99bf6-3da6-4bda-b28d-715069acc259", 456, 2625],
      ["78d4848e-1196-45e9-898d-336b3a1c23a4", 491, 2599],
      ["0d0d9c2a-6363-4dff-b3f4-55c8d145c71b", 501, 2577],
      ["fdea5413-00bc-47b4-8cd9-9dfbe559e0fc", 503, 2705],
    ],
  },
];

/**
 * Registry of full `2048`-row hand-painted chunks (`?editor` `[id, x, row, sx?, sy?]` exports).
 * Drop complete hand-painted chunks here anytime; the Seeded Director schedules them without repeats
 * per Bot run and splines the incoming/outgoing road smoothly through `(entryX, exitX)`.
 */
export const AUTHORED_FULL_CHUNKS: readonly AuthoredFullChunk[] = [];

/** Pick a non-repeating `AuthoredFullChunk` for `(runSeed, chunkIndex, biome, branchKind)` if available. */
export function pickAuthoredFullChunk(opts: {
  runSeed: number;
  chunkIndex: number;
  biome: BiomeId;
  branchKind: BranchKind;
}): AuthoredFullChunk | null {
  if (AUTHORED_FULL_CHUNKS.length === 0 || opts.chunkIndex <= 0) return null;
  const eligible = AUTHORED_FULL_CHUNKS.filter(c => {
    if (c.minChunk !== undefined && opts.chunkIndex < c.minChunk) return false;
    if (!c.biomes.includes(opts.biome)) return false;
    if (c.branchKinds && !c.branchKinds.includes(opts.branchKind)) return false;
    return true;
  });
  if (eligible.length === 0) return null;

  const rollRng = createRng(hashSeed(opts.runSeed, "authored-full-chunk-roll", opts.chunkIndex));
  if (!rollRng.chance(0.28)) return null;

  const bagPerm = createRng(hashSeed(opts.runSeed, "authored-full-chunk-bag")).shuffle(eligible);
  return bagPerm[opts.chunkIndex % bagPerm.length];
}

/** Convert an `AuthoredFullChunk`'s X coordinate into `1280px` gameplay chunk space. */
export function toPlayChunkX(authored: AuthoredFullChunk, rawX: number): number {
  const offset = (authored.sourceWidth ?? EDITOR_CHUNK_WIDTH) === 640 ? (PLAY_CHUNK_WIDTH - 640) * 0.5 : 0;
  return Math.max(24, Math.min(PLAY_CHUNK_WIDTH - 24, Math.round(rawX + offset)));
}

/** Stamp an entire `AuthoredFullChunk` into `acc` for `[northRow, southRow]`. */
export function stampAuthoredFullChunk(
  acc: StampAccumulator,
  authored: AuthoredFullChunk,
  chunkIndex: number,
  southRow: number,
  epbMult: number
): void {
  const northRow = southRow - PLAY_CHUNK_HEIGHT;
  const mapRow = (srcRow: number) => southRow - (authored.sourceSouthRow - srcRow);

  if (authored.dirtMasks) {
    for (let i = 0; i < authored.dirtMasks.length; i++) {
      const m = authored.dirtMasks[i];
      const wr = mapRow(m.row);
      if (wr <= southRow + 32 && wr >= northRow - 32) {
        acc.dirtMasks.push({ x: toPlayChunkX(authored, m.x), row: wr, rx: m.rx, ry: m.ry });
      }
    }
  }

  for (let i = 0; i < authored.placements.length; i++) {
    const t = authored.placements[i];
    const wx = toPlayChunkX(authored, t[1]);
    const wr = mapRow(t[2]);
    if (wr > southRow || wr < northRow) continue;
    if (placeAuthoredProp(acc, t[0], wx, wr, t[3], t[4], true)) {
      acc.clearings.push({ x: wx, row: wr, rx: 46, ry: 38 });
    }
  }

  if (authored.camps) {
    for (let i = 0; i < authored.camps.length; i++) {
      const c = authored.camps[i];
      const wx = toPlayChunkX(authored, c.x);
      const wr = mapRow(c.row);
      acc.camps.push({ ...c, x: wx, row: wr });
      acc.clearings.push({ x: wx, row: wr, rx: 112, ry: 96 });
    }
  }

  if (authored.encounters) {
    for (let i = 0; i < authored.encounters.length; i++) {
      const e = authored.encounters[i];
      acc.encounters.push({
        ...e,
        id: `c${chunkIndex}-authored-${authored.id}-${i}`,
        x: toPlayChunkX(authored, e.x),
        row: mapRow(e.row),
        epbMult: +((e.epbMult ?? 1) * epbMult).toFixed(2),
      });
    }
  }
}

/**
 * Try to stamp a matching hand-painted `AuthoredAreaStamp` beside the road at a safe clearing-free row.
 * Returns `true` when stamped.
 */
export function tryStampAuthoredArea(opts: {
  acc: StampAccumulator;
  rng: SeededRng;
  biome: BiomeId;
  chunkIndex: number;
  southRow: number;
  northRow: number;
  evalRoadX: (row: number) => number;
  epbMult: number;
  allowCampStamps?: boolean;
}): boolean {
  const { acc, rng, biome, chunkIndex, southRow, northRow, evalRoadX, epbMult, allowCampStamps = true } = opts;
  const eligible = AUTHORED_AREA_STAMPS.filter(
    s =>
      s.biomes.includes(biome) &&
      (s.minChunk === undefined || chunkIndex >= s.minChunk) &&
      (allowCampStamps || !s.camps || s.camps.length === 0)
  );
  if (eligible.length === 0) return false;

  let totalWeight = 0;
  for (let i = 0; i < eligible.length; i++) totalWeight += eligible[i].weight ?? 1;
  let pickRoll = rng.next() * totalWeight;
  let stamp = eligible[0];
  for (let i = 0; i < eligible.length; i++) {
    pickRoll -= eligible[i].weight ?? 1;
    if (pickRoll <= 0) {
      stamp = eligible[i];
      break;
    }
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const targetRow = Math.round(rng.range(northRow + 240, southRow - 240));
    const side: -1 | 1 = stamp.allowMirror === false ? (stamp.authoredSide ?? 1) : rng.chance(0.5) ? 1 : -1;
    const offMin = stamp.roadOffsetMin ?? 112;
    const offMax = stamp.roadOffsetMax ?? 168;
    const rawTargetX = evalRoadX(targetRow) + side * rng.range(offMin, offMax);
    const targetX = Math.max(
      stamp.clearingRx + 24,
      Math.min(PLAY_CHUNK_WIDTH - stamp.clearingRx - 24, Math.round(rawTargetX))
    );
    if (Math.abs(targetX - evalRoadX(targetRow)) < 76) continue;
    if (isInsideClearing(acc.clearings, targetX, targetRow, Math.max(stamp.clearingRx, stamp.clearingRy) * 0.65)) {
      continue;
    }

    const mirrorX = stamp.allowMirror !== false && side !== (stamp.authoredSide ?? 1) ? -1 : 1;
    acc.clearings.push({
      x: targetX,
      row: targetRow,
      rx: stamp.clearingRx,
      ry: stamp.clearingRy,
    });

    if (stamp.dirtMasks) {
      for (let i = 0; i < stamp.dirtMasks.length; i++) {
        const m = stamp.dirtMasks[i];
        acc.dirtMasks.push({
          x: Math.round(targetX + m.dx * mirrorX),
          row: Math.round(targetRow + m.dRow),
          rx: m.rx,
          ry: m.ry,
        });
      }
    }

    for (let i = 0; i < stamp.placements.length; i++) {
      const t = stamp.placements[i];
      const dx = (t[1] - stamp.anchorX) * mirrorX;
      const dRow = t[2] - stamp.anchorRow;
      placeAuthoredProp(acc, t[0], targetX + dx, targetRow + dRow, t[3], t[4], true);
    }

    if (stamp.camps) {
      for (let i = 0; i < stamp.camps.length; i++) {
        const c = stamp.camps[i];
        acc.camps.push({
          x: Math.round(targetX + c.dx * mirrorX),
          row: Math.round(targetRow + c.dRow),
          startLit: c.startLit,
          burnSec: c.burnSec,
          isOverrun: c.isOverrun,
        });
      }
    }

    if (stamp.encounters) {
      for (let i = 0; i < stamp.encounters.length; i++) {
        const e = stamp.encounters[i];
        acc.encounters.push({
          id: `c${chunkIndex}-astamp-${stamp.id}-${i}`,
          kind: e.kind,
          x: Math.round(targetX + e.dx * mirrorX),
          row: Math.round(targetRow + e.dRow),
          epbMult: +((e.epbMult ?? 1) * epbMult).toFixed(2),
          forceSingle: e.forceSingle,
          customTitle: e.customTitle,
          forceLeader: e.forceLeader,
        });
      }
    }
    return true;
  }
  return false;
}
