import woodland from "../../woodland.json";
import {
  type GroundPondMask,
  type GroundRiverSpec,
  PLAY_CHUNK_WIDTH,
  PLAY_ROAD_CENTER_X,
  evalRiverCenterRow,
} from "../ground";
import additions from "../library.json";
import type { SeededRng } from "../rng";
import { type MobKind, baseSpecies, isFarmAnimalKind } from "./creatures";
import starterHavenJson from "./starter-haven.json";

export type BiomeId = "grasslands" | "meadow" | "woodland" | "forest" | "desert" | "snow" | "undead";

export const BIOME_LABELS: Record<BiomeId, string> = {
  grasslands: "Grasslands",
  meadow: "Meadow",
  woodland: "Woodland",
  forest: "Deep Forest",
  desert: "Sunscorched Desert",
  snow: "Frostbound Pass",
  undead: "Cursed Deadwood",
};

export type WeirdEventId =
  | "bandit_vs_bear"
  | "abandoned_warm_camp"
  | "coin_trail_ambush"
  | "sieged_trader"
  | "eccentric_duelist"
  | "bandit_fake_camp"
  | "bandit_roadblock_trap";

export const ALL_WEIRD_EVENTS: readonly WeirdEventId[] = [
  "bandit_vs_bear",
  "abandoned_warm_camp",
  "coin_trail_ambush",
  "sieged_trader",
  "eccentric_duelist",
  "bandit_fake_camp",
  "bandit_roadblock_trap",
] as const;

export const WEIRD_EVENT_TITLES: Record<WeirdEventId, string> = {
  bandit_vs_bear: "Bandit vs. Bear Brawl",
  abandoned_warm_camp: "Abandoned Warm Camp",
  coin_trail_ambush: "Glittering Coin Trail",
  sieged_trader: "Besieged Caravan",
  eccentric_duelist: "Roadside Duel Ring",
  bandit_fake_camp: "Decoy Traveler Camp",
  bandit_roadblock_trap: "Spiked Highway Toll-Trap",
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

export type CampTier = "small" | "medium" | "large";

export interface PrefabCampSpec {
  x: number;
  row: number;
  startLit: boolean;
  burnSec: number;
  rx?: number;
  ry?: number;
  zoneX?: number;
  zoneRow?: number;
  northBoundRow?: number;
  campTier?: CampTier;
  hasForge?: boolean;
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
  minCountOverride?: number;
  maxCountOverride?: number;
  forceShortSparse?: boolean;
  isOverrunGarrison?: boolean;
  brawlFaction?: "bandit" | "wildlife";
  isAmbushHidden?: boolean;
  ambushTriggerX?: number;
  ambushTriggerRow?: number;
  ambushSnare?: boolean;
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
  /** Disables ranged tap/swipe pickup so the Bot must step close (used by ambush bait chests). */
  requireClosePickup?: boolean;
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
  ponds: GroundPondMask[];
  river: GroundRiverSpec | null;
  footprintGrid?: Map<number, PlacedFootprint[]>;
}

interface RawCatalogProp {
  id: string;
  kind: string;
  family: string;
  size: number;
  width?: number;
  height?: number;
  abandoned?: boolean;
  biome?: string;
  noAmbient?: boolean;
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

const isTemperateProp = (p: RawCatalogProp) => !p.biome;

const BROAD_TREES = ALL_CATALOG_PROPS.filter(
  p => isTemperateProp(p) && p.kind === "tree" && !/pine|birch/i.test(p.family)
).map(p => p.id);
const BIRCH_TREES = ALL_CATALOG_PROPS.filter(
  p => isTemperateProp(p) && p.kind === "tree" && /birch/i.test(p.family)
).map(p => p.id);
const PINE_TREES = ALL_CATALOG_PROPS.filter(
  p => isTemperateProp(p) && p.kind === "tree" && /pine/i.test(p.family)
).map(p => p.id);
const ALL_TREES = ALL_CATALOG_PROPS.filter(p => isTemperateProp(p) && p.kind === "tree").map(p => p.id);

const DESERT_TREES = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "tree").map(p => p.id);
const DESERT_CACTI = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "cactus").map(p => p.id);
const DESERT_ROCKS = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "rock").map(p => p.id);
const DESERT_SCRUB = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "desert_scrub").map(p => p.id);
const DESERT_TUFTS = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "grass").map(p => p.id);
const DESERT_AGAVE = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "desert_agave").map(p => p.id);
const DESERT_FLOWERS = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "flowers").map(p => p.id);
const DESERT_PEBBLES = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "pebbles").map(p => p.id);
const DESERT_BONES = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "bones").map(p => p.id);
const DESERT_RUINS = ALL_CATALOG_PROPS.filter(p => p.biome === "desert" && p.kind === "waystone").map(p => p.id);

const SNOW_TREES = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "tree").map(p => p.id);
const SNOW_ROCKS = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "rock").map(p => p.id);
const SNOW_BUSHES = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "snow_bush").map(p => p.id);
const SNOW_TUFTS = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "grass").map(p => p.id);
const SNOW_HEATHER = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "flowers").map(p => p.id);
const SNOW_PEBBLES = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "pebbles").map(p => p.id);
const SNOW_LOGS = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "log").map(p => p.id);
const SNOW_CAIRNS = ALL_CATALOG_PROPS.filter(p => p.biome === "snow" && p.kind === "waystone").map(p => p.id);

const UNDEAD_TREES = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "tree").map(p => p.id);
const UNDEAD_FLORA = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "undead_flora").map(p => p.id);
const UNDEAD_TUFTS = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "grass").map(p => p.id);
const UNDEAD_SHROOMS = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "flowers").map(p => p.id);
const UNDEAD_ROCKS = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "rock").map(p => p.id);
const UNDEAD_GRAVESTONES = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "gravestone").map(p => p.id);
const UNDEAD_BONES = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "bones").map(p => p.id);
const UNDEAD_FENCES = ALL_CATALOG_PROPS.filter(p => p.biome === "undead" && p.kind === "crypt_fence").map(p => p.id);

const VEIN_IRON_ID = VALID_PROP_IDS.has("prop-vein-iron") ? "prop-vein-iron" : undefined;
const VEIN_BRONZE_ID = VALID_PROP_IDS.has("prop-vein-bronze") ? "prop-vein-bronze" : undefined;
const VEIN_GOLD_ID = VALID_PROP_IDS.has("prop-vein-gold") ? "prop-vein-gold" : undefined;
const PICKAXE_ROCK_ID = VALID_PROP_IDS.has("prop-pickaxe-rock") ? "prop-pickaxe-rock" : undefined;

const BUSH_IDS = ALL_CATALOG_PROPS.filter(p => isTemperateProp(p) && /bush|sap/i.test(p.family)).map(p => p.id);
const GREEN_GRASS_IDS = ALL_CATALOG_PROPS.filter(
  p => isTemperateProp(p) && p.kind === "grass" && !YELLOW_GRASS_SET.has(p.id)
).map(p => p.id);
const FLOWER_IDS = ALL_CATALOG_PROPS.filter(p => isTemperateProp(p) && p.kind === "flowers").map(p => p.id);
const BOULDER_IDS = ALL_CATALOG_PROPS.filter(
  p => isTemperateProp(p) && (p.kind === "rock" || /boulder/i.test(p.family)) && !SMALL_STONE_SET.has(p.id)
).map(p => p.id);
const LOG_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "log" && !p.biome).map(p => p.id);
const TWIG_AND_BRANCH_IDS = ALL_CATALOG_PROPS.filter(p => /twig|branch/i.test(p.family)).map(
  p => p.id
);
const FIREWOOD_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "firewood" && !p.biome).map(p => p.id);
const TENT_IDS = ALL_CATALOG_PROPS.filter(p => /tent/i.test(p.family) && !p.biome).map(p => p.id);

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

// Human-scale (64px Bot reference) Grasslands & Forest improvised/hand-made prop families
const SIGNPOST_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "signpost").map(p => p.id);
const WARNING_STAKE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "warning_stake").map(p => p.id);
const TRAIL_GATE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "trail_gate").map(p => p.id);
const WAYSTONE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "waystone" && !p.biome).map(p => p.id);
const LEANTO_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "leanto" && !p.biome).map(p => p.id);
const DRYING_RACK_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "drying_rack" && !p.biome).map(p => p.id);
const CAMP_STOOL_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "camp_stool").map(p => p.id);
const CRATES_BARREL_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "crates_barrel" && !p.biome).map(p => p.id);
const CAMP_WORKBENCH_ID =
  ALL_CATALOG_PROPS.find(p => p.id === "prop-camp-workbench")?.id ?? "prop-camp-workbench";
const CAMP_FORGE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "camp_forge" && !p.biome).map(p => p.id);
const DESERT_TENT_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "leanto" && p.biome === "desert").map(p => p.id);
const DESERT_FORGE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "camp_forge" && p.biome === "desert").map(p => p.id);
const DESERT_SUPPLIES_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "crates_barrel" && p.biome === "desert").map(p => p.id);
const DESERT_RACK_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "drying_rack" && p.biome === "desert").map(p => p.id);
const SNOW_TENT_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "leanto" && p.biome === "snow").map(p => p.id);
const SNOW_FORGE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "camp_forge" && p.biome === "snow").map(p => p.id);
const SNOW_SUPPLIES_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "crates_barrel" && p.biome === "snow").map(p => p.id);
const SNOW_FIREWOOD_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "firewood" && p.biome === "snow").map(p => p.id);
const UNDEAD_TENT_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "leanto" && p.biome === "undead").map(p => p.id);
const UNDEAD_FORGE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "camp_forge" && p.biome === "undead").map(p => p.id);
const UNDEAD_SUPPLIES_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "crates_barrel" && p.biome === "undead").map(p => p.id);

function getBiomeCampPalette(biome: BiomeId) {
  if (biome === "desert") {
    return {
      shelters: DESERT_TENT_IDS.length ? DESERT_TENT_IDS : LEANTO_IDS,
      forges: DESERT_FORGE_IDS.length ? DESERT_FORGE_IDS : CAMP_FORGE_IDS,
      supplies: DESERT_SUPPLIES_IDS.length ? DESERT_SUPPLIES_IDS : CRATES_BARREL_IDS,
      racks: DESERT_RACK_IDS.length ? DESERT_RACK_IDS : DRYING_RACK_IDS,
      firewood: FIREWOOD_IDS,
    };
  }
  if (biome === "snow") {
    return {
      shelters: SNOW_TENT_IDS.length ? SNOW_TENT_IDS : LEANTO_IDS,
      forges: SNOW_FORGE_IDS.length ? SNOW_FORGE_IDS : CAMP_FORGE_IDS,
      supplies: SNOW_SUPPLIES_IDS.length ? SNOW_SUPPLIES_IDS : CRATES_BARREL_IDS,
      racks: DRYING_RACK_IDS,
      firewood: SNOW_FIREWOOD_IDS.length ? SNOW_FIREWOOD_IDS : FIREWOOD_IDS,
    };
  }
  if (biome === "undead") {
    return {
      shelters: UNDEAD_TENT_IDS.length ? UNDEAD_TENT_IDS : LEANTO_IDS,
      forges: UNDEAD_FORGE_IDS.length ? UNDEAD_FORGE_IDS : CAMP_FORGE_IDS,
      supplies: UNDEAD_SUPPLIES_IDS.length ? UNDEAD_SUPPLIES_IDS : CRATES_BARREL_IDS,
      racks: DRYING_RACK_IDS,
      firewood: FIREWOOD_IDS,
    };
  }
  return {
    shelters: [...LEANTO_IDS, ...TENT_IDS],
    forges: CAMP_FORGE_IDS,
    supplies: CRATES_BARREL_IDS,
    racks: DRYING_RACK_IDS,
    firewood: FIREWOOD_IDS,
  };
}
const WATTLE_FENCE_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "wattle_fence").map(p => p.id);
const SCARECROW_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "scarecrow").map(p => p.id);
const BROKEN_CART_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "broken_cart").map(p => p.id);
const HATCHET_STUMP_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "hatchet_stump").map(p => p.id);
const HOLLOW_LOG_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "hollow_log").map(p => p.id);
const FOREST_TOTEM_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "forest_totem").map(p => p.id);
const STONE_CAIRN_IDS = ALL_CATALOG_PROPS.filter(p => p.kind === "stone_cairn").map(p => p.id);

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

const BASE_FOOTPRINT_BY_ID = new Map<string, { rx: number; ry: number; solid: boolean }>();

function computeBasePropFootprint(prop: RawCatalogProp): { rx: number; ry: number; solid: boolean } {
  const fam = prop.family;
  const kind = prop.kind;
  if (fam.includes("campfire") || prop.id === PREFAB_FIRE_COLD_KEY) {
    return { rx: 38, ry: 32, solid: true };
  }
  if (fam.includes("tent")) {
    return { rx: 64, ry: 48, solid: true };
  }
  if (kind === "firewood") {
    return { rx: 30, ry: 24, solid: true };
  }
  if (kind === "fence") {
    const isWide = prop.size > 72;
    return { rx: isWide ? 58 : 32, ry: isWide ? 28 : 22, solid: true };
  }
  if (kind === "barricade") {
    return { rx: 40, ry: 28, solid: true };
  }
  if (kind === "trail_gate") {
    return { rx: 68, ry: 22, solid: true };
  }
  if (kind === "leanto") {
    return { rx: 58, ry: 40, solid: true };
  }
  if (kind === "camp_forge") {
    return { rx: 42, ry: 32, solid: true };
  }
  if (kind === "camp_workbench") {
    return { rx: 34, ry: 24, solid: true };
  }
  if (kind === "broken_cart") {
    return { rx: 58, ry: 36, solid: true };
  }
  if (kind === "hollow_log") {
    return { rx: 56, ry: 28, solid: true };
  }
  if (kind === "wattle_fence") {
    return { rx: 48, ry: 24, solid: true };
  }
  if (kind === "drying_rack") {
    return { rx: 38, ry: 26, solid: true };
  }
  if (kind === "stone_cairn") {
    return { rx: 30, ry: 24, solid: true };
  }
  if (kind === "ore_vein" || kind === "ore_rubble") {
    return { rx: 28, ry: 22, solid: true };
  }
  if (kind === "pickaxe_rock") {
    return { rx: 24, ry: 19, solid: true };
  }
  if (kind === "cactus") {
    return { rx: 24, ry: 19, solid: true };
  }
  if (kind === "crypt_fence") {
    return { rx: 40, ry: 22, solid: true };
  }
  if (kind === "gravestone") {
    return { rx: 20, ry: 16, solid: true };
  }
  if (kind === "bones") {
    return prop.size > 48
      ? { rx: 24, ry: 17, solid: true }
      : { rx: 16, ry: 13, solid: false };
  }
  if (kind === "desert_scrub" || kind === "desert_agave" || kind === "snow_bush" || kind === "undead_flora") {
    return { rx: 18, ry: 14, solid: false };
  }
  if (kind === "pebbles") {
    return { rx: 13, ry: 11, solid: false };
  }
  if (kind === "crates_barrel" || kind === "hatchet_stump" || kind === "scarecrow") {
    return { rx: 26, ry: 20, solid: true };
  }
  if (kind === "camp_stool") {
    return { rx: 26, ry: 16, solid: true };
  }
  if (kind === "signpost" || kind === "waystone" || kind === "warning_stake" || kind === "forest_totem") {
    if (kind === "waystone" && prop.size >= 76) {
      return { rx: 28, ry: 22, solid: true };
    }
    return { rx: 22, ry: 17, solid: true };
  }
  if (kind === "tree") {
    const baseR = prop.size >= 220 ? 44 : 34;
    return { rx: baseR, ry: baseR * 0.8, solid: true };
  }
  if (SMALL_STONE_SET.has(prop.id)) {
    return { rx: 18, ry: 15, solid: true };
  }
  if (kind === "rock" || /boulder/i.test(fam)) {
    const r = Math.max(22, prop.size * 0.44);
    return { rx: r, ry: r * 0.78, solid: true };
  }
  if (kind === "log") {
    return { rx: 30, ry: 21, solid: true };
  }
  if (/bush|sap/i.test(fam)) {
    return { rx: 21, ry: 17, solid: true };
  }
  // Grass, wildflowers, small twigs: soft turf (never overlaps solid objects; keeps natural tuft spacing).
  return { rx: 12, ry: 10, solid: false };
}

/** Physical ground footprint `(rx, ry, solid)` preventing object overlap in camps, forks, and groves. */
function getPropFootprintSpec(
  prop: RawCatalogProp,
  sx = 1,
  sy = 1
): { rx: number; ry: number; solid: boolean } {
  let base = BASE_FOOTPRINT_BY_ID.get(prop.id);
  if (!base) {
    base = computeBasePropFootprint(prop);
    BASE_FOOTPRINT_BY_ID.set(prop.id, base);
  }
  if (sx === 1 && sy === 1) return base;
  return { rx: base.rx * sx, ry: base.ry * sy, solid: base.solid };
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
  const qRx = solid ? rx : 13;
  const qRy = solid ? ry : 11;
  const c0x = Math.floor((x - qRx) / FOOTPRINT_CELL);
  const c1x = Math.floor((x + qRx) / FOOTPRINT_CELL);
  const c0y = Math.floor((row - qRy) / FOOTPRINT_CELL);
  const c1y = Math.floor((row + qRy) / FOOTPRINT_CELL);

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
  const padX = fp.solid ? fp.rx : Math.max(fp.rx, 10);
  const padY = fp.solid ? fp.ry : Math.max(fp.ry, 8);
  const c0x = Math.floor((fp.x - padX) / FOOTPRINT_CELL);
  const c1x = Math.floor((fp.x + padX) / FOOTPRINT_CELL);
  const c0y = Math.floor((fp.row - padY) / FOOTPRINT_CELL);
  const c1y = Math.floor((fp.row + padY) / FOOTPRINT_CELL);
  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++) {
      const k = cellKey(cx, cy);
      let bucket = grid.get(k);
      if (!bucket) {
        bucket = [];
        grid.set(k, bucket);
      }
      bucket.push(fp);
    }
  }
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
  if (biome === "desert" && DESERT_TREES.length > 0) return rng.pick(DESERT_TREES);
  if (biome === "snow" && SNOW_TREES.length > 0) return rng.pick(SNOW_TREES);
  if (biome === "undead" && UNDEAD_TREES.length > 0) return rng.pick(UNDEAD_TREES);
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

function pickBiomeBoulder(rng: SeededRng, biome: BiomeId): string | undefined {
  if (biome === "desert" && DESERT_ROCKS.length > 0) return rng.pick(DESERT_ROCKS);
  if (biome === "snow" && SNOW_ROCKS.length > 0) return rng.pick(SNOW_ROCKS);
  if (biome === "undead" && UNDEAD_ROCKS.length > 0) return rng.pick(UNDEAD_ROCKS);
  return BOULDER_IDS.length > 0 ? rng.pick(BOULDER_IDS) : undefined;
}

function pickOreVeinForBiome(rng: SeededRng, biome: BiomeId, offRoadOrElite = false): string | undefined {
  const r = rng.next();
  if (biome === "desert") {
    if (VEIN_GOLD_ID && r < (offRoadOrElite ? 0.38 : 0.22)) return VEIN_GOLD_ID;
    if (VEIN_BRONZE_ID && r < 0.78) return VEIN_BRONZE_ID;
    return VEIN_IRON_ID ?? VEIN_BRONZE_ID;
  }
  if (biome === "snow") {
    if (VEIN_GOLD_ID && r < (offRoadOrElite ? 0.42 : 0.26)) return VEIN_GOLD_ID;
    if (VEIN_IRON_ID && r < 0.76) return VEIN_IRON_ID;
    return VEIN_BRONZE_ID ?? VEIN_IRON_ID;
  }
  if (biome === "undead" || biome === "forest") {
    if (VEIN_GOLD_ID && r < (offRoadOrElite ? 0.28 : 0.12)) return VEIN_GOLD_ID;
    if (VEIN_BRONZE_ID && r < 0.56) return VEIN_BRONZE_ID;
    return VEIN_IRON_ID;
  }
  if (biome === "woodland") {
    if (VEIN_GOLD_ID && offRoadOrElite && r < 0.16) return VEIN_GOLD_ID;
    if (VEIN_BRONZE_ID && r < 0.34) return VEIN_BRONZE_ID;
    return VEIN_IRON_ID;
  }
  if (VEIN_BRONZE_ID && offRoadOrElite && r < 0.22) return VEIN_BRONZE_ID;
  return VEIN_IRON_ID;
}

/** Scatter non-overlapping gatherable dry grass tufts & 32×32 loose stones on the outer camp perimeter. */
function scatterCampGatherables(
  acc: StampAccumulator,
  rng: SeededRng,
  campX: number,
  campRow: number,
  side: -1 | 1,
  extraRich = false,
  biome: BiomeId = "grasslands"
): void {
  const dryPool =
    biome === "desert" && DESERT_TUFTS.length > 0
      ? DESERT_TUFTS
      : biome === "snow" && SNOW_TUFTS.length > 0
        ? SNOW_TUFTS
        : biome === "undead" && UNDEAD_TUFTS.length > 0
          ? UNDEAD_TUFTS
          : YELLOW_DRY_GRASS_PROP_LIST;
  const stonePool =
    biome === "desert" && DESERT_PEBBLES.length > 0
      ? DESERT_PEBBLES
      : biome === "snow" && SNOW_PEBBLES.length > 0
        ? SNOW_PEBBLES
        : SMALL_STONE_PROP_LIST;
  const dryCount = extraRich ? 4 : 2;
  for (let i = 0; i < dryCount; i++) {
    const ang = -0.85 + (i / Math.max(1, dryCount - 1)) * 1.7 + rng.range(-0.14, 0.14);
    const rad = rng.range(96, 128);
    pushProp(
      acc,
      rng.pick(dryPool),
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
    pushProp(acc, rng.pick(stonePool), campX + ox, campRow + oy, undefined, undefined, true);
  }
}

/**
 * Authored Starter Haven stamp (`game/experiment/data/starter-haven.json`), editable live on PC
 * via `?editor=haven` and stamped 1:1 relative to `(roadXAtCenter, centerRow)`.
 */
export interface StarterHavenStampData {
  readonly version: number;
  readonly anchorX: number;
  readonly anchorRow: number;
  readonly clearingRx: number;
  readonly clearingRy: number;
  readonly campRx: number;
  readonly campRy: number;
  readonly dirtMasks: readonly DirtPatchMask[];
  readonly placements: readonly PlacementTuple[];
  readonly deadEndPlacements: readonly PlacementTuple[];
  readonly continuePlacements: readonly PlacementTuple[];
}

export const STARTER_HAVEN_DEFAULT: StarterHavenStampData = starterHavenJson as unknown as StarterHavenStampData;

function pushExactHandAuthoredProp(
  acc: StampAccumulator,
  id: string,
  x: number,
  row: number,
  sx?: number,
  sy?: number
): boolean {
  const prop = resolveBaseProp(id);
  if (!prop) return false;
  const effSx = sx ?? 1;
  const effSy = sy ?? 1;
  const spec = getPropFootprintSpec(prop, effSx, effSy);
  const grid = ensureFootprintGrid(acc);
  const cx = clampX(x, 18);
  const cr = Math.round(row);
  registerFootprint(grid, { x: cx, row: cr, rx: spec.rx, ry: spec.ry, solid: spec.solid });
  if (sx !== undefined && sy !== undefined && (sx !== 1 || sy !== 1)) {
    acc.placements.push([id, cx, cr, +sx.toFixed(2), +sy.toFixed(2)]);
  } else {
    acc.placements.push([id, cx, cr]);
  }
  return true;
}

/**
 * 1) `starter_haven`: Hand-authored Runner's Hub loaded from `starter-haven.json` (editable live on PC
 * via `?editor=haven`), framing the dirt plaza, camp wing, Shrine sanctuary, and dead-end vs continue rim.
 */
export function stampStarterHaven(
  acc: StampAccumulator,
  _rng: SeededRng,
  roadXAtCenter: number,
  centerRow: number,
  _side: -1 | 1,
  deadEndOrigin = false
): PrefabCampSpec {
  const data = STARTER_HAVEN_DEFAULT;
  const shiftX = Math.round(roadXAtCenter - data.anchorX);
  const shiftRow = Math.round(centerRow - data.anchorRow);
  const campRx = Math.max(220, data.campRx ?? 236);
  const campRy = Math.max(132, data.campRy ?? 140);
  const zoneX = clampX(roadXAtCenter + 38, 120);
  const zoneRow = centerRow;

  acc.clearings.push({
    x: roadXAtCenter,
    row: centerRow + 8,
    rx: Math.max(140, data.clearingRx ?? 340),
    ry: Math.max(120, data.clearingRy ?? 240),
  });

  for (let i = 0; i < data.dirtMasks.length; i++) {
    const m = data.dirtMasks[i];
    const mx = clampX(m.x + shiftX, 24);
    const mr = Math.round(m.row + shiftRow);
    acc.dirtMasks.push({
      x: mx,
      row: mr,
      rx: Math.max(12, Math.round(m.rx)),
      ry: Math.max(12, Math.round(m.ry)),
      ...(m.noTurnout ? { noTurnout: true } : {}),
    });
    acc.clearings.push({
      x: mx,
      row: mr,
      rx: Math.round(m.rx) + 42,
      ry: Math.round(m.ry) + 34,
    });
  }

  const activeTuples: PlacementTuple[] = [
    ...data.placements,
    ...(deadEndOrigin ? data.deadEndPlacements : data.continuePlacements),
  ];

  let primaryCamp: PrefabCampSpec | null = null;
  let signpostRow: number | null = null;
  for (let i = 0; i < activeTuples.length; i++) {
    const t = activeTuples[i];
    if (t[0] === "prop-fingerpost-a") {
      signpostRow = Math.round(t[2] + shiftRow);
      break;
    }
  }
  const northBoundRow = (signpostRow ?? centerRow - 85) - 4;
  for (let i = 0; i < activeTuples.length; i++) {
    const t = activeTuples[i];
    const key = t[0];
    const tx = clampX(t[1] + shiftX, 18);
    const tr = Math.round(t[2] + shiftRow);
    pushExactHandAuthoredProp(acc, key, tx, tr, t[3], t[4]);
    acc.clearings.push({ x: tx, row: tr, rx: 44, ry: 36 });
    if (
      key === PREFAB_FIRE_ROARING_KEY ||
      key === PREFAB_FIRE_EMBERS_KEY ||
      key === PREFAB_FIRE_COLD_KEY
    ) {
      const startLit = key !== PREFAB_FIRE_COLD_KEY;
      const burnSec = key === PREFAB_FIRE_EMBERS_KEY ? 30 : startLit ? 240 : 0;
      const spec: PrefabCampSpec = {
        x: tx,
        row: tr,
        startLit,
        burnSec,
        rx: campRx,
        ry: campRy,
        zoneX,
        zoneRow,
        northBoundRow,
        campTier: "large",
        hasForge: true,
      };
      acc.camps.push(spec);
      if (!primaryCamp) primaryCamp = spec;
    }
  }

  if (!primaryCamp) {
    primaryCamp = {
      x: clampX(roadXAtCenter + 96, 120),
      row: centerRow,
      startLit: true,
      burnSec: 240,
      rx: campRx,
      ry: campRy,
      zoneX,
      zoneRow,
      northBoundRow,
      campTier: "large",
      hasForge: true,
    };
    acc.camps.push(primaryCamp);
  }
  return primaryCamp;
}

/**
 * 2) `roadside_camp`: Biome-themed traveller camp clearing in 3 sizes (`small` bivouac,
 * `medium` wayfarer camp w/ workbench, `large` hub camp w/ Field Forge & Anvil).
 */
export function stampRoadsideCamp(
  acc: StampAccumulator,
  rng: SeededRng,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1,
  startLit: boolean,
  extraSupplies = false,
  biome: BiomeId = "meadow",
  forceTier?: CampTier
): PrefabCampSpec {
  const tier: CampTier =
    forceTier ??
    (extraSupplies
      ? rng.chance(0.55)
        ? "large"
        : "medium"
      : rng.chance(0.32)
        ? "large"
        : rng.chance(0.42)
          ? "medium"
          : "small");
  const hasForge = tier === "large";
  const pal = getBiomeCampPalette(biome);

  const offsetFromRoad = tier === "large" ? 186 : tier === "medium" ? 172 : 158;
  const campX = clampX(roadXAtCenter + side * offsetFromRoad, tier === "large" ? 172 : 152);
  const rx = tier === "large" ? 112 : tier === "medium" ? 88 : 66;
  const ry = tier === "large" ? 86 : tier === "medium" ? 70 : 54;
  acc.dirtMasks.push({ x: campX, row: centerRow, rx, ry });
  acc.clearings.push({
    x: campX,
    row: centerRow,
    rx: rx + 76,
    ry: ry + 68,
  });

  const burnSec = startLit ? rng.int(95, 225) : 0;
  const camp: PrefabCampSpec = {
    x: campX,
    row: centerRow,
    startLit,
    burnSec,
    rx,
    ry,
    campTier: tier,
    hasForge,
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

  // Small Trail Bivouac: fire, stool, firewood, 1 biome supply cluster.
  if (CAMP_STOOL_IDS.length > 0 && rng.chance(tier === "small" ? 0.72 : 0.86)) {
    pushProp(acc, rng.pick(CAMP_STOOL_IDS), campX - side * 52, centerRow - 14, undefined, undefined, true);
  }
  if (pal.firewood.length > 0) {
    pushProp(acc, rng.pick(pal.firewood), campX - side * 46, centerRow + 42, undefined, undefined, true);
    if (tier !== "small" && (extraSupplies || rng.chance(0.5))) {
      pushProp(acc, rng.pick(pal.firewood), campX + side * 48, centerRow + 56, undefined, undefined, true);
    }
  }
  if (pal.supplies.length > 0 && (tier === "small" || extraSupplies || rng.chance(0.68))) {
    pushProp(acc, rng.pick(pal.supplies), campX + side * 14, centerRow - (tier === "small" ? 56 : 74), undefined, undefined, true);
  }

  // Medium Wayfarer Camp & Large Forge Camp: biome shelter, workbench, drying rack, tool props.
  if (tier === "medium" || tier === "large") {
    if (pal.shelters.length > 0) {
      pushProp(acc, rng.pick(pal.shelters), campX + side * 84, centerRow - 52, undefined, undefined, true);
    }
    pushProp(acc, CAMP_WORKBENCH_ID, campX - side * 72, centerRow + 34, undefined, undefined, true);
    if (pal.racks.length > 0 && rng.chance(0.64)) {
      pushProp(acc, rng.pick(pal.racks), campX + side * 86, centerRow + 22, undefined, undefined, true);
    }
    if (HATCHET_STUMP_IDS.length > 0 && rng.chance(0.14)) {
      pushProp(acc, rng.pick(HATCHET_STUMP_IDS), campX - side * 94, centerRow + 12, undefined, undefined, true);
    } else if (PICKAXE_ROCK_ID && rng.chance(0.18)) {
      pushProp(acc, PICKAXE_ROCK_ID, campX - side * 94, centerRow + 12, undefined, undefined, true);
    }
  }

  // Large Forge Camp: Biome-matched Field Forge & Anvil + second shelter/supplies + perimeter fence.
  if (tier === "large") {
    if (pal.forges.length > 0) {
      pushProp(acc, rng.pick(pal.forges), campX + side * 58, centerRow + 58, undefined, undefined, true);
    }
    if (pal.shelters.length > 0 && rng.chance(0.75)) {
      pushProp(acc, rng.pick(pal.shelters), campX - side * 74, centerRow - 72, undefined, undefined, true);
    }
    if (pal.supplies.length > 0) {
      pushProp(acc, rng.pick(pal.supplies), campX + side * 94, centerRow - 12, undefined, undefined, true);
    }
  }

  if (tier !== "small") {
    if (WATTLE_FENCE_IDS.length > 0 && rng.chance(0.55)) {
      pushProp(acc, rng.pick(WATTLE_FENCE_IDS), campX - side * 22, centerRow - (tier === "large" ? 104 : 92), undefined, undefined, true);
    } else if (SMALL_FENCE_IDS.length > 0 && rng.chance(0.55)) {
      pushProp(acc, rng.pick(SMALL_FENCE_IDS), campX - side * 22, centerRow - (tier === "large" ? 98 : 86), undefined, undefined, true);
    } else if (WIDE_FENCE_IDS.length > 0 && rng.chance(0.35)) {
      pushProp(acc, rng.pick(WIDE_FENCE_IDS), campX + side * 14, centerRow - (tier === "large" ? 108 : 98), undefined, undefined, true);
    }
  }
  scatterCampGatherables(acc, rng, campX, centerRow, side, extraSupplies || tier === "large", biome);
  return camp;
}

/**
 * 2b) `hidden_offroad_camp`: Secret off-road wilderness camp tucked far from the trail (no road turnout)
 * with warm firelight/smoke, biome props, optional Field Forge, and a discovery stash.
 */
export function stampHiddenOffroadCamp(
  acc: StampAccumulator,
  rng: SeededRng,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1,
  biome: BiomeId = "meadow"
): PrefabCampSpec | null {
  const rawX = roadXAtCenter + side * rng.int(315, 435);
  const campX = clampX(rawX, 138);
  if (Math.abs(campX - roadXAtCenter) < 250) return null;
  if (isInsideClearing(acc.clearings, campX, centerRow, 150)) return null;

  const pal = getBiomeCampPalette(biome);
  const hasForge = rng.chance(0.45);
  const rx = hasForge ? 98 : 84;
  const ry = hasForge ? 78 : 68;
  acc.dirtMasks.push({ x: campX, row: centerRow, rx, ry, noTurnout: true });
  acc.clearings.push({ x: campX, row: centerRow, rx: rx + 70, ry: ry + 62 });

  const startLit = rng.chance(0.76);
  const burnSec = startLit ? rng.int(140, 235) : 0;
  const camp: PrefabCampSpec = {
    x: campX,
    row: centerRow,
    startLit,
    burnSec,
    rx,
    ry,
    campTier: hasForge ? "large" : "medium",
    hasForge,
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

  if (pal.shelters.length > 0) {
    pushProp(acc, rng.pick(pal.shelters), campX + side * 74, centerRow - 50, undefined, undefined, true);
  }
  pushProp(acc, CAMP_WORKBENCH_ID, campX - side * 66, centerRow + 30, undefined, undefined, true);
  if (hasForge && pal.forges.length > 0) {
    pushProp(acc, rng.pick(pal.forges), campX + side * 56, centerRow + 56, undefined, undefined, true);
  }
  if (CAMP_STOOL_IDS.length > 0 && rng.chance(0.85)) {
    pushProp(acc, rng.pick(CAMP_STOOL_IDS), campX - side * 52, centerRow - 14, undefined, undefined, true);
  }
  if (pal.racks.length > 0 && rng.chance(0.85)) {
    pushProp(acc, rng.pick(pal.racks), campX + side * 78, centerRow + 24, undefined, undefined, true);
  }
  if (pal.firewood.length > 0) {
    pushProp(acc, rng.pick(pal.firewood), campX - side * 48, centerRow + 48, undefined, undefined, true);
  }
  if (HATCHET_STUMP_IDS.length > 0 && rng.chance(0.24)) {
    pushProp(acc, rng.pick(HATCHET_STUMP_IDS), campX - side * 88, centerRow + 18, undefined, undefined, true);
  } else if (PICKAXE_ROCK_ID && rng.chance(0.26)) {
    pushProp(acc, PICKAXE_ROCK_ID, campX - side * 88, centerRow + 18, undefined, undefined, true);
  }
  if (VEIN_BRONZE_ID || VEIN_GOLD_ID) {
    const offVein = rng.chance(0.35) && VEIN_GOLD_ID ? VEIN_GOLD_ID : VEIN_BRONZE_ID ?? VEIN_IRON_ID;
    pushProp(acc, offVein, campX + side * 98, centerRow - 16, undefined, undefined, true);
  }
  if (pal.supplies.length > 0 && rng.chance(0.62)) {
    pushProp(acc, rng.pick(pal.supplies), campX - side * 12, centerRow - 76, undefined, undefined, true);
  } else if (LOG_IDS.length > 0) {
    pushProp(acc, rng.pick(LOG_IDS), campX - side * 66, centerRow - 16, undefined, undefined, true);
  }
  scatterCampGatherables(acc, rng, campX, centerRow, side, true, biome);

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
    if (rng.chance(0.6)) {
      const secondShelter =
        LEANTO_IDS.length > 0 && rng.chance(0.45) ? rng.pick(LEANTO_IDS) : rng.pick(TENT_IDS);
      pushProp(acc, secondShelter, campX + side * 82, centerRow + 68, undefined, undefined, true);
    }
  }
  if (BARRICADE_IDS.length > 0) {
    pushProp(acc, rng.pick(BARRICADE_IDS), campX - side * 64, centerRow - 68, undefined, undefined, true);
    pushProp(acc, rng.pick(BARRICADE_IDS), campX - side * 60, centerRow + 72, undefined, undefined, true);
  }
  if (WARNING_STAKE_IDS.length > 0) {
    pushProp(acc, rng.pick(WARNING_STAKE_IDS), campX - side * 86, centerRow - 32, undefined, undefined, true);
    pushProp(acc, rng.pick(WARNING_STAKE_IDS), campX - side * 84, centerRow + 36, undefined, undefined, true);
  }
  if (CRATES_BARREL_IDS.length > 0) {
    pushProp(acc, rng.pick(CRATES_BARREL_IDS), campX + side * 26, centerRow - 68, undefined, undefined, true);
    if (rng.chance(0.65)) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), campX + side * 72, centerRow + 8, undefined, undefined, true);
    }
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
 * 4) `narrow_ambush_pass`: Boulders/rocks, hollow mossy logs, warning stakes, and bone totems
 * framing the road shoulders without overlapping.
 */
export function stampNarrowAmbushPass(
  acc: StampAccumulator,
  rng: SeededRng,
  evalRoadX: (row: number) => number,
  evalPathRadius: (row: number) => number,
  centerRow: number,
  biome: BiomeId = "meadow"
): void {
  const halfSpan = 126;
  const isForested = biome === "woodland" || biome === "forest" || biome === "snow" || biome === "undead";
  acc.clearings.push({
    x: evalRoadX(centerRow),
    row: centerRow,
    rx: 154,
    ry: halfSpan + 32,
  });

  // Warning stakes flanking the southern approach into the ambush defile.
  if (WARNING_STAKE_IDS.length > 0) {
    const entryRow = centerRow + halfSpan + 14;
    const entryRx = evalRoadX(entryRow);
    const entryRad = evalPathRadius(entryRow);
    for (const side of [-1, 1] as const) {
      pushProp(
        acc,
        rng.pick(WARNING_STAKE_IDS),
        entryRx + side * (entryRad + rng.range(32, 48)),
        entryRow + rng.range(-6, 8),
        undefined,
        undefined,
        true
      );
    }
  }

  let placedTotem = false;
  let placedCart = false;
  for (let dr = -halfSpan; dr <= halfSpan; dr += 42) {
    const r = centerRow + dr;
    const rx = evalRoadX(r);
    const rad = evalPathRadius(r);
    for (const side of [-1, 1] as const) {
      const edgeX = rx + side * (rad + rng.range(30, 52));
      if (isForested && !placedTotem && FOREST_TOTEM_IDS.length > 0 && Math.abs(dr) <= 44 && rng.chance(0.45)) {
        if (pushProp(acc, rng.pick(FOREST_TOTEM_IDS), edgeX + side * 6, r, undefined, undefined, true)) {
          placedTotem = true;
          continue;
        }
      }
      if (!isForested && !placedCart && BROKEN_CART_IDS.length > 0 && Math.abs(dr) <= 44 && rng.chance(0.28)) {
        if (pushProp(acc, rng.pick(BROKEN_CART_IDS), rx + side * (rad + 68), r, undefined, undefined, true)) {
          placedCart = true;
          continue;
        }
      }
      if (isForested && HOLLOW_LOG_IDS.length > 0 && rng.chance(0.28)) {
        pushProp(acc, rng.pick(HOLLOW_LOG_IDS), edgeX + side * 24, r + rng.range(-8, 8));
      } else if (BOULDER_IDS.length > 0 && rng.chance(0.72)) {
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
 * 4b) `trail_gate`: Improvised timber archway framing the road cleanly at biome transitions,
 * Warlord's Pass toll entries, or Wild Detour borders.
 */
export function stampTrailGate(
  acc: StampAccumulator,
  rng: SeededRng,
  roadX: number,
  row: number,
  pathRadius: number,
  style: "biome" | "elite" | "mystery"
): void {
  if (TRAIL_GATE_IDS.length === 0) return;
  acc.clearings.push({ x: roadX, row, rx: 128, ry: 82 });
  pushProp(acc, rng.pick(TRAIL_GATE_IDS), roadX, row, undefined, undefined, false);

  if (style === "elite") {
    if (WARNING_STAKE_IDS.length > 0) {
      pushProp(acc, rng.pick(WARNING_STAKE_IDS), roadX - (pathRadius + 58), row + 26, undefined, undefined, true);
      pushProp(acc, rng.pick(WARNING_STAKE_IDS), roadX + (pathRadius + 58), row + 26, undefined, undefined, true);
    }
    if (CRATES_BARREL_IDS.length > 0) {
      const side = rng.chance(0.5) ? -1 : 1;
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), roadX + side * (pathRadius + 68), row - 28, undefined, undefined, true);
    }
  } else if (style === "mystery") {
    const side = rng.chance(0.5) ? -1 : 1;
    if (STONE_CAIRN_IDS.length > 0) {
      pushProp(acc, rng.pick(STONE_CAIRN_IDS), roadX + side * (pathRadius + 64), row + 22, undefined, undefined, true);
    }
    if (FOREST_TOTEM_IDS.length > 0 && rng.chance(0.55)) {
      pushProp(acc, rng.pick(FOREST_TOTEM_IDS), roadX - side * (pathRadius + 62), row + 18, undefined, undefined, true);
    }
  } else {
    const side = rng.chance(0.5) ? -1 : 1;
    if (WAYSTONE_IDS.length > 0) {
      pushProp(acc, rng.pick(WAYSTONE_IDS), roadX + side * (pathRadius + 62), row + 28, undefined, undefined, true);
    }
    if (WATTLE_FENCE_IDS.length > 0 && rng.chance(0.5)) {
      pushProp(acc, rng.pick(WATTLE_FENCE_IDS), roadX - side * (pathRadius + 82), row + 12, undefined, undefined, true);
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
  evalPathRadius: (row: number) => number,
  options?: readonly { lane: CrossroadLane; kind: BranchKind }[]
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

  // Waymarker islands between adjacent diverging lanes: anchor the primary fork with a Crossroads Fingerpost!
  let placedSignpost = false;
  const dividerRows = [apexRow - 150, apexRow - 310];
  for (let d = 0; d < dividerRows.length; d++) {
    const r = dividerRows[d];
    const xs = activeLanes.map(ln => evalLaneX(ln, r)).sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) {
      const midX = Math.round((xs[i] + xs[i + 1]) * 0.5);
      if (!isClearOfActiveLanes(midX, r, 28)) continue;
      if (d === 0 && !placedSignpost && SIGNPOST_IDS.length > 0) {
        if (pushProp(acc, rng.pick(SIGNPOST_IDS), midX, r, undefined, undefined, true)) {
          placedSignpost = true;
        }
        if (FLOWER_IDS.length > 0) {
          pushProp(acc, rng.pick(FLOWER_IDS), midX + 26, r + 20);
        }
      } else if (d === 0 && SMALL_FENCE_IDS.length > 0) {
        pushProp(acc, rng.pick(SMALL_FENCE_IDS), midX, r, undefined, undefined, true);
        if (FLOWER_IDS.length > 0) {
          pushProp(acc, rng.pick(FLOWER_IDS), midX + 26, r + 20);
        }
      } else if (WAYSTONE_IDS.length > 0 && rng.chance(0.55)) {
        pushProp(acc, rng.pick(WAYSTONE_IDS), midX, r, undefined, undefined, true);
      } else if (BOULDER_IDS.length > 0) {
        pushProp(acc, rng.pick(BOULDER_IDS), midX, r, undefined, undefined, true);
      }
    }
  }

  // Visual storytelling on each outgoing fork's outer verge (Warning Stake on Warlord's Pass, Cairn/Totem on Wild Detour).
  if (options && options.length > 0) {
    const tellRow = apexRow - 255;
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      if (opt.kind !== "elite" && opt.kind !== "mystery") continue;
      const lx = evalLaneX(opt.lane, tellRow);
      const rad = evalPathRadius(tellRow);
      const outSide = opt.lane === "left" ? -1 : opt.lane === "right" ? 1 : rng.chance(0.5) ? -1 : 1;
      const mx = lx + outSide * (rad + 44);
      if (!isClearOfActiveLanes(mx, tellRow, 24)) continue;
      if (opt.kind === "elite" && WARNING_STAKE_IDS.length > 0) {
        pushProp(acc, rng.pick(WARNING_STAKE_IDS), mx, tellRow, undefined, undefined, true);
      } else if (opt.kind === "mystery") {
        const marker =
          STONE_CAIRN_IDS.length > 0 && rng.chance(0.6)
            ? rng.pick(STONE_CAIRN_IDS)
            : FOREST_TOTEM_IDS.length > 0
              ? rng.pick(FOREST_TOTEM_IDS)
              : undefined;
        pushProp(acc, marker, mx, tellRow, undefined, undefined, true);
      }
    }
  }

  // Approach shoulder markers south of the junction split: Fingerpost fallback + Waystone + Wattle Fence.
  for (const r of [apexRow + 220, apexRow + 115]) {
    const rx = evalRoadX(r);
    const rad = evalPathRadius(r);
    for (const side of [-1, 1] as const) {
      const ox = rx + side * (rad + 54);
      if (!isClearOfActiveLanes(ox, r, 26)) continue;
      if (r === apexRow + 115 && !placedSignpost && side === 1 && SIGNPOST_IDS.length > 0) {
        if (pushProp(acc, rng.pick(SIGNPOST_IDS), ox, r, undefined, undefined, true)) {
          placedSignpost = true;
          continue;
        }
      }
      if (r === apexRow + 220 && side === -1 && WAYSTONE_IDS.length > 0) {
        pushProp(acc, rng.pick(WAYSTONE_IDS), ox, r, undefined, undefined, true);
      } else if (WATTLE_FENCE_IDS.length > 0 && rng.chance(0.55)) {
        pushProp(acc, rng.pick(WATTLE_FENCE_IDS), ox + side * 12, r);
      } else if (SMALL_FENCE_IDS.length > 0 && rng.chance(0.6)) {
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
  epbMult = 1,
  biome: BiomeId = "meadow"
): PrefabWeirdMeta {
  const isForested = biome === "woodland" || biome === "forest" || biome === "snow" || biome === "undead";
  if (eventId === "bandit_vs_bear") {
    const cx = clampX(roadXAtCenter + side * 106, 150);
    acc.dirtMasks.push({ x: cx, row: centerRow, rx: 86, ry: 70 });
    acc.clearings.push({ x: cx, row: centerRow, rx: 162, ry: 136 });

    if (BARRICADE_IDS.length > 0) {
      pushProp(acc, rng.pick(BARRICADE_IDS), cx + side * 66, centerRow - 58, undefined, undefined, true);
    }
    if (WARNING_STAKE_IDS.length > 0) {
      pushProp(acc, rng.pick(WARNING_STAKE_IDS), cx - side * 72, centerRow - 38, undefined, undefined, true);
    }
    if (CRATES_BARREL_IDS.length > 0) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), cx + side * 74, centerRow + 12, undefined, undefined, true);
    }
    if (isForested && FOREST_TOTEM_IDS.length > 0) {
      pushProp(acc, rng.pick(FOREST_TOTEM_IDS), cx + side * 24, centerRow - 74, undefined, undefined, true);
    }
    if (LOG_IDS.length > 0) {
      pushProp(acc, rng.pick(LOG_IDS), cx - side * 58, centerRow + 54, undefined, undefined, true);
      pushProp(acc, rng.pick(LOG_IDS), cx + side * 56, centerRow + 48, undefined, undefined, true);
    }
    scatterCampGatherables(acc, rng, cx, centerRow, side, false, biome);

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
      const secondary =
        LEANTO_IDS.length > 0 ? rng.pick(LEANTO_IDS) : TENT_IDS[TENT_IDS.length > 1 ? 1 : 0];
      pushProp(acc, secondary, cx - side * 12, centerRow - 88, undefined, undefined, true);
    }
    if (CAMP_STOOL_IDS.length > 0) {
      pushProp(acc, rng.pick(CAMP_STOOL_IDS), cx - side * 52, centerRow - 12, undefined, undefined, true);
    }
    if (DRYING_RACK_IDS.length > 0) {
      pushProp(acc, rng.pick(DRYING_RACK_IDS), cx + side * 82, centerRow + 22, undefined, undefined, true);
    }
    if (CRATES_BARREL_IDS.length > 0) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), cx + side * 32, centerRow - 74, undefined, undefined, true);
    }
    if (HATCHET_STUMP_IDS.length > 0 && rng.chance(0.15)) {
      pushProp(acc, rng.pick(HATCHET_STUMP_IDS), cx - side * 88, centerRow + 24, undefined, undefined, true);
    }
    if (FIREWOOD_IDS.length > 0) {
      pushProp(acc, rng.pick(FIREWOOD_IDS), cx - side * 52, centerRow + 44, undefined, undefined, true);
      pushProp(acc, rng.pick(FIREWOOD_IDS), cx + side * 50, centerRow + 54, undefined, undefined, true);
    }
    scatterCampGatherables(acc, rng, cx, centerRow, side, true, biome);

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
      requireClosePickup: true,
    });

    if (!isForested && BROKEN_CART_IDS.length > 0 && rng.chance(0.65)) {
      pushProp(acc, rng.pick(BROKEN_CART_IDS), chestX + side * 66, chestRow - 34, undefined, undefined, true);
    } else if (isForested && HOLLOW_LOG_IDS.length > 0 && rng.chance(0.65)) {
      pushProp(acc, rng.pick(HOLLOW_LOG_IDS), chestX + side * 62, chestRow - 38, undefined, undefined, true);
    } else if (BOULDER_IDS.length > 0) {
      pushProp(acc, rng.pick(BOULDER_IDS), chestX + side * 54, chestRow - 40, undefined, undefined, true);
    }
    if (CRATES_BARREL_IDS.length > 0 && rng.chance(0.6)) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), chestX - side * 54, chestRow + 34, undefined, undefined, true);
    }
    if (isForested && FOREST_TOTEM_IDS.length > 0 && rng.chance(0.55)) {
      pushProp(acc, rng.pick(FOREST_TOTEM_IDS), chestX - side * 58, chestRow - 42, undefined, undefined, true);
    } else if (BUSH_IDS.length > 0) {
      pushProp(acc, rng.pick(BUSH_IDS), chestX - side * 48, chestRow - 42, undefined, undefined, true);
    }
    if (BUSH_IDS.length > 0) {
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

    if (BROKEN_CART_IDS.length > 0) {
      // Tipped merchant handcart anchors the besieged caravan scene!
      pushProp(acc, rng.pick(BROKEN_CART_IDS), traderX + side * 66, traderRow - 48, undefined, undefined, true);
    } else if (BARRICADE_IDS.length > 0) {
      pushProp(acc, rng.pick(BARRICADE_IDS), traderX + side * 62, traderRow - 54, undefined, undefined, true);
    }
    if (BARRICADE_IDS.length > 0) {
      pushProp(acc, rng.pick(BARRICADE_IDS), traderX - side * 56, traderRow + 56, undefined, undefined, true);
    }
    if (CRATES_BARREL_IDS.length > 0) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), traderX + side * 52, traderRow + 12, undefined, undefined, true);
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), traderX + side * 12, traderRow - 62, undefined, undefined, true);
    }
    if (WATTLE_FENCE_IDS.length > 0) {
      pushProp(acc, rng.pick(WATTLE_FENCE_IDS), traderX + side * 58, traderRow + 56, undefined, undefined, true);
    } else if (SMALL_FENCE_IDS.length > 0) {
      pushProp(acc, rng.pick(SMALL_FENCE_IDS), traderX + side * 52, traderRow + 48, undefined, undefined, true);
    }
    if (FIREWOOD_IDS.length > 0) {
      pushProp(acc, rng.pick(FIREWOOD_IDS), traderX - side * 42, traderRow - 54, undefined, undefined, true);
    }
    scatterCampGatherables(acc, rng, traderX, traderRow, side, false, biome);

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

  if (eventId === "bandit_fake_camp") {
    // Decoy Traveler Camp: smoldering ember pit + tent + unguarded meal & iron chest; stepping close springs 3 snaring ambusher bandits!
    const campX = clampX(roadXAtCenter + side * 158, 152);
    acc.dirtMasks.push({ x: campX, row: centerRow, rx: 82, ry: 64 });
    acc.clearings.push({ x: campX, row: centerRow, rx: 160, ry: 132 });

    // Visual embers prop only (intentionally NOT a safe rest campfire)
    pushProp(acc, PREFAB_FIRE_EMBERS_KEY, campX, centerRow, undefined, undefined, true);
    if (TENT_IDS.length > 0) {
      pushProp(acc, rng.pick(TENT_IDS), campX + side * 78, centerRow - 48, undefined, undefined, true);
    } else if (LEANTO_IDS.length > 0) {
      pushProp(acc, rng.pick(LEANTO_IDS), campX + side * 78, centerRow - 48, undefined, undefined, true);
    }
    if (CAMP_STOOL_IDS.length > 0) {
      pushProp(acc, rng.pick(CAMP_STOOL_IDS), campX - side * 44, centerRow - 10, undefined, undefined, true);
    }
    if (CRATES_BARREL_IDS.length > 0) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), campX + side * 44, centerRow + 44, undefined, undefined, true);
    }
    if (BUSH_IDS.length > 0) {
      pushProp(acc, rng.pick(BUSH_IDS), campX + side * 66, centerRow + 22, undefined, undefined, true);
      pushProp(acc, rng.pick(BUSH_IDS), campX - side * 56, centerRow - 52, undefined, undefined, true);
    }
    if (FIREWOOD_IDS.length > 0) {
      pushProp(acc, rng.pick(FIREWOOD_IDS), campX - side * 42, centerRow + 46, undefined, undefined, true);
    }

    const baitX = clampX(campX - side * 16, 68);
    const baitRow = centerRow + 18;
    acc.groundDrops.push(
      { kind: "chest", x: baitX, row: baitRow, chestId: "chest-iron", requireClosePickup: true },
      { kind: "item", x: clampX(campX + side * 22, 68), row: centerRow + 14, itemId: "loot-pork-cooked-2" }
    );

    const decoyArc: readonly [number, number, string][] = [
      [side * 56, -34, "Decoy Cutthroat"],
      [-side * 50, -40, "Decoy Trapper"],
      [side * 46, 38, "Decoy Marksman"],
    ];
    for (let i = 0; i < decoyArc.length; i++) {
      acc.encounters.push({
        id: `c${chunkIndex}-fake-camp-${i}`,
        kind: "human",
        x: clampX(campX + decoyArc[i][0], 60),
        row: centerRow + decoyArc[i][1],
        epbMult: epbMult * 1.08,
        forceSingle: true,
        isAmbushHidden: true,
        ambushTriggerX: baitX,
        ambushTriggerRow: baitRow,
        ambushSnare: i === 1,
        customTitle: decoyArc[i][2],
      });
    }

    return {
      id: eventId,
      title: WEIRD_EVENT_TITLES[eventId],
      centerRow,
      centerX: campX,
      ambushChestX: baitX,
      ambushChestRow: baitRow,
    };
  }

  if (eventId === "bandit_roadblock_trap") {
    // Spiked Highway Toll-Trap: broken wagon + flanking barricades & warning stakes funneling straight into a hidden snare ambush!
    const trapX = clampX(roadXAtCenter, 150);
    acc.dirtMasks.push({ x: trapX, row: centerRow, rx: 94, ry: 78 });
    acc.clearings.push({ x: trapX, row: centerRow, rx: 168, ry: 146 });

    if (BROKEN_CART_IDS.length > 0) {
      pushProp(acc, rng.pick(BROKEN_CART_IDS), trapX + side * 72, centerRow - 12, undefined, undefined, true);
    }
    if (BARRICADE_IDS.length > 0) {
      pushProp(acc, rng.pick(BARRICADE_IDS), trapX - side * 66, centerRow - 38, undefined, undefined, true);
      pushProp(acc, rng.pick(BARRICADE_IDS), trapX + side * 68, centerRow + 44, undefined, undefined, true);
    }
    if (WARNING_STAKE_IDS.length > 0) {
      pushProp(acc, rng.pick(WARNING_STAKE_IDS), trapX - side * 56, centerRow + 62, undefined, undefined, true);
      pushProp(acc, rng.pick(WARNING_STAKE_IDS), trapX + side * 56, centerRow - 66, undefined, undefined, true);
    }
    if (CRATES_BARREL_IDS.length > 0) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), trapX - side * 78, centerRow + 12, undefined, undefined, true);
    }

    // Scattered bait coins & overturned caravan chest right in the choke
    acc.groundDrops.push(
      { kind: "gold", x: clampX(trapX - 10, 64), row: centerRow + 34, goldValue: rng.int(5, 9) },
      { kind: "gold", x: clampX(trapX + 12, 64), row: centerRow + 12, goldValue: rng.int(5, 9) },
      { kind: "chest", x: clampX(trapX + side * 20, 64), row: centerRow - 8, chestId: "chest-iron", requireClosePickup: true }
    );

    const tollPosts: readonly [number, number, string, boolean][] = [
      [-side * 58, -24, "Toll Trapper", true],
      [side * 60, -28, "Highwayman", false],
      [-side * 52, 34, "Toll Archer", false],
    ];
    for (let i = 0; i < tollPosts.length; i++) {
      acc.encounters.push({
        id: `c${chunkIndex}-roadblock-trap-${i}`,
        kind: "human",
        x: clampX(trapX + tollPosts[i][0], 60),
        row: centerRow + tollPosts[i][1],
        epbMult: epbMult * 1.12,
        forceSingle: true,
        isAmbushHidden: true,
        ambushTriggerX: trapX,
        ambushTriggerRow: centerRow + 10,
        ambushSnare: tollPosts[i][3],
        customTitle: tollPosts[i][2],
      });
    }

    return {
      id: eventId,
      title: WEIRD_EVENT_TITLES[eventId],
      centerRow,
      centerX: trapX,
      ambushChestX: trapX,
      ambushChestRow: centerRow - 8,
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
        i === 6 && STONE_CAIRN_IDS.length > 0
          ? rng.pick(STONE_CAIRN_IDS)
          : i === 2 && WAYSTONE_IDS.length > 0
            ? rng.pick(WAYSTONE_IDS)
            : i % 4 === 0 && BOULDER_IDS.length > 0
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

/**
 * 6) `abandoned_farmstead`: Crumbling fenced remains of an old farmstead tucked beside the road
 * (broken 4-sided wattle/wooden paddock with breached gaps strewn with twigs/stones, lean-to barn,
 * cold hearth, tipped cart, scarecrow, crates, straw tufts, farm drops) where escaped farm animals
 * still linger in clustered bunches.
 */
export function stampAbandonedFarmstead(
  acc: StampAccumulator,
  rng: SeededRng,
  chunkIndex: number,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1,
  epbMult = 1,
  biome: BiomeId = "grasslands"
): boolean {
  const farmX = clampX(roadXAtCenter + side * rng.int(188, 255), 178);
  if (Math.abs(farmX - roadXAtCenter) < 150) return false;
  if (isInsideClearing(acc.clearings, farmX, centerRow, 155)) return false;

  const rx = 128;
  const ry = 104;
  acc.dirtMasks.push({ x: farmX, row: centerRow, rx, ry });
  acc.clearings.push({ x: farmX, row: centerRow, rx: rx + 62, ry: ry + 56 });

  const fencePool = WATTLE_FENCE_IDS.length > 0 ? WATTLE_FENCE_IDS : SMALL_FENCE_IDS;
  const altFence = SMALL_FENCE_IDS.length > 0 ? SMALL_FENCE_IDS : fencePool;
  const pickFence = () => (fencePool.length > 0 ? rng.pick(rng.chance(0.72) ? fencePool : altFence) : null);

  // Crumbling 4-sided paddock perimeter: leave intentional breached gaps + scatter collapsed twigs/stones in gaps
  const perimeter: readonly [number, number, boolean][] = [
    [-78, -94, true],
    [16, -96, true],
    [88, -88, false],
    [-82, 92, true],
    [10, 96, false],
    [82, 88, true],
    [side * 120, -40, true],
    [side * 124, 34, true],
    [-side * 114, -46, false],
    [-side * 116, 42, true],
  ];
  for (let i = 0; i < perimeter.length; i++) {
    const [dx, dr, keepDefault] = perimeter[i];
    const standing = keepDefault ? rng.chance(0.82) : rng.chance(0.28);
    const px = farmX + dx + rng.range(-8, 8);
    const pr = centerRow + dr + rng.range(-7, 7);
    if (standing) {
      const fId = pickFence();
      if (fId) pushProp(acc, fId, px, pr, undefined, undefined, true);
    } else {
      // Breached fence gap debris (fallen twigs/branch + loose stones)
      if (TWIG_AND_BRANCH_IDS.length > 0) {
        pushProp(acc, rng.pick(TWIG_AND_BRANCH_IDS), px, pr);
      }
      if (SMALL_STONE_PROP_LIST.length > 0 && rng.chance(0.65)) {
        pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), px + rng.range(-14, 14), pr + rng.range(-10, 10));
      }
    }
  }

  // Collapsed homestead structures: lean-to barn/shed, cold hearth, tipped wagon, scarecrow, crates
  if (LEANTO_IDS.length > 0) {
    pushProp(acc, rng.pick(LEANTO_IDS), farmX + side * 76, centerRow - 54, undefined, undefined, true);
  }
  pushProp(acc, PREFAB_FIRE_COLD_KEY, farmX + side * 56, centerRow + 22, undefined, undefined, true);
  if (BROKEN_CART_IDS.length > 0) {
    pushProp(acc, rng.pick(BROKEN_CART_IDS), farmX - side * 58, centerRow - 58, undefined, undefined, true);
  }
  if (SCARECROW_IDS.length > 0) {
    pushProp(acc, rng.pick(SCARECROW_IDS), farmX - side * 66, centerRow + 44, undefined, undefined, true);
  }
  if (CRATES_BARREL_IDS.length > 0) {
    pushProp(acc, rng.pick(CRATES_BARREL_IDS), farmX + side * 82, centerRow + 52, undefined, undefined, true);
  }
  if (DRYING_RACK_IDS.length > 0 && rng.chance(0.65)) {
    pushProp(acc, rng.pick(DRYING_RACK_IDS), farmX + side * 26, centerRow - 66, undefined, undefined, true);
  }
  if (FIREWOOD_IDS.length > 0 && rng.chance(0.75)) {
    pushProp(acc, rng.pick(FIREWOOD_IDS), farmX + side * 22, centerRow + 58, undefined, undefined, true);
  }
  // Overgrown dry straw / hay tufts inside and around the paddock
  if (YELLOW_DRY_GRASS_PROP_LIST.length > 0) {
    for (let s = 0; s < 5; s++) {
      pushProp(
        acc,
        rng.pick(YELLOW_DRY_GRASS_PROP_LIST),
        farmX + rng.range(-88, 88),
        centerRow + rng.range(-66, 66)
      );
    }
  }

  // Farmstead supply drops (milk/eggs/pork + weathered crate chest)
  const farmGoods = ["loot-egg", "loot-cow-milk", "loot-pork-chop", "loot-raw-chicken"] as const;
  acc.groundDrops.push(
    { kind: "item", x: clampX(farmX + side * 34, 68), row: centerRow - 18, itemId: rng.pick(farmGoods) },
    { kind: "item", x: clampX(farmX - side * 24, 68), row: centerRow + 26, itemId: rng.pick(farmGoods) },
    {
      kind: "chest",
      x: clampX(farmX + side * 62, 68),
      row: centerRow - 12,
      chestId: rng.chance(0.35) ? "chest-iron" : "chest-wooden",
    }
  );

  // 2 clustered farm animal bunches still lingering inside the crumbling fenced farmstead!
  const poultryPool: readonly MobKind[] =
    chunkIndex >= 4 || biome === "woodland" ? ["chicken", "speckled_hen", "barn_rooster"] : ["chicken", "speckled_hen"];
  const livestockPool: readonly MobKind[] =
    chunkIndex >= 4 || biome === "woodland"
      ? ["pig", "brood_sow", "cow", "highland_cow"]
      : ["pig", "cow"];
  const primaryKind = rng.pick(poultryPool);
  const secondaryKind = rng.pick(livestockPool);
  acc.encounters.push(
    {
      id: `c${chunkIndex}-farmstead-flock`,
      kind: primaryKind,
      x: clampX(farmX - side * 28, 72),
      row: centerRow - 12,
      epbMult: +(epbMult * 0.92).toFixed(2),
      minCountOverride: 4,
      maxCountOverride: 6,
      forceShortSparse: false,
    },
    {
      id: `c${chunkIndex}-farmstead-herd`,
      kind: secondaryKind,
      x: clampX(farmX + side * 16, 72),
      row: centerRow + 30,
      epbMult: +(epbMult * 0.96).toFixed(2),
      minCountOverride: baseSpecies(secondaryKind) === "pig" ? 3 : 2,
      maxCountOverride: baseSpecies(secondaryKind) === "pig" ? 4 : 3,
      forceShortSparse: false,
    }
  );
  return true;
}

/**
 * 7) `bandit_poacher_snare`: Crafty roadside bandit snare pocket (stakes + brush cover + baited chest/roast)
 * that snaps a slowing snare and springs 2 hidden Bandit Poachers when approached.
 */
export function stampBanditPoacherSnare(
  acc: StampAccumulator,
  rng: SeededRng,
  chunkIndex: number,
  roadXAtCenter: number,
  centerRow: number,
  side: -1 | 1,
  epbMult = 1,
  biome: BiomeId = "meadow"
): boolean {
  const snareX = clampX(roadXAtCenter + side * rng.int(84, 126), 116);
  if (isInsideClearing(acc.clearings, snareX, centerRow, 108)) return false;

  acc.dirtMasks.push({ x: snareX, row: centerRow, rx: 52, ry: 42 });
  acc.clearings.push({ x: snareX, row: centerRow, rx: 106, ry: 88 });

  if (WARNING_STAKE_IDS.length > 0) {
    pushProp(acc, rng.pick(WARNING_STAKE_IDS), snareX + side * 46, centerRow - 34, undefined, undefined, true);
  }
  if (BUSH_IDS.length > 0 && biome !== "desert") {
    pushProp(acc, rng.pick(BUSH_IDS), snareX + side * 48, centerRow + 28, undefined, undefined, true);
    pushProp(acc, rng.pick(BUSH_IDS), snareX - side * 38, centerRow - 38, undefined, undefined, true);
  } else if (DESERT_ROCKS.length > 0) {
    pushProp(acc, rng.pick(DESERT_ROCKS), snareX + side * 48, centerRow + 28, undefined, undefined, true);
  }
  if (CRATES_BARREL_IDS.length > 0 && rng.chance(0.75)) {
    pushProp(acc, rng.pick(CRATES_BARREL_IDS), snareX + side * 52, centerRow - 4, undefined, undefined, true);
  }

  // Tempting bait right on the snare trigger
  acc.groundDrops.push(
    { kind: "gold", x: clampX(roadXAtCenter + side * 32, 60), row: centerRow + 18, goldValue: rng.int(4, 7) },
    {
      kind: "chest",
      x: snareX,
      row: centerRow,
      chestId: rng.chance(0.4) ? "chest-iron" : "chest-wooden",
      requireClosePickup: true,
    }
  );

  acc.encounters.push(
    {
      id: `c${chunkIndex}-poacher-snare-0`,
      kind: "human",
      x: clampX(snareX + side * 38, 60),
      row: centerRow - 28,
      epbMult: +(epbMult * 1.04).toFixed(2),
      forceSingle: true,
      isAmbushHidden: true,
      ambushTriggerX: snareX,
      ambushTriggerRow: centerRow,
      ambushSnare: true,
      customTitle: "Bandit Trapper",
    },
    {
      id: `c${chunkIndex}-poacher-snare-1`,
      kind: "human",
      x: clampX(snareX + side * 34, 60),
      row: centerRow + 30,
      epbMult: +(epbMult * 1.02).toFixed(2),
      forceSingle: true,
      isAmbushHidden: true,
      ambushTriggerX: snareX,
      ambushTriggerRow: centerRow,
      ambushSnare: false,
      customTitle: "Bandit Poacher",
    }
  );
  return true;
}

/**
 * 8) Ecological habitat placement & micro-storytelling props for regular encounters so mobs feel
 * intentionally positioned (slimes/shrooms near damp water or mossy rocks, boars in mud wallows,
 * spiders by hollow logs, wolves near bones/cover, bears in rocky lairs, bandits at roadside cover,
 * escaped farm bunches on grassy pasture verges with broken fence rails).
 */
export function stampEncounterHabitat(
  acc: StampAccumulator,
  rng: SeededRng,
  kind: MobKind,
  laneX: number,
  row: number,
  biome: BiomeId
): { x: number; row: number } {
  const fam = baseSpecies(kind);
  const side: -1 | 1 = rng.chance(0.5) ? 1 : -1;
  let targetX = clampX(laneX + side * rng.range(18, 42), 72);
  let targetRow = row;

  // Damp-loving slimes & walking shrooms gravitate toward nearby pond shorelines when available
  if ((fam === "slime" || fam === "shroom") && acc.ponds.length > 0) {
    let bestPond: GroundPondMask | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < acc.ponds.length; i++) {
      const p = acc.ponds[i];
      const d = Math.hypot(p.x - laneX, p.row - row);
      if (d < 260 && d < bestDist) {
        bestDist = d;
        bestPond = p;
      }
    }
    if (bestPond) {
      const towardRoad = laneX >= bestPond.x ? 1 : -1;
      targetX = clampX(bestPond.x + towardRoad * (bestPond.rx + 28), 72);
      targetRow = Math.round(bestPond.row + rng.range(-bestPond.ry * 0.45, bestPond.ry * 0.45));
    }
  }

  const pickRock = () =>
    biome === "desert" && DESERT_ROCKS.length > 0
      ? rng.pick(DESERT_ROCKS)
      : biome === "snow" && SNOW_ROCKS.length > 0
        ? rng.pick(SNOW_ROCKS)
        : biome === "undead" && UNDEAD_ROCKS.length > 0
          ? rng.pick(UNDEAD_ROCKS)
          : BOULDER_IDS.length > 0
            ? rng.pick(BOULDER_IDS)
            : null;
  const pickBones = () =>
    biome === "desert" && DESERT_BONES.length > 0
      ? rng.pick(DESERT_BONES)
      : UNDEAD_BONES.length > 0
        ? rng.pick(UNDEAD_BONES)
        : null;

  if (isFarmAnimalKind(kind)) {
    // Escaped farm bunch grazing off the shoulder by a stray broken fence rail & dry straw
    targetX = clampX(laneX + side * rng.range(54, 96), 88);
    const fenceId = WATTLE_FENCE_IDS.length > 0 ? rng.pick(WATTLE_FENCE_IDS) : SMALL_FENCE_IDS[0];
    if (fenceId && rng.chance(0.7)) {
      pushProp(acc, fenceId, targetX + side * 44, targetRow - 28);
    }
    if (YELLOW_DRY_GRASS_PROP_LIST.length > 0) {
      pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), targetX - side * 22, targetRow + 18);
      pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), targetX + side * 26, targetRow + 14);
    }
  } else if (fam === "boar") {
    // Muddy dirt wallow + roots/twigs beside the shoulder
    targetX = clampX(laneX + side * rng.range(36, 72), 82);
    acc.dirtMasks.push({ x: targetX, row: targetRow, rx: 38, ry: 28, noTurnout: true });
    if (TWIG_AND_BRANCH_IDS.length > 0) {
      pushProp(acc, rng.pick(TWIG_AND_BRANCH_IDS), targetX + side * 34, targetRow - 16);
    }
    if (LOG_IDS.length > 0 && biome !== "desert" && rng.chance(0.55)) {
      pushProp(acc, rng.pick(LOG_IDS), targetX + side * 48, targetRow - 24);
    }
  } else if (fam === "spider") {
    // Hollow log or dark boulder crevice den
    targetX = clampX(laneX + side * rng.range(42, 82), 84);
    if (HOLLOW_LOG_IDS.length > 0 && biome !== "desert") {
      pushProp(acc, rng.pick(HOLLOW_LOG_IDS), targetX + side * 46, targetRow - 22);
    } else {
      const rockId = pickRock();
      if (rockId) pushProp(acc, rockId, targetX + side * 44, targetRow - 20);
    }
  } else if (fam === "wolf") {
    // Predator pack stalking from brush/bones just off the road
    targetX = clampX(laneX + side * rng.range(38, 76), 84);
    const boneId = pickBones();
    if (boneId && rng.chance(0.65)) {
      pushProp(acc, boneId, targetX + side * 28, targetRow + 16);
    }
    if (BUSH_IDS.length > 0 && biome !== "desert" && biome !== "snow") {
      pushProp(acc, rng.pick(BUSH_IDS), targetX + side * 48, targetRow - 24);
    }
  } else if (fam === "bear") {
    // Rocky lair & territory marker totem
    targetX = clampX(laneX + side * rng.range(48, 88), 90);
    const rockId = pickRock();
    if (rockId) pushProp(acc, rockId, targetX + side * 52, targetRow - 28);
    if (FOREST_TOTEM_IDS.length > 0 && rng.chance(0.55)) {
      pushProp(acc, rng.pick(FOREST_TOTEM_IDS), targetX - side * 44, targetRow - 32);
    }
  } else if (fam === "skeleton") {
    // Cairn, gravestone, or bone pile vigil
    targetX = clampX(laneX + side * rng.range(34, 72), 84);
    if (biome === "undead" && UNDEAD_GRAVESTONES.length > 0) {
      pushProp(acc, rng.pick(UNDEAD_GRAVESTONES), targetX + side * 42, targetRow - 24);
    } else if (STONE_CAIRN_IDS.length > 0) {
      pushProp(acc, rng.pick(STONE_CAIRN_IDS), targetX + side * 42, targetRow - 24);
    }
    const boneId = pickBones();
    if (boneId) pushProp(acc, boneId, targetX - side * 24, targetRow + 18);
  } else if (fam === "human") {
    // Bandits posted behind roadside cover (crates/barricade/stakes)
    targetX = clampX(laneX + side * rng.range(34, 68), 84);
    if (BARRICADE_IDS.length > 0 && rng.chance(0.55)) {
      pushProp(acc, rng.pick(BARRICADE_IDS), targetX + side * 44, targetRow - 22);
    } else if (CRATES_BARREL_IDS.length > 0) {
      pushProp(acc, rng.pick(CRATES_BARREL_IDS), targetX + side * 42, targetRow - 18);
    }
    if (WARNING_STAKE_IDS.length > 0 && rng.chance(0.45)) {
      pushProp(acc, rng.pick(WARNING_STAKE_IDS), targetX - side * 40, targetRow + 24);
    }
  } else if (fam === "slime" || fam === "shroom") {
    // Mossy stone or damp thicket edge
    const rockId = pickRock();
    if (rockId && rng.chance(0.6)) {
      pushProp(acc, rockId, targetX + side * 38, targetRow - 20);
    }
  }

  return { x: targetX, row: targetRow };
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
      : biome === "desert"
        ? 0.11
        : biome === "meadow"
          ? 0.16 + forestShade * 0.25
          : biome === "snow"
            ? 0.46
            : biome === "undead"
              ? 0.56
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

  // 1b) Ore Veins (Iron / Bronze / Gold-Quartz) + occasional roadside Pickaxe Rock discovery
  const veinCount = biome === "desert" || biome === "snow" ? rng.int(2, 3) : rng.int(1, 2);
  for (let v = 0; v < veinCount; v++) {
    const vr = Math.round(southRow - rng.range(240, southRow - northRow - 240));
    const lanes = evalForkXs(vr);
    const anchorLane = lanes[v % lanes.length] ?? PLAY_ROAD_CENTER_X;
    const rad = evalPathRadius(vr);
    const side = rng.chance(0.5) ? -1 : 1;
    const offRoad = v > 0 && rng.chance(0.45);
    const vx = clampX(anchorLane + side * (rad + (offRoad ? rng.range(160, 310) : rng.range(48, 128))), 58);
    if (!isNearAnyRoad(vx, vr, 32) && !isInsideClearing(acc.clearings, vx, vr, 18)) {
      const veinId = pickOreVeinForBiome(rng, biome, offRoad);
      pushProp(acc, veinId, vx, vr, undefined, undefined, true);
    }
  }
  if (PICKAXE_ROCK_ID && rng.chance(extraGatherables ? 0.38 : 0.16)) {
    const pr = Math.round(southRow - rng.range(360, southRow - northRow - 360));
    const lanes = evalForkXs(pr);
    const anchorLane = lanes[0] ?? PLAY_ROAD_CENTER_X;
    const rad = evalPathRadius(pr);
    const side = rng.chance(0.5) ? -1 : 1;
    const px = clampX(anchorLane + side * (rad + rng.range(48, 96)), 54);
    if (!isNearAnyRoad(px, pr, 28) && !isInsideClearing(acc.clearings, px, pr, 18)) {
      pushProp(acc, PICKAXE_ROCK_ID, px, pr, undefined, undefined, true);
    }
  }

  const patchPhase = rng.range(0, Math.PI * 2);

  // Per-chunk anti-repeat shuffle-bag + spatial clone/family distance guard (used by Undead, Snow & Desert).
  const varietyHistory: { x: number; row: number; id: string; family: string }[] = [];
  const varietyDecks = new Map<string, { deck: string[]; lastPicked: string }>();

  const refillVarietyDeck = (familyKey: string, list: readonly string[]) => {
    let entry = varietyDecks.get(familyKey);
    if (!entry) {
      entry = { deck: [], lastPicked: "" };
      varietyDecks.set(familyKey, entry);
    }
    if (entry.deck.length === 0) {
      const fresh = list.slice();
      for (let i = fresh.length - 1; i > 0; i--) {
        const j = rng.int(0, i);
        const tmp = fresh[i];
        fresh[i] = fresh[j];
        fresh[j] = tmp;
      }
      if (fresh.length > 1 && fresh[0] === entry.lastPicked) {
        const swapIdx = rng.int(1, fresh.length - 1);
        const tmp = fresh[0];
        fresh[0] = fresh[swapIdx];
        fresh[swapIdx] = tmp;
      }
      entry.deck = fresh;
    }
    return entry;
  };

  const hasNearbyVariety = (x: number, row: number, id: string | null, family: string | null, minDist: number): boolean => {
    if (minDist <= 0) return false;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < varietyHistory.length; i++) {
      const p = varietyHistory[i];
      if (id !== null && p.id !== id) continue;
      if (family !== null && p.family !== family) continue;
      const dx = p.x - x;
      const dr = p.row - row;
      if (dx * dx + dr * dr < minDistSq) return true;
    }
    return false;
  };

  const pickVariedId = (
    familyKey: string,
    list: readonly string[],
    x: number,
    row: number,
    minSameIdDist: number,
    minSameFamDist = 0
  ): string | null => {
    if (list.length === 0) return null;
    if (minSameFamDist > 0 && hasNearbyVariety(x, row, null, familyKey, minSameFamDist)) return null;
    const maxTries = Math.min(3, list.length);
    const tried = new Set<string>();
    for (let attempt = 0; attempt < maxTries; attempt++) {
      const entry = refillVarietyDeck(familyKey, list);
      let chosenIdx = -1;
      for (let k = 0; k < entry.deck.length; k++) {
        const cand = entry.deck[k];
        if (tried.has(cand)) continue;
        tried.add(cand);
        if (!hasNearbyVariety(x, row, cand, null, minSameIdDist)) {
          chosenIdx = k;
          break;
        }
      }
      if (chosenIdx >= 0) {
        const [picked] = entry.deck.splice(chosenIdx, 1);
        entry.lastPicked = picked;
        return picked;
      }
      if (tried.size >= list.length) break;
      entry.deck.length = 0;
    }
    return null;
  };

  const placeVaried = (
    familyKey: string,
    list: readonly string[],
    x: number,
    row: number,
    minSameIdDist: number,
    minSameFamDist = 0,
    sx?: number,
    sy?: number,
    force = false
  ): boolean => {
    const id = pickVariedId(familyKey, list, x, row, minSameIdDist, minSameFamDist);
    if (!id) return false;
    if (!pushProp(acc, id, x, row, sx, sy, force)) return false;
    varietyHistory.push({ x, row, id, family: familyKey });
    return true;
  };

  // 2) Trees & Biome Groves (sparse lone landmarks in Grasslands -> natural groves in Woodland/Forest/Snow/Undead; Desert trees live in oasis islands)
  if (biome !== "desert" && (ALL_TREES.length > 0 || biome === "snow" || biome === "undead")) {
    const treeRowStep =
      biome === "grasslands"
        ? 180
        : biome === "undead"
          ? 74
          : biome === "meadow"
            ? 72
            : biome === "snow"
              ? 58
              : biome === "woodland"
                ? 44
                : 32;
    const triesPerRow =
      biome === "grasslands"
        ? 1
        : biome === "meadow" || biome === "snow" || biome === "undead"
          ? 3
          : biome === "woodland"
            ? 5
            : 7;
    const spawnChance =
      biome === "grasslands"
        ? Math.min(0.45, 0.16 + treeDensity * 2.2)
        : biome === "undead"
          ? 0.56
          : biome === "snow"
            ? 0.58
            : Math.min(0.90, 0.25 + treeDensity * 0.70);
    const treeRowJitter = biome === "undead" ? 38 : biome === "snow" ? 32 : 22;

    for (let row = southRow - 48; row > northRow + 48; row -= treeRowStep) {
      for (let i = 0; i < triesPerRow; i++) {
        if (!rng.chance(spawnChance)) continue;
        const roadKeepout =
          biome === "grasslands"
            ? 128
            : biome === "meadow"
              ? 76
              : biome === "undead"
                ? 72
                : biome === "snow"
                  ? 60
                  : 54;
        const x = rng.range(48, PLAY_CHUNK_WIDTH - 48);
        const jr = row + rng.range(-treeRowJitter, treeRowJitter);
        if (isNearAnyRoad(x, jr, roadKeepout) || isInsideClearing(acc.clearings, x, jr, 26)) continue;
        const groveVal = evalOrganicPatchField(x * 0.7, jr * 0.7, patchPhase + 2.1);
        if (biome !== "forest" && groveVal < 0.44 - treeDensity * 0.28) continue;
        const sc = rng.range(0.88, 1.14);
        const placedTree =
          biome === "undead"
            ? placeVaried("undead_tree", UNDEAD_TREES, x, jr, 175, 84, sc, sc)
            : biome === "snow"
              ? placeVaried("snow_tree", SNOW_TREES, x, jr, 165, 70, sc, sc)
              : pushProp(acc, pickBiomeTree(rng, biome), x, jr, sc, sc);
        if (placedTree) {
          const companionChance =
            biome === "undead"
              ? 0
              : biome === "snow"
                ? 0.18
                : treeDensity >= 0.32
                  ? treeDensity * 0.42
                  : 0;
          if (companionChance > 0 && rng.chance(companionChance)) {
            const ang = rng.range(0, Math.PI * 2);
            const dist = rng.range(72, 108);
            const gx = x + Math.cos(ang) * dist;
            const gr = jr + Math.sin(ang) * dist * 0.8;
            if (!isNearAnyRoad(gx, gr, roadKeepout - 8) && !isInsideClearing(acc.clearings, gx, gr, 22)) {
              const sc2 = rng.range(0.85, 1.08);
              if (biome === "snow") {
                placeVaried("snow_tree", SNOW_TREES, gx, gr, 175, 0, sc2, sc2);
              } else {
                pushProp(acc, pickBiomeTree(rng, biome), gx, gr, sc2, sc2);
              }
            }
          }
        }
      }
    }
  }

  // 2b) Desert (Sparse Open Dunes + Lush Islands of Richness), Snow & Undead (Anti-Repeat Shuffle-Bag + Spatial Variety)
  if (biome === "desert") {
    // Layer A: 5-6 lush "Islands of Richness" (Acacia Oases, Saguaro & Agave Outcrops, Sandstone Ruin Wadis)
    const islandCount = rng.int(5, 6);
    const islands: { x: number; row: number; rad: number }[] = [];
    const span = southRow - northRow - 360;
    const desertFloraFams: { key: string; list: readonly string[]; scale: boolean }[] = [
      { key: "desert_agave", list: DESERT_AGAVE, scale: true },
      { key: "desert_tuft", list: DESERT_TUFTS, scale: false },
      { key: "desert_flower", list: DESERT_FLOWERS, scale: true },
      { key: "desert_scrub", list: DESERT_SCRUB, scale: true },
      { key: "desert_pebble", list: DESERT_PEBBLES, scale: false },
    ];
    for (let k = 0; k < islandCount; k++) {
      const bandBase = southRow - 180 - ((k + 0.5) / islandCount) * span;
      let chosen: { x: number; row: number } | null = null;
      for (let attempt = 0; attempt < 14; attempt++) {
        const ir = Math.round(bandBase + rng.range(-120, 120));
        const lanes = evalForkXs(ir);
        const roadCenter = lanes[Math.floor(lanes.length * 0.5)] ?? PLAY_ROAD_CENTER_X;
        const side = (k + attempt) % 2 === 0 ? -1 : 1;
        // Alternate roadside-visible islands (120..240px off road) with deeper off-road islands (240..465px)
        const offDist = k % 2 === 0 ? rng.range(120, 235) : rng.range(240, 465);
        const ix = clampX(roadCenter + side * offDist, 98);
        if (isNearAnyRoad(ix, ir, 74) || isInsideClearing(acc.clearings, ix, ir, 58)) continue;
        if (islands.some(o => Math.hypot(o.x - ix, o.row - ir) < 235)) continue;
        chosen = { x: ix, row: ir };
        break;
      }
      if (!chosen) continue;
      const { x: ix, row: ir } = chosen;
      const islandRad = rng.range(115, 146);
      islands.push({ x: ix, row: ir, rad: islandRad });

      const archetype = (k + rng.int(0, 2)) % 3;
      const scatterDesertFlora = (count: number, minR: number, maxR: number) => {
        const startFam = rng.int(0, desertFloraFams.length - 1);
        for (let f = 0; f < count; f++) {
          const ang = (f / Math.max(1, count)) * Math.PI * 2 + rng.range(-0.38, 0.38);
          const dist = rng.range(minR, maxR);
          const fx = ix + Math.cos(ang) * dist;
          const fr = ir + Math.sin(ang) * dist * 0.80;
          if (isNearAnyRoad(fx, fr, 22) || isInsideClearing(acc.clearings, fx, fr, 10)) continue;
          const fam = desertFloraFams[(startFam + f) % desertFloraFams.length];
          if (fam.list.length === 0) continue;
          const sc = fam.scale ? rng.range(0.86, 1.12) : undefined;
          placeVaried(fam.key, fam.list, fx, fr, 135, 44, sc, sc);
        }
      };

      if (archetype === 0) {
        // Acacia Oasis Pocket: 1-2 distinct Acacias + distinct sandstone boulders + saguaro + round-robin flora
        const treeCnt = rng.int(1, 2);
        for (let t = 0; t < treeCnt && DESERT_TREES.length > 0; t++) {
          const ox = t === 0 ? rng.range(-26, 26) : (t % 2 === 0 ? 1 : -1) * rng.range(54, 86);
          const oy = t === 0 ? rng.range(-22, 12) : rng.range(-34, 34);
          const sc = rng.range(0.88, 1.12);
          placeVaried("desert_tree", DESERT_TREES, ix + ox, ir + oy, 220, 0, sc, sc, true);
        }
        const rockCnt = rng.int(1, 2);
        for (let r = 0; r < rockCnt && DESERT_ROCKS.length > 0; r++) {
          const ang = rng.range(0, Math.PI * 2);
          const dist = rng.range(48, 88);
          const sc = rng.range(0.86, 1.14);
          placeVaried("desert_rock", DESERT_ROCKS, ix + Math.cos(ang) * dist, ir + Math.sin(ang) * dist * 0.78, 220, 0, sc, sc);
        }
        if (DESERT_CACTI.length > 0 && rng.chance(0.75)) {
          const ang = rng.range(0, Math.PI * 2);
          const sc = rng.range(0.86, 1.12);
          placeVaried("desert_cactus", DESERT_CACTI, ix + Math.cos(ang) * rng.range(52, 92), ir + Math.sin(ang) * rng.range(36, 72), 230, 0, sc, sc);
        }
        scatterDesertFlora(rng.int(15, 19), 20, islandRad);
      } else if (archetype === 1) {
        // Saguaro & Blooming Agave Mesa Outcrop (distinct boulders & cacti, zero clone doubles)
        const rockCnt = rng.int(2, 3);
        for (let r = 0; r < rockCnt && DESERT_ROCKS.length > 0; r++) {
          const ang = (r / rockCnt) * Math.PI * 2 + rng.range(-0.4, 0.4);
          const dist = r === 0 ? rng.range(0, 22) : rng.range(42, 76);
          const sc = rng.range(0.86, 1.18);
          placeVaried("desert_rock", DESERT_ROCKS, ix + Math.cos(ang) * dist, ir + Math.sin(ang) * dist * 0.78, 220, 0, sc, sc, r === 0);
        }
        const cactiCnt = rng.int(1, 2);
        for (let c = 0; c < cactiCnt && DESERT_CACTI.length > 0; c++) {
          const ang = rng.range(0, Math.PI * 2);
          const dist = rng.range(38, 86);
          const sc = rng.range(0.84, 1.16);
          placeVaried("desert_cactus", DESERT_CACTI, ix + Math.cos(ang) * dist, ir + Math.sin(ang) * dist * 0.8, 230, 0, sc, sc);
        }
        if (DESERT_RUINS.length > 0 && rng.chance(0.45)) {
          placeVaried("desert_ruin", DESERT_RUINS, ix + rng.range(-48, 48), ir + rng.range(-36, 36), 280, 180);
        }
        scatterDesertFlora(rng.int(14, 18), 18, islandRad * 0.96);
      } else {
        // Ancient Sandstone Ruin & Bleached-Bone Wadi
        const ruinCnt = rng.int(1, 2);
        for (let u = 0; u < ruinCnt && DESERT_RUINS.length > 0; u++) {
          const ox = u === 0 ? rng.range(-18, 18) : rng.range(52, 82) * (rng.chance(0.5) ? -1 : 1);
          const oy = rng.range(-28, 28);
          placeVaried("desert_ruin", DESERT_RUINS, ix + ox, ir + oy, 260, 0, undefined, undefined, u === 0);
        }
        const boneCnt = rng.int(1, 2);
        for (let b = 0; b < boneCnt && DESERT_BONES.length > 0; b++) {
          const ang = rng.range(0, Math.PI * 2);
          const dist = rng.range(40, 84);
          placeVaried("desert_bones", DESERT_BONES, ix + Math.cos(ang) * dist, ir + Math.sin(ang) * dist * 0.8, 240, 0);
        }
        if (DESERT_TREES.length > 0 && rng.chance(0.55)) {
          const sc = rng.range(0.86, 1.06);
          placeVaried("desert_tree", DESERT_TREES, ix + rng.range(-68, 68), ir - rng.range(26, 56), 220, 0, sc, sc);
        } else if (DESERT_CACTI.length > 0) {
          placeVaried("desert_cactus", DESERT_CACTI, ix + rng.range(-62, 62), ir + rng.range(-42, 42), 230, 0);
        }
        scatterDesertFlora(rng.int(13, 17), 20, islandRad * 0.92);
      }
    }

    // Layer B: Vast Open Sparse Desert Expanse (unstructured random samples — zero row-band cadence)
    for (let s = 0; s < 64; s++) {
      const x = rng.range(42, PLAY_CHUNK_WIDTH - 42);
      const jr = rng.range(northRow + 44, southRow - 44);
      if (isInsideClearing(acc.clearings, x, jr, 18)) continue;
      if (islands.some(o => Math.hypot(o.x - x, o.row - jr) < o.rad + 32)) continue;
      const r = rng.next();
      if (r < 0.24 && !isNearAnyRoad(x, jr, 22)) {
        placeVaried("desert_pebble", DESERT_PEBBLES, x, jr, 160, 76);
      } else if (r < 0.46 && !isNearAnyRoad(x, jr, 22)) {
        placeVaried("desert_tuft", DESERT_TUFTS, x, jr, 160, 76);
      } else if (r < 0.65 && !isNearAnyRoad(x, jr, 46)) {
        const sc = rng.range(0.84, 1.14);
        placeVaried("desert_cactus", DESERT_CACTI, x, jr, 250, 145, sc, sc);
      } else if (r < 0.78 && !isNearAnyRoad(x, jr, 36)) {
        placeVaried("desert_bones", DESERT_BONES, x, jr, 260, 170);
      } else if (r < 0.91 && !isNearAnyRoad(x, jr, 42)) {
        const sc = rng.range(0.84, 1.12);
        if (placeVaried("desert_rock", DESERT_ROCKS, x, jr, 240, 140, sc, sc) && rng.chance(0.4)) {
          placeVaried("desert_pebble", DESERT_PEBBLES, x + rng.range(-34, 34), jr + rng.range(14, 28), 160, 76);
        }
      } else if (!isNearAnyRoad(x, jr, 30)) {
        placeVaried("desert_agave", DESERT_AGAVE, x, jr, 195, 110);
      }
    }

    // Layer C: Rare solitary roadside sandstone obelisk / ruin milepost
    if (DESERT_RUINS.length > 0 && rng.chance(0.55)) {
      const wr = Math.round(southRow - rng.range(340, southRow - northRow - 340));
      const lanes = evalForkXs(wr);
      const anchor = lanes[Math.floor(lanes.length * 0.5)] ?? PLAY_ROAD_CENTER_X;
      const side = rng.chance(0.5) ? -1 : 1;
      const wx = clampX(anchor + side * (evalPathRadius(wr) + rng.range(48, 76)), 64);
      if (!isNearAnyRoad(wx, wr, 32) && !isInsideClearing(acc.clearings, wx, wr, 18)) {
        placeVaried("desert_ruin", DESERT_RUINS, wx, wr, 300, 220);
      }
    }
    return;
  }

  if (biome === "snow") {
    // Pass 2b-i: Unstructured random frosted granite outcrops, winter bushes, fallen pine logs & pebbles
    for (let s = 0; s < 96; s++) {
      const x = rng.range(38, PLAY_CHUNK_WIDTH - 38);
      const jr = rng.range(northRow + 38, southRow - 38);
      if (isInsideClearing(acc.clearings, x, jr, 14)) continue;
      const r = rng.next();
      if (r < 0.28 && !isNearAnyRoad(x, jr, 36)) {
        const sc = rng.range(0.86, 1.16);
        if (placeVaried("snow_rock", SNOW_ROCKS, x, jr, 210, 118, sc, sc) && rng.chance(0.38)) {
          const ang = rng.range(0, Math.PI * 2);
          const sx = x + Math.cos(ang) * rng.range(28, 46);
          const sr = jr + Math.sin(ang) * rng.range(20, 34);
          if (!isNearAnyRoad(sx, sr, 20) && !isInsideClearing(acc.clearings, sx, sr, 10)) {
            placeVaried("snow_pebble", SNOW_PEBBLES, sx, sr, 148, 72);
          }
        }
      } else if (r < 0.56 && !isNearAnyRoad(x, jr, 26)) {
        const sc = rng.range(0.86, 1.12);
        placeVaried("snow_bush", SNOW_BUSHES, x, jr, 175, 86, sc, sc);
      } else if (r < 0.76 && !isNearAnyRoad(x, jr, 42)) {
        const sc = rng.range(0.88, 1.10);
        placeVaried("snow_log", SNOW_LOGS, x, jr, 235, 155, sc, sc);
      } else if (r < 0.94 && !isNearAnyRoad(x, jr, 20)) {
        placeVaried("snow_pebble", SNOW_PEBBLES, x, jr, 148, 72);
      } else if (!isNearAnyRoad(x, jr, 38) && rng.chance(0.35)) {
        placeVaried("snow_firewood", SNOW_FIREWOOD_IDS, x, jr, 280, 220);
      }
    }

    // Pass 2b-ii: Native Snow Highland Cairns & Ice Outcrop Landmarks (1-2 per chunk, >= 520px apart)
    if (SNOW_CAIRNS.length > 0) {
      const cairnCnt = rng.int(1, 2);
      const placedCairns: { x: number; row: number }[] = [];
      for (let c = 0; c < cairnCnt; c++) {
        for (let attempt = 0; attempt < 8; attempt++) {
          const cr = Math.round(southRow - rng.range(280, southRow - northRow - 280));
          const lanes = evalForkXs(cr);
          const anchor = lanes[Math.floor(lanes.length * 0.5)] ?? PLAY_ROAD_CENTER_X;
          const side = rng.chance(0.5) ? -1 : 1;
          const cx =
            c === 0
              ? clampX(anchor + side * (evalPathRadius(cr) + rng.range(48, 82)), 64)
              : rng.range(92, PLAY_CHUNK_WIDTH - 92);
          if (isNearAnyRoad(cx, cr, 30) || isInsideClearing(acc.clearings, cx, cr, 22)) continue;
          if (placedCairns.some(p => Math.hypot(p.x - cx, p.row - cr) < 520)) continue;
          if (placeVaried("snow_cairn", SNOW_CAIRNS, cx, cr, 520, 520)) {
            placedCairns.push({ x: cx, row: cr });
            break;
          }
        }
      }
    }

    // Pass 2b-iii: Unstructured mixed winter micro-pockets (1 sedge tuft + optional 1 heather + optional 1 pebble; never mono-species clumps)
    let snowPockets = 0;
    for (let attempt = 0; attempt < 190 && snowPockets < 56; attempt++) {
      const cx = rng.range(30, PLAY_CHUNK_WIDTH - 30);
      const cr = rng.range(northRow + 34, southRow - 34);
      if (isNearAnyRoad(cx, cr, 18) || isInsideClearing(acc.clearings, cx, cr, 8)) continue;
      if (evalOrganicPatchField(cx, cr, patchPhase) < 0.36) continue;

      if (!placeVaried("snow_tuft", SNOW_TUFTS, cx, cr, 135, 60)) continue;
      snowPockets++;

      if (rng.chance(0.58)) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = rng.range(20, 42);
        const hx = cx + Math.cos(ang) * rad;
        const hr = cr + Math.sin(ang) * rad * 0.78;
        if (!isNearAnyRoad(hx, hr, 18) && !isInsideClearing(acc.clearings, hx, hr, 8)) {
          placeVaried("snow_heather", SNOW_HEATHER, hx, hr, 175, 92);
        }
      }
      if (rng.chance(0.40)) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = rng.range(22, 44);
        const px = cx + Math.cos(ang) * rad;
        const pr = cr + Math.sin(ang) * rad * 0.78;
        if (!isNearAnyRoad(px, pr, 18) && !isInsideClearing(acc.clearings, px, pr, 8)) {
          placeVaried("snow_pebble", SNOW_PEBBLES, px, pr, 148, 76);
        }
      }
    }
    return;
  }

  if (biome === "undead") {
    // Pass 2b-i: 1 (50% chance 2, >= 720px apart) deliberate Wayside Ruined Burial Spot (no random gravestones/fences in open woods)
    const burialTarget = rng.chance(0.5) ? 2 : 1;
    const burialSpots: { x: number; row: number }[] = [];
    for (let c = 0; c < burialTarget; c++) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const cr = Math.round(southRow - rng.range(260, southRow - northRow - 260));
        const lanes = evalForkXs(cr);
        const anchor = lanes[Math.floor(lanes.length * 0.5)] ?? PLAY_ROAD_CENTER_X;
        const side = (c + attempt) % 2 === 0 ? -1 : 1;
        const cx = clampX(anchor + side * rng.range(122, 340), 96);
        if (isNearAnyRoad(cx, cr, 64) || isInsideClearing(acc.clearings, cx, cr, 38)) continue;
        if (burialSpots.some(b => Math.hypot(b.x - cx, b.row - cr) < 720)) continue;
        burialSpots.push({ x: cx, row: cr });

        placeVaried("undead_fence", UNDEAD_FENCES, cx + rng.range(-10, 10), cr - 28, 360, 260, undefined, undefined, true);
        const gCnt = rng.int(1, 2);
        for (let g = 0; g < gCnt; g++) {
          const gx = cx + (g === 0 ? rng.range(-26, -6) : rng.range(16, 36));
          const gr = cr + (g === 0 ? rng.range(4, 18) : rng.range(16, 32));
          placeVaried("undead_grave", UNDEAD_GRAVESTONES, gx, gr, 160, 0, undefined, undefined, true);
        }
        if (rng.chance(0.5)) {
          placeVaried("undead_bones", UNDEAD_BONES, cx + side * rng.range(28, 48), cr + rng.range(-8, 22), 340, 240);
        }
        const tx = cx + rng.range(-46, 46);
        const tr = cr + rng.range(-22, 38);
        if (!isNearAnyRoad(tx, tr, 20)) placeVaried("undead_tuft", UNDEAD_TUFTS, tx, tr, 155, 72);
        const mx = cx + rng.range(-48, 48);
        const mr = cr + rng.range(-28, 42);
        if (!isNearAnyRoad(mx, mr, 20)) placeVaried("undead_shroom", UNDEAD_SHROOMS, mx, mr, 165, 120);
        break;
      }
    }

    // Pass 2b-ii: Calm unstructured open-woods scatter (crypt-slate boulders, gnarled undergrowth, rare crypt bones max 3/chunk)
    let undeadBonesPlaced = 0;
    for (let s = 0; s < 62; s++) {
      const x = rng.range(42, PLAY_CHUNK_WIDTH - 42);
      const jr = rng.range(northRow + 42, southRow - 42);
      if (isInsideClearing(acc.clearings, x, jr, 16)) continue;
      if (burialSpots.some(b => Math.hypot(b.x - x, b.row - jr) < 92)) continue;
      const r = rng.next();
      if (r < 0.42 && !isNearAnyRoad(x, jr, 38)) {
        const sc = rng.range(0.86, 1.14);
        placeVaried("undead_rock", UNDEAD_ROCKS, x, jr, 215, 128, sc, sc);
      } else if (r < 0.86 && !isNearAnyRoad(x, jr, 26)) {
        const sc = rng.range(0.84, 1.10);
        placeVaried("undead_flora", UNDEAD_FLORA, x, jr, 172, 96, sc, sc);
      } else if (undeadBonesPlaced < 3 && !isNearAnyRoad(x, jr, 28)) {
        if (placeVaried("undead_bones", UNDEAD_BONES, x, jr, 320, 240)) undeadBonesPlaced++;
      }
    }

    // Pass 2b-iii: Calm organic ground pockets (1 withered tuft + at most 1 different-family companion; never dense mushroom clusters)
    let undeadPockets = 0;
    for (let attempt = 0; attempt < 170 && undeadPockets < 48; attempt++) {
      const cx = rng.range(30, PLAY_CHUNK_WIDTH - 30);
      const cr = rng.range(northRow + 34, southRow - 34);
      if (isNearAnyRoad(cx, cr, 20) || isInsideClearing(acc.clearings, cx, cr, 10)) continue;
      if (evalOrganicPatchField(cx, cr, patchPhase) < 0.36) continue;
      if (!placeVaried("undead_tuft", UNDEAD_TUFTS, cx, cr, 132, 60)) continue;
      undeadPockets++;

      const compRoll = rng.next();
      if (compRoll < 0.28) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = rng.range(20, 42);
        const mx = cx + Math.cos(ang) * rad;
        const mr = cr + Math.sin(ang) * rad * 0.78;
        if (!isNearAnyRoad(mx, mr, 18) && !isInsideClearing(acc.clearings, mx, mr, 8)) {
          placeVaried("undead_shroom", UNDEAD_SHROOMS, mx, mr, 160, 122);
        }
      } else if (compRoll < 0.55) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = rng.range(24, 46);
        const fx = cx + Math.cos(ang) * rad;
        const fr = cr + Math.sin(ang) * rad * 0.78;
        if (!isNearAnyRoad(fx, fr, 22) && !isInsideClearing(acc.clearings, fx, fr, 10)) {
          placeVaried("undead_flora", UNDEAD_FLORA, fx, fr, 172, 96, 0.88, 0.88);
        }
      }
    }
    return;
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

  // 3b) Sparse, biome-authentic human-scale world props (waystones, pastures, hollow logs, cairns, totems).
  if (WAYSTONE_IDS.length > 0 && rng.chance(0.68)) {
    const wr = Math.round(southRow - rng.range(360, southRow - northRow - 360));
    const lanes = evalForkXs(wr);
    const anchor = lanes[Math.floor(lanes.length * 0.5)] ?? PLAY_ROAD_CENTER_X;
    const rad = evalPathRadius(wr);
    const side = rng.chance(0.5) ? -1 : 1;
    const wx = clampX(anchor + side * (rad + rng.range(44, 68)), 56);
    if (!isNearAnyRoad(wx, wr, 28) && !isInsideClearing(acc.clearings, wx, wr, 16)) {
      pushProp(acc, rng.pick(WAYSTONE_IDS), wx, wr);
    }
  }

  if ((biome === "grasslands" || biome === "meadow") && SCARECROW_IDS.length > 0 && rng.chance(0.58)) {
    const sr = Math.round(southRow - rng.range(340, southRow - northRow - 340));
    const side = rng.chance(0.5) ? -1 : 1;
    const lanes = evalForkXs(sr);
    const anchor = lanes[Math.floor(lanes.length * 0.5)] ?? PLAY_ROAD_CENTER_X;
    const sx = clampX(anchor + side * rng.range(180, 390), 86);
    if (!isNearAnyRoad(sx, sr, 96) && !isInsideClearing(acc.clearings, sx, sr, 42)) {
      if (pushProp(acc, rng.pick(SCARECROW_IDS), sx, sr)) {
        if (WATTLE_FENCE_IDS.length > 0 && rng.chance(0.75)) {
          pushProp(acc, rng.pick(WATTLE_FENCE_IDS), sx + side * 66, sr + rng.range(-12, 16));
        }
      }
    }
  }

  if (biome === "woodland" || biome === "forest") {
    if (HOLLOW_LOG_IDS.length > 0) {
      const hollowTries = biome === "forest" ? 4 : 2;
      for (let h = 0; h < hollowTries; h++) {
        const hr = Math.round(southRow - rng.range(240, southRow - northRow - 240));
        const hx = rng.range(86, PLAY_CHUNK_WIDTH - 86);
        if (isNearAnyRoad(hx, hr, 64) || isInsideClearing(acc.clearings, hx, hr, 26)) continue;
        pushProp(acc, rng.pick(HOLLOW_LOG_IDS), hx, hr);
      }
    }
    if (STONE_CAIRN_IDS.length > 0 && rng.chance(0.52)) {
      const cr = Math.round(southRow - rng.range(320, southRow - northRow - 320));
      const cx = rng.range(92, PLAY_CHUNK_WIDTH - 92);
      if (!isNearAnyRoad(cx, cr, 68) && !isInsideClearing(acc.clearings, cx, cr, 28)) {
        pushProp(acc, rng.pick(STONE_CAIRN_IDS), cx, cr);
      }
    }
    if (FOREST_TOTEM_IDS.length > 0 && rng.chance(biome === "forest" ? 0.52 : 0.28)) {
      const tr = Math.round(southRow - rng.range(300, southRow - northRow - 300));
      const tx = rng.range(84, PLAY_CHUNK_WIDTH - 84);
      if (!isNearAnyRoad(tx, tr, 54) && !isInsideClearing(acc.clearings, tx, tr, 24)) {
        pushProp(acc, rng.pick(FOREST_TOTEM_IDS), tx, tr);
      }
    }
  }

  // 4) Natural Organic Grass Colonies & Wildflower Meadows:
  //    Grasslands, Meadow, Woodland & Deep Forest all get rich, dense, flowing colonies of mixed flora
  //    (plus woodland/forest-floor twigs, fallen branches & loose pebbles between trees).
  const grassBandStep = biome === "grasslands" || biome === "meadow" ? 26 : 36;
  const patchesPerBand = biome === "grasslands" ? 8 : biome === "meadow" ? 7 : 5;

  for (let row = southRow - 24; row > northRow + 24; row -= grassBandStep) {
    for (let p = 0; p < patchesPerBand; p++) {
      const cx = rng.range(26, PLAY_CHUNK_WIDTH - 26);
      const cr = row + rng.range(-14, 14);
      if (isNearAnyRoad(cx, cr, 16) || isInsideClearing(acc.clearings, cx, cr, 8)) continue;

      const field = evalOrganicPatchField(cx, cr, patchPhase);
      const threshold = biome === "grasslands" ? 0.30 : biome === "meadow" ? 0.32 : 0.34;
      if (field < threshold) continue;

      // Pick a cohesive patch theme (lush green grass colony, golden dry-grass pocket, wildflower ribbon, or forest litter)
      // while mixing 2-3 sibling sprites inside the colony so identical tufts don't look stamped.
      const themeRoll = rng.next();
      const isForestLitter = (biome === "woodland" || biome === "forest") && themeRoll < 0.18;
      const isDryPatch = !isForestLitter && themeRoll < (biome === "grasslands" ? 0.18 : 0.32);
      const isFlowerPatch =
        !isForestLitter &&
        !isDryPatch &&
        themeRoll < (biome === "grasslands" ? 0.36 : biome === "meadow" ? 0.44 : 0.48);

      const tuftCount =
        biome === "grasslands"
          ? rng.int(3, field > 0.62 ? 6 : 4)
          : rng.int(3, 5);

      for (let t = 0; t < tuftCount; t++) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = t === 0 ? 0 : rng.range(14, 36);
        const tx = cx + Math.cos(ang) * rad;
        const tr = cr + Math.sin(ang) * rad * 0.76;
        if (isNearAnyRoad(tx, tr, 15) || isInsideClearing(acc.clearings, tx, tr, 6)) continue;

        if (isForestLitter) {
          if (TWIG_AND_BRANCH_IDS.length > 0 && (t === 0 || rng.chance(0.55))) {
            pushProp(acc, rng.pick(TWIG_AND_BRANCH_IDS), tx, tr);
          } else if (SMALL_STONE_PROP_LIST.length > 0 && rng.chance(0.32)) {
            pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), tx, tr);
          } else if (GREEN_GRASS_IDS.length > 0) {
            pushProp(acc, rng.pick(GREEN_GRASS_IDS), tx, tr);
          }
        } else if (isFlowerPatch && FLOWER_IDS.length > 0 && (t === 0 || rng.chance(0.65))) {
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
 * Stamp a varied biome-authentic procedural roadside micro-landmark (pasture fence & scarecrow,
 * wrecked handcart, ancient waystone, woodcutter's hatchet stump, mossy stone cairn, or predator totem)
 * so every Bot's Grasslands & Forest road tells a distinct visual story.
 */
export function stampProceduralRoadsideLandmark(
  acc: StampAccumulator,
  rng: SeededRng,
  roadX: number,
  row: number,
  side: -1 | 1,
  biome: BiomeId
): void {
  const cx = clampX(roadX + side * rng.range(112, 174), 96);
  acc.clearings.push({ x: cx, row, rx: 102, ry: 88 });
  const isForested = biome === "woodland" || biome === "forest" || biome === "snow" || biome === "undead";
  if (biome === "desert" || biome === "snow" || biome === "undead") {
    const pal = getBiomeCampPalette(biome);
    const biomeTufts =
      biome === "desert" ? DESERT_TUFTS : biome === "snow" ? SNOW_TUFTS : UNDEAD_TUFTS;
    const biomeAccents =
      biome === "desert"
        ? [...DESERT_FLOWERS, ...DESERT_AGAVE, ...DESERT_SCRUB]
        : biome === "snow"
          ? [...SNOW_HEATHER, ...SNOW_BUSHES]
          : [...UNDEAD_SHROOMS, ...UNDEAD_FLORA];
    const biomePebbles =
      biome === "desert" ? DESERT_PEBBLES : biome === "snow" ? SNOW_PEBBLES : UNDEAD_BONES;
    const usedIds = new Set<string>();
    const pickDistinct = (list: readonly string[]): string | undefined => {
      if (list.length === 0) return undefined;
      const fresh = list.filter(id => !usedIds.has(id));
      const pool = fresh.length > 0 ? fresh : list;
      const id = rng.pick(pool);
      usedIds.add(id);
      return id;
    };
    const biomeRocks =
      biome === "desert" ? DESERT_ROCKS : biome === "snow" ? SNOW_ROCKS : UNDEAD_ROCKS;
    const scatterAccentFlora = (n: number) => {
      for (let i = 0; i < n; i++) {
        const fx = cx + rng.range(-48, 48);
        const fr = row + rng.range(-36, 40);
        if (biomeAccents.length > 0 && (i % 2 === 0 || biomeTufts.length === 0)) {
          const id = pickDistinct(biomeAccents);
          if (id) pushProp(acc, id, fx, fr);
        } else if (biomeTufts.length > 0) {
          const id = pickDistinct(biomeTufts);
          if (id) pushProp(acc, id, fx, fr);
        }
      }
    };
    const variant = rng.int(0, 4);
    if (variant === 0 && BROKEN_CART_IDS.length > 0) {
      // Wrecked caravan cart / winter sled-cart / forsaken plague cart + biome supplies & pebbles/bones
      acc.dirtMasks.push({ x: cx, row, rx: 56, ry: 42 });
      pushProp(acc, rng.pick(BROKEN_CART_IDS), cx + side * 6, row - 6, undefined, undefined, true);
      if (pal.supplies.length > 0) {
        pushProp(acc, rng.pick(pal.supplies), cx - side * 46, row + 24, undefined, undefined, true);
      }
      const pId = pickDistinct(biomePebbles);
      if (pId) pushProp(acc, pId, cx + side * 48, row + 30);
      scatterAccentFlora(3);
      return;
    }
    if (variant === 1 && STONE_CAIRN_IDS.length > 0) {
      // Interactive Holy Shrine Cairn + distinct flanking native boulders & native biome flora
      pushProp(acc, rng.pick(STONE_CAIRN_IDS), cx, row - 10, undefined, undefined, true);
      const b1 = pickDistinct(biomeRocks) ?? pickBiomeBoulder(rng, biome);
      const b2 = pickDistinct(biomeRocks) ?? pickBiomeBoulder(rng, biome);
      if (b1) pushProp(acc, b1, cx + side * 44, row + 16, undefined, undefined, true);
      if (b2 && rng.chance(0.65)) pushProp(acc, b2, cx - side * 40, row - 18, 0.85, 0.85, true);
      scatterAccentFlora(3);
      return;
    }
    if (variant === 2) {
      // Biome signature outpost: Desert Oasis Stop / Snow Fallen-Timber Clearing / Undead Ruined Burial Spot
      if (biome === "desert") {
        acc.dirtMasks.push({ x: cx, row, rx: 52, ry: 40 });
        pushProp(acc, pickBiomeTree(rng, "desert"), cx + side * 38, row - 28, undefined, undefined, true);
        if (DESERT_BONES.length > 0 && rng.chance(0.65)) {
          const bId = pickDistinct(DESERT_BONES);
          if (bId) pushProp(acc, bId, cx - side * 42, row + 24, undefined, undefined, true);
        }
        if (pal.racks.length > 0) pushProp(acc, rng.pick(pal.racks), cx - side * 12, row + 14, undefined, undefined, true);
        if (pal.supplies.length > 0) pushProp(acc, rng.pick(pal.supplies), cx + side * 26, row + 22, undefined, undefined, true);
        scatterAccentFlora(4);
      } else if (biome === "snow") {
        acc.dirtMasks.push({ x: cx, row, rx: 50, ry: 38 });
        if (HATCHET_STUMP_IDS.length > 0 && rng.chance(0.24)) {
          pushProp(acc, rng.pick(HATCHET_STUMP_IDS), cx - side * 18, row - 8, undefined, undefined, true);
        }
        if (pal.firewood.length > 0) pushProp(acc, rng.pick(pal.firewood), cx + side * 26, row + 14, undefined, undefined, true);
        if (SNOW_LOGS.length > 0) pushProp(acc, rng.pick(SNOW_LOGS), cx + side * 16, row - 42, undefined, undefined, true);
        pushProp(acc, pickBiomeTree(rng, "snow"), cx - side * 48, row - 24, undefined, undefined, true);
        scatterAccentFlora(3);
      } else {
        if (UNDEAD_FENCES.length > 0) pushProp(acc, rng.pick(UNDEAD_FENCES), cx - side * 6, row - 28, undefined, undefined, true);
        if (UNDEAD_GRAVESTONES.length > 0) {
          const g1 = pickDistinct(UNDEAD_GRAVESTONES);
          const g2 = pickDistinct(UNDEAD_GRAVESTONES);
          if (g1) pushProp(acc, g1, cx - side * 24, row + 8, undefined, undefined, true);
          if (g2) pushProp(acc, g2, cx + side * 24, row + 24, undefined, undefined, true);
        }
        if (UNDEAD_BONES.length > 0 && rng.chance(0.6)) {
          const bId = pickDistinct(UNDEAD_BONES);
          if (bId) pushProp(acc, bId, cx + side * 44, row - 8, undefined, undefined, true);
        }
        scatterAccentFlora(2);
      }
      return;
    }
    if (variant === 3) {
      // Rich Prospector Ore Outcrop + distinct flanking native boulders, pickaxe rock / warning stake & native pebbles
      const vId = pickOreVeinForBiome(rng, biome, true);
      const b1 = pickDistinct(biomeRocks) ?? pickBiomeBoulder(rng, biome);
      const b2 = pickDistinct(biomeRocks) ?? pickBiomeBoulder(rng, biome);
      if (vId) pushProp(acc, vId, cx, row - 6, undefined, undefined, true);
      if (b1) pushProp(acc, b1, cx + side * 44, row + 18, undefined, undefined, true);
      if (b2) pushProp(acc, b2, cx - side * 42, row - 18, 0.88, 0.88, true);
      if (PICKAXE_ROCK_ID && rng.chance(0.26)) {
        pushProp(acc, PICKAXE_ROCK_ID, cx - side * 40, row + 16, undefined, undefined, true);
      } else if (biome === "desert" && DESERT_BONES.length > 0) {
        const bId = pickDistinct(DESERT_BONES);
        if (bId) pushProp(acc, bId, cx - side * 40, row + 16, undefined, undefined, true);
      } else if (WARNING_STAKE_IDS.length > 0) {
        pushProp(acc, rng.pick(WARNING_STAKE_IDS), cx - side * 40, row + 16, undefined, undefined, true);
      }
      for (let i = 0; i < 2 && biomePebbles.length > 0; i++) {
        const pId = pickDistinct(biomePebbles);
        if (pId) pushProp(acc, pId, cx + rng.range(-44, 44), row + rng.range(18, 38));
      }
      scatterAccentFlora(2);
      return;
    }
    // Variant 4: Native Biome Waystone/Ruin/Gravestone + centerpiece & native flora
    const landmarkId =
      biome === "desert" && DESERT_RUINS.length > 0
        ? pickDistinct(DESERT_RUINS)
        : biome === "snow" && SNOW_CAIRNS.length > 0
          ? pickDistinct(SNOW_CAIRNS)
          : biome === "undead" && UNDEAD_GRAVESTONES.length > 0
            ? pickDistinct(UNDEAD_GRAVESTONES)
            : WAYSTONE_IDS.length > 0
              ? rng.pick(WAYSTONE_IDS)
              : undefined;
    if (landmarkId) {
      pushProp(acc, landmarkId, cx - side * 16, row - 8, undefined, undefined, true);
    }
    const centerProp =
      biome === "desert" && DESERT_CACTI.length > 0
        ? rng.pick(DESERT_CACTI)
        : pickBiomeTree(rng, biome);
    pushProp(acc, centerProp, cx + side * 42, row - 20, undefined, undefined, true);
    const bId = pickDistinct(biomeRocks) ?? pickBiomeBoulder(rng, biome);
    if (bId) pushProp(acc, bId, cx + side * 24, row + 24, undefined, undefined, true);
    scatterAccentFlora(3);
    return;
  }

  if (!isForested) {
    const variant = rng.int(0, 5);
    if (variant === 0 && (WATTLE_FENCE_IDS.length > 0 || SMALL_FENCE_IDS.length > 0)) {
      // Grasslands pasture fence + improvised scarecrow + wildflowers
      const fenceId = WATTLE_FENCE_IDS.length > 0 ? rng.pick(WATTLE_FENCE_IDS) : rng.pick(SMALL_FENCE_IDS);
      pushProp(acc, fenceId, cx - side * 14, row - 24, undefined, undefined, true);
      if (SCARECROW_IDS.length > 0) {
        pushProp(acc, rng.pick(SCARECROW_IDS), cx + side * 44, row + 6, undefined, undefined, true);
      } else if (SMALL_FENCE_IDS.length > 0) {
        pushProp(acc, rng.pick(SMALL_FENCE_IDS), cx - side * 10, row + 24, undefined, undefined, true);
      }
      if (FLOWER_IDS.length > 0) {
        for (let i = 0; i < 4; i++) {
          pushProp(acc, rng.pick(FLOWER_IDS), cx + rng.range(-40, 44), row + rng.range(-34, 38));
        }
      }
      if (YELLOW_DRY_GRASS_PROP_LIST.length > 0) {
        pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), cx - side * 36, row + 30);
      }
      return;
    }
    if (variant === 1 && BROKEN_CART_IDS.length > 0) {
      // Tipped roadside trader handcart + spilled supply crates & loose stones
      acc.dirtMasks.push({ x: cx, row, rx: 56, ry: 42 });
      pushProp(acc, rng.pick(BROKEN_CART_IDS), cx + side * 6, row - 6, undefined, undefined, true);
      if (CRATES_BARREL_IDS.length > 0) {
        pushProp(acc, rng.pick(CRATES_BARREL_IDS), cx - side * 46, row + 26, undefined, undefined, true);
      }
      if (SMALL_STONE_PROP_LIST.length > 0) {
        pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), cx + side * 48, row + 32);
      }
      return;
    }
    if (variant === 2 && WAYSTONE_IDS.length > 0) {
      // Weathered roadside milepost waystone + wildflowers & dry grass
      pushProp(acc, rng.pick(WAYSTONE_IDS), cx - side * 16, row - 8, undefined, undefined, true);
      if (BOULDER_IDS.length > 0 && rng.chance(0.55)) {
        pushProp(acc, rng.pick(BOULDER_IDS), cx + side * 36, row + 18, undefined, undefined, true);
      }
      for (let i = 0; i < 3 && FLOWER_IDS.length > 0; i++) {
        pushProp(acc, rng.pick(FLOWER_IDS), cx + rng.range(-38, 42), row + rng.range(-32, 36));
      }
      for (let i = 0; i < 2 && YELLOW_DRY_GRASS_PROP_LIST.length > 0; i++) {
        pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), cx + rng.range(-44, 44), row + rng.range(-30, 34));
      }
      return;
    }
    if (variant === 3 && (HATCHET_STUMP_IDS.length > 0 || FIREWOOD_IDS.length > 0)) {
      // Woodcutter's roadside chopping stump w/ embedded hatchet & firewood stack
      acc.dirtMasks.push({ x: cx, row, rx: 48, ry: 38 });
      if (HATCHET_STUMP_IDS.length > 0 && rng.chance(0.22)) {
        pushProp(acc, rng.pick(HATCHET_STUMP_IDS), cx - side * 18, row - 10, undefined, undefined, true);
      }
      if (FIREWOOD_IDS.length > 0) {
        pushProp(acc, rng.pick(FIREWOOD_IDS), cx + side * 24, row + 12, undefined, undefined, true);
      }
      if (LOG_IDS.length > 0) {
        pushProp(acc, rng.pick(LOG_IDS), cx - side * 28, row + 30, undefined, undefined, true);
      }
      if (BIRCH_TREES.length > 0 && rng.chance(0.68)) {
        pushProp(acc, rng.pick(BIRCH_TREES), cx + side * 60, row - 32, undefined, undefined, true);
      }
      return;
    }
    if (variant === 4 && STONE_CAIRN_IDS.length > 0) {
      // Trail stone cairn + small stones & dry grass tufts
      pushProp(acc, rng.pick(STONE_CAIRN_IDS), cx, row - 10, undefined, undefined, true);
      for (let i = 0; i < 2 && SMALL_STONE_PROP_LIST.length > 0; i++) {
        pushProp(acc, rng.pick(SMALL_STONE_PROP_LIST), cx - side * (32 + i * 20), row + (i === 0 ? -24 : 26));
      }
      for (let i = 0; i < 3 && YELLOW_DRY_GRASS_PROP_LIST.length > 0; i++) {
        pushProp(acc, rng.pick(YELLOW_DRY_GRASS_PROP_LIST), cx + rng.range(-44, 44), row + rng.range(-36, 38));
      }
      return;
    }
  } else {
    const variant = rng.int(0, 4);
    if (variant === 0 && (HATCHET_STUMP_IDS.length > 0 || FIREWOOD_IDS.length > 0)) {
      // Forest woodcutter clearing: chopping stump w/ embedded hatchet, firewood & hollow mossy log
      acc.dirtMasks.push({ x: cx, row, rx: 52, ry: 40 });
      if (HATCHET_STUMP_IDS.length > 0 && rng.chance(0.24)) {
        pushProp(acc, rng.pick(HATCHET_STUMP_IDS), cx - side * 16, row - 8, undefined, undefined, true);
      }
      if (FIREWOOD_IDS.length > 0) {
        pushProp(acc, rng.pick(FIREWOOD_IDS), cx + side * 26, row + 14, undefined, undefined, true);
      }
      if (HOLLOW_LOG_IDS.length > 0) {
        pushProp(acc, rng.pick(HOLLOW_LOG_IDS), cx + side * 18, row - 46, undefined, undefined, true);
      }
      return;
    }
    if (variant === 1 && STONE_CAIRN_IDS.length > 0) {
      // Mossy forest shrine / cairn + boulders & wildflowers
      pushProp(acc, rng.pick(STONE_CAIRN_IDS), cx, row - 10, undefined, undefined, true);
      if (BOULDER_IDS.length > 0) {
        pushProp(acc, rng.pick(BOULDER_IDS), cx + side * 44, row + 18, undefined, undefined, true);
      }
      for (let i = 0; i < 3 && FLOWER_IDS.length > 0; i++) {
        pushProp(acc, rng.pick(FLOWER_IDS), cx + rng.range(-42, 42), row + rng.range(-30, 36));
      }
      return;
    }
    if (variant === 2 && FOREST_TOTEM_IDS.length > 0) {
      // Predator territory marker: hunter snare / bone totem + hollow mossy log & bushes
      pushProp(acc, rng.pick(FOREST_TOTEM_IDS), cx - side * 14, row - 8, undefined, undefined, true);
      if (HOLLOW_LOG_IDS.length > 0) {
        pushProp(acc, rng.pick(HOLLOW_LOG_IDS), cx + side * 34, row + 24, undefined, undefined, true);
      }
      if (BUSH_IDS.length > 0) {
        pushProp(acc, rng.pick(BUSH_IDS), cx - side * 42, row + 22, undefined, undefined, true);
      }
      return;
    }
    if (variant === 3 && WAYSTONE_IDS.length > 0) {
      // Ancient mossy forest waystone + hollow log & shade tree
      pushProp(acc, rng.pick(WAYSTONE_IDS), cx - side * 16, row - 6, undefined, undefined, true);
      if (HOLLOW_LOG_IDS.length > 0) {
        pushProp(acc, rng.pick(HOLLOW_LOG_IDS), cx + side * 38, row + 24, undefined, undefined, true);
      }
      pushProp(acc, pickBiomeTree(rng, biome), cx + side * 52, row - 34, undefined, undefined, true);
      return;
    }
  }

  // Fallback: lone shade tree + wildflower & golden dry-grass pocket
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

/**
 * Stateful anti-repeat asset picker: guarantees adjacent placements around ponds, lakes, tributaries,
 * and riverbanks never repeat the exact same sprite variant back-to-back.
 */
function makeNoRepeatPicker(rng: SeededRng) {
  const lastByKey = new Map<string, string>();
  let lastGlobal = "";
  return (key: string, primary: readonly string[], fallback: readonly string[] = []): string | null => {
    const pValid = primary.filter(id => VALID_PROP_IDS.has(id));
    const pool = pValid.length > 0 ? pValid : fallback.filter(id => VALID_PROP_IDS.has(id));
    if (pool.length === 0) return null;
    if (pool.length === 1) {
      lastByKey.set(key, pool[0]);
      lastGlobal = pool[0];
      return pool[0];
    }
    const prevKey = lastByKey.get(key) ?? "";
    const filtered = pool.filter(id => id !== prevKey && id !== lastGlobal);
    const choices = filtered.length > 0 ? filtered : pool.filter(id => id !== prevKey);
    const chosen = choices.length > 0 ? choices[rng.int(0, choices.length - 1)] : pool[rng.int(0, pool.length - 1)];
    lastByKey.set(key, chosen);
    lastGlobal = chosen;
    return chosen;
  };
}

/** Native biome shoreline & riverbank outer-verge asset pools (trees, shrubs, flowers/accents, rocks, pebbles). */
function getBiomeShoreFloraPools(biome: BiomeId): {
  trees: readonly string[];
  shrubs: readonly string[];
  accents: readonly string[];
  rocks: readonly string[];
  pebbles: readonly string[];
} {
  if (biome === "desert") {
    return {
      trees: DESERT_TREES,
      shrubs: [...DESERT_AGAVE, ...DESERT_SCRUB],
      accents: [...DESERT_FLOWERS, ...DESERT_TUFTS],
      rocks: DESERT_ROCKS,
      pebbles: DESERT_PEBBLES,
    };
  }
  if (biome === "snow") {
    return {
      trees: SNOW_TREES,
      shrubs: SNOW_BUSHES,
      accents: [...SNOW_HEATHER, ...SNOW_TUFTS],
      rocks: SNOW_ROCKS,
      pebbles: SNOW_PEBBLES,
    };
  }
  if (biome === "undead") {
    return {
      trees: UNDEAD_TREES,
      shrubs: UNDEAD_FLORA,
      accents: [...UNDEAD_SHROOMS, ...UNDEAD_TUFTS],
      rocks: UNDEAD_ROCKS,
      pebbles: UNDEAD_BONES,
    };
  }
  const tempTrees = BIRCH_TREES.length > 0 ? BIRCH_TREES : ALL_CATALOG_PROPS.filter(p => isTemperateProp(p) && p.kind === "tree").map(p => p.id);
  return {
    trees: tempTrees,
    shrubs: BUSH_IDS,
    accents: FLOWER_IDS,
    rocks: BOULDER_IDS,
    pebbles: SMALL_STONE_PROP_LIST,
  };
}

/**
 * Slice 11: Stamp an off-road Pond or Lake (including optional river-feeding tributary) with biome water props,
 * optional wooden dock/rod post, reachable 50%-opacity fishing spots, anti-repeat shoreline dressing,
 * and native biome outer-bank trees, shrubs, flowers, and rocks.
 */
export function stampPondAndScenery(
  acc: StampAccumulator,
  rng: SeededRng,
  pond: GroundPondMask,
  biome: BiomeId,
  opts: {
    roadX: number;
    includeDock?: boolean;
    includeRodPost?: boolean;
    fishSpotCount?: number;
    offRoad01?: number;
  }
): void {
  acc.ponds.push(pond);
  // Reserve full water + wet shoreline margin so random biome scatter never sprouts inside the basin.
  acc.clearings.push({
    x: pond.x,
    row: pond.row,
    rx: pond.rx + 42,
    ry: pond.ry + 38,
  });
  if (pond.tributary) {
    const tb = pond.tributary;
    for (let s = 1; s <= 4; s++) {
      const u = s / 5;
      const inv = 1 - u;
      const tx = inv * inv * tb.fromX + 2 * inv * u * tb.ctrlX + u * u * tb.toX;
      const tRow = inv * inv * tb.fromRow + 2 * inv * u * tb.ctrlRow + u * u * tb.toRow;
      acc.clearings.push({ x: Math.round(tx), row: Math.round(tRow), rx: tb.halfWidth + 24, ry: tb.halfWidth + 24 });
    }
  }

  const bTag = biome === "desert" || biome === "snow" || biome === "undead" ? biome : "temperate";
  const pickNR = makeNoRepeatPicker(rng);
  const WATER_PROP_POOLS = {
    dock: bTag === "temperate" ? ["prop-pond-dock-b"] : [`prop-${bTag}-dock-a`, `prop-${bTag}-dock-b`, `prop-${bTag}-dock-c`],
    rod: ["prop-rod-dock-b"],
    spot:
      bTag === "temperate"
        ? ["prop-fish-spot-temperate-a", "prop-fish-spot"]
        : bTag === "desert"
          ? ["prop-fish-spot-desert-b"]
          : bTag === "snow"
            ? ["prop-fish-spot-snow-c"]
            : ["prop-fish-spot-undead-b"],
    lilypads:
      bTag === "temperate"
        ? ["prop-pond-lilypads-a", "prop-pond-lilypads-b", "prop-pond-lilypads-c"]
        : bTag === "undead"
          ? ["prop-undead-lilypads-a", "prop-undead-lilypads-c"]
          : [`prop-${bTag}-lilypads-a`, `prop-${bTag}-lilypads-b`, `prop-${bTag}-lilypads-c`],
    reeds: bTag === "temperate" ? ["prop-pond-reeds-a", "prop-pond-reeds-b", "prop-pond-reeds-c"] : [`prop-${bTag}-reeds-a`, `prop-${bTag}-reeds-b`, `prop-${bTag}-reeds-c`],
    stones:
      bTag === "desert"
        ? [...DESERT_PEBBLES, ...DESERT_ROCKS]
        : bTag === "temperate"
          ? ["prop-pond-stones-a", "prop-pond-stones-b", "prop-pond-stones-c"]
          : [`prop-${bTag}-water-stones-a`, `prop-${bTag}-water-stones-b`, `prop-${bTag}-water-stones-c`],
    log:
      bTag === "temperate"
        ? ["prop-pond-log-a", "prop-pond-log-b", "prop-pond-log-c"]
        : bTag === "desert"
          ? ["prop-desert-driftwood-a", "prop-desert-driftwood-c"]
          : [`prop-${bTag}-driftwood-a`, `prop-${bTag}-driftwood-b`, `prop-${bTag}-driftwood-c`],
  } as const;
  const FALLBACKS: Record<keyof typeof WATER_PROP_POOLS, readonly string[]> = {
    dock: ["prop-pond-dock-b"],
    rod: ["prop-rod-dock-b"],
    spot: ["prop-fish-spot"],
    lilypads: ["prop-pond-lilypads-a", "prop-pond-lilypads-b", "prop-pond-lilypads-c"],
    reeds: ["prop-pond-reeds-a", "prop-pond-reeds-b", "prop-pond-reeds-c"],
    stones: bTag === "desert" ? [...DESERT_PEBBLES, ...DESERT_ROCKS] : ["prop-pond-stones-a", "prop-pond-stones-b", "prop-pond-stones-c"],
    log: ["prop-pond-log-a", "prop-pond-log-b", "prop-pond-log-c"],
  };
  const pickWaterProp = (key: keyof typeof WATER_PROP_POOLS): string | null =>
    pickNR(key, WATER_PROP_POOLS[key], FALLBACKS[key]);

  const sizeScale = Math.max(0.85, Math.min(2.6, Math.hypot(pond.rx, pond.ry) / 106));
  const towardRoadSign: -1 | 1 = opts.roadX >= pond.x ? 1 : -1;
  const dockId = opts.includeDock === true ? pickWaterProp("dock") : null;
  const rodId = opts.includeRodPost ? pickWaterProp("rod") : null;
  if (dockId) {
    const dockX = pond.x + towardRoadSign * Math.round(pond.rx * 0.78);
    const dockRow = pond.row + Math.round(rng.range(-pond.ry * 0.16, pond.ry * 0.16));
    acc.placements.push([dockId, Math.round(dockX), Math.round(dockRow)]);
    if (rodId) {
      const postX = dockX + towardRoadSign * 38;
      const postRow = dockRow + 18;
      acc.placements.push([rodId, Math.round(postX), Math.round(postRow)]);
    }
  } else if (rodId) {
    const postX = pond.x + towardRoadSign * (pond.rx + 24);
    acc.placements.push([rodId, Math.round(postX), Math.round(pond.row + 12)]);
  }

  // Reachable fishing spots along road-facing shoreline (0..2 normally, scaled by pond size & distance from road)
  const spotCount = Math.max(0, Math.min(3, opts.fishSpotCount ?? 1));
  const size01 =
    pond.sizeClass === "lake" ? 1 : pond.sizeClass === "large" ? 0.72 : pond.sizeClass === "medium" ? 0.38 : 0.08;
  const offRoad01 = Math.max(0, Math.min(1, opts.offRoad01 ?? 0));
  const debrisChance = 0.09 + size01 * 0.08 + offRoad01 * 0.09;
  for (let s = 0; s < spotCount; s++) {
    const spotId = pickWaterProp("spot");
    if (!spotId) break;
    const baseAng = towardRoadSign > 0 ? 0 : Math.PI;
    const spread = spotCount === 1 ? 0 : ((s / (spotCount - 1)) - 0.5) * 1.55;
    const ang = baseAng + spread + rng.range(-0.12, 0.12);
    const inset = dockId ? 0.74 : 0.80;
    const sx = pond.x + Math.cos(ang) * Math.max(pond.rx - 28, pond.rx * inset);
    const sRow = pond.row + Math.sin(ang) * Math.max(pond.ry - 24, pond.ry * inset);
    const rxSpot = Math.round(sx);
    const rRowSpot = Math.round(sRow);
    acc.placements.push([spotId, rxSpot, rRowSpot]);
    if (rng.chance(debrisChance)) {
      const debrisLogId = pickWaterProp("log");
      if (debrisLogId) {
        acc.placements.push([debrisLogId, rxSpot, rRowSpot - 1, 0.72, 0.72]);
      }
    }
  }

  // Floating lily pads / desert pads / snow ice floes scaled to basin area (anti-repeat)
  const padCount = Math.round(rng.int(2, 4) * sizeScale);
  for (let i = 0; i < padCount; i++) {
    const padId = biome === "snow"
      ? pickNR("lilypads", ["prop-snow-lilypads-a", "prop-snow-lilypads-b", "prop-snow-lilypads-c"])
      : pickWaterProp("lilypads");
    if (!padId) break;
    const ang = (i / Math.max(1, padCount)) * Math.PI * 2 + rng.range(-0.35, 0.35);
    const rad = rng.range(0.24, 0.68);
    const lx = pond.x + Math.cos(ang) * pond.rx * rad;
    const lRow = pond.row + Math.sin(ang) * pond.ry * rad;
    const sc = +rng.range(0.86, 1.14).toFixed(2);
    acc.placements.push([padId, Math.round(lx), Math.round(lRow), sc, sc]);
  }

  // Evenly distributed anti-repeat shoreline reeds & wet stones around perimeter (keeping casting approach open)
  const shoreSlots = Math.max(6, Math.round((biome === "snow" ? 6 : 10) * sizeScale));
  const angOffset = rng.range(0, Math.PI * 2);
  for (let i = 0; i < shoreSlots; i++) {
    const ang = angOffset + (i / shoreSlots) * Math.PI * 2 + rng.range(-0.16, 0.16);
    const facingRoad = Math.cos(ang) * towardRoadSign > 0.70 && Math.abs(Math.sin(ang)) < 0.44;
    if (facingRoad) continue;
    const useStone = i % 3 === 1 || (biome === "snow" && i % 2 === 1);
    const propId = useStone ? pickWaterProp("stones") : pickWaterProp("reeds");
    if (!propId) continue;
    const px = pond.x + Math.cos(ang) * (pond.rx + rng.range(3, 17));
    const pRow = pond.row + Math.sin(ang) * (pond.ry + rng.range(3, 15));
    if (px < 24 || px > PLAY_CHUNK_WIDTH - 24) continue;
    const sc = +rng.range(0.84, 1.14).toFixed(2);
    acc.placements.push([propId, Math.round(px), Math.round(pRow), sc, sc]);
  }

  // Occasional driftwood log(s) along the back shore (up to 2 on lakes, anti-repeat)
  const logTarget = pond.sizeClass === "lake" ? 2 : rng.chance(0.58) ? 1 : 0;
  for (let li = 0; li < logTarget; li++) {
    const logId = pickWaterProp("log");
    if (!logId) break;
    const logAng = (towardRoadSign > 0 ? Math.PI * 0.82 : Math.PI * 0.18) + (li === 1 ? 0.58 : 0);
    const lx = pond.x + Math.cos(logAng) * pond.rx * 0.86;
    const lRow = pond.row + Math.sin(logAng) * pond.ry * 0.86;
    acc.placements.push([logId, Math.round(lx), Math.round(lRow)]);
  }

  // Dress river-feeding tributary stream banks with alternating biome reeds & wet stones (anti-repeat)
  if (pond.tributary) {
    const tb = pond.tributary;
    const tribSlots = 4;
    for (let s = 0; s < tribSlots; s++) {
      const u = 0.20 + (s / (tribSlots - 1)) * 0.62;
      const inv = 1 - u;
      const cx = inv * inv * tb.fromX + 2 * inv * u * tb.ctrlX + u * u * tb.toX;
      const cRow = inv * inv * tb.fromRow + 2 * inv * u * tb.ctrlRow + u * u * tb.toRow;
      const bankSide = s % 2 === 0 ? -1 : 1;
      const propId = s % 2 === 0 ? pickWaterProp("reeds") : pickWaterProp("stones");
      if (!propId) continue;
      const bx = Math.round(cx + bankSide * (tb.halfWidth + rng.range(5, 13)));
      const bRow = Math.round(cRow + rng.range(-6, 6));
      if (bx >= 24 && bx <= PLAY_CHUNK_WIDTH - 24) {
        acc.placements.push([propId, bx, bRow]);
      }
    }
  }

  // Native biome outer-bank flora & rock ring (palms/agave in Desert, pines/heather in Snow, deadwood/shrooms in Undead, birch/bushes/flowers in Temperate)
  const flora = getBiomeShoreFloraPools(biome);
  const outerSlots = Math.max(5, Math.round(7 * sizeScale));
  const outerStart = rng.range(0, Math.PI * 2);
  for (let i = 0; i < outerSlots; i++) {
    const ang = outerStart + (i / outerSlots) * Math.PI * 2 + rng.range(-0.18, 0.18);
    // Keep road-facing fishing approach completely unobstructed
    const facingRoad = Math.cos(ang) * towardRoadSign > 0.56 && Math.abs(Math.sin(ang)) < 0.54;
    if (facingRoad) continue;
    const distMult = rng.range(1.16, 1.38);
    const fx = Math.round(pond.x + Math.cos(ang) * (pond.rx * distMult + 12));
    const fRow = Math.round(pond.row + Math.sin(ang) * (pond.ry * distMult + 10));
    if (fx < 34 || fx > PLAY_CHUNK_WIDTH - 34) continue;
    if (Math.abs(fx - opts.roadX) < 76) continue;

    const slotKind = i % 4;
    const chosenId =
      slotKind === 0
        ? pickNR("outer_tree", flora.trees)
        : slotKind === 1
          ? pickNR("outer_shrub", flora.shrubs, flora.accents)
          : slotKind === 2
            ? pickNR("outer_rock", flora.rocks, flora.pebbles)
            : pickNR("outer_accent", flora.accents, flora.pebbles);
    if (chosenId) {
      pushProp(acc, chosenId, fx, fRow, undefined, undefined, slotKind === 0 || slotKind === 2);
    }
  }
}

/**
 * Slice 11: Stamp a meandering east-west River with flat bridge/ford decks at every road crossing,
 * riverbank clearings, anti-repeat biome reeds/stones/lilypads, native biome outer-verge flora, and fishing spots.
 */
export function stampRiverAndCrossings(
  acc: StampAccumulator,
  rng: SeededRng,
  river: GroundRiverSpec,
  biome: BiomeId
): void {
  acc.river = river;
  const bTag = biome === "desert" || biome === "snow" || biome === "undead" ? biome : "temperate";
  const pickNR = makeNoRepeatPicker(rng);
  const BRIDGES = bTag === "temperate" ? ["prop-river-bridge-b"] : [`prop-${bTag}-bridge-a`, `prop-${bTag}-bridge-b`, `prop-${bTag}-bridge-c`];
  const FORDS =
    bTag === "temperate"
      ? ["prop-temperate-ford-a"]
      : bTag === "snow"
        ? ["prop-snow-ford-a", "prop-snow-ford-c"]
        : bTag === "undead"
          ? ["prop-undead-ford-b"]
          : [];
  const SPOTS =
    bTag === "temperate"
      ? ["prop-fish-spot-temperate-a", "prop-fish-spot"]
      : bTag === "desert"
        ? ["prop-fish-spot-desert-b"]
        : bTag === "snow"
          ? ["prop-fish-spot-snow-c"]
          : ["prop-fish-spot-undead-b"];
  const RODS = ["prop-rod-dock-b"] as const;
  const REEDS = bTag === "temperate" ? ["prop-pond-reeds-a", "prop-pond-reeds-b", "prop-pond-reeds-c"] : [`prop-${bTag}-reeds-a`, `prop-${bTag}-reeds-b`, `prop-${bTag}-reeds-c`];
  const STONES =
    bTag === "desert"
      ? [...DESERT_PEBBLES, ...DESERT_ROCKS]
      : bTag === "temperate"
        ? ["prop-pond-stones-a", "prop-pond-stones-b", "prop-pond-stones-c"]
        : [`prop-${bTag}-water-stones-a`, `prop-${bTag}-water-stones-b`, `prop-${bTag}-water-stones-c`];
  const STONE_FALLBACK = bTag === "desert" ? DESERT_PEBBLES : ["prop-pond-stones-a", "prop-pond-stones-b", "prop-pond-stones-c"];
  const LILYPADS =
    bTag === "temperate"
      ? ["prop-pond-lilypads-a", "prop-pond-lilypads-b", "prop-pond-lilypads-c"]
      : bTag === "undead"
        ? ["prop-undead-lilypads-a", "prop-undead-lilypads-c"]
        : [`prop-${bTag}-lilypads-a`, `prop-${bTag}-lilypads-b`, `prop-${bTag}-lilypads-c`];
  const LOGS =
    bTag === "temperate"
      ? ["prop-pond-log-a", "prop-pond-log-b", "prop-pond-log-c"]
      : bTag === "desert"
        ? ["prop-desert-driftwood-a", "prop-desert-driftwood-c"]
        : [`prop-${bTag}-driftwood-a`, `prop-${bTag}-driftwood-b`, `prop-${bTag}-driftwood-c`];
  const flora = getBiomeShoreFloraPools(biome);

  // Reserve periodic clearings across the entire river span so biome scatter never drops trees in the channel.
  for (let x = 40; x <= PLAY_CHUNK_WIDTH - 40; x += 68) {
    const rRow = evalRiverCenterRow(river, x);
    acc.clearings.push({
      x,
      row: rRow,
      rx: 56,
      ry: river.halfWidth + 46,
    });
  }

  for (let i = 0; i < river.crossings.length; i++) {
    const cr = river.crossings[i];
    if (bTag === "desert" && cr.kind === "ford") {
      // Owner confirmed: build Desert river fords from regular Desert stones/pebbles instead of retired desert wet-ford sprite.
      const fordStones = [...DESERT_PEBBLES, ...DESERT_ROCKS];
      const steps = 5;
      for (let st = 0; st < steps; st++) {
        const u = steps <= 1 ? 0 : (st / (steps - 1)) * 2 - 1;
        const sRow = Math.round(cr.row + u * river.halfWidth * 0.72);
        const sx = Math.round(cr.x + (st % 2 === 0 ? -1 : 1) * rng.range(5, 11));
        const stoneId = pickNR("desert_ford_stone", fordStones, DESERT_PEBBLES);
        if (stoneId) {
          const sc = +rng.range(0.78, 0.92).toFixed(2);
          acc.placements.push([stoneId, sx, sRow, sc, sc]);
        }
      }
    } else {
      const deckId = cr.kind === "bridge"
        ? pickNR("bridge", BRIDGES, ["prop-river-bridge-b"])
        : pickNR("ford", FORDS, ["prop-temperate-ford-a"]);
      if (deckId) {
        const deckH = PROP_BY_ID.get(deckId)?.height ?? (cr.kind === "bridge" ? 112 : 128);
        const sy = +Math.max(0.95, Math.min(1.38, (river.halfWidth * 2 + 34) / deckH)).toFixed(2);
        acc.placements.push([deckId, Math.round(cr.x), Math.round(cr.row), 1, sy]);
      }
    }

    // Add sparse reachable fishing spots flanking the bridge/ford (2× less fertile than before; 14% Floating Debris)
    const firstSide: -1 | 1 = rng.chance(0.5) ? -1 : 1;
    const riverSides: (-1 | 1)[] = [];
    if (rng.chance(0.68)) riverSides.push(firstSide);
    if (rng.chance(0.18)) riverSides.push((firstSide * -1) as -1 | 1);
    for (const side of riverSides) {
      const spotId = pickNR("spot", SPOTS, ["prop-fish-spot"]);
      if (!spotId) break;
      const fx = Math.max(84, Math.min(PLAY_CHUNK_WIDTH - 84, Math.round(cr.x + side * rng.range(78, 128))));
      const fRow = Math.round(evalRiverCenterRow(river, fx) + rng.range(-river.halfWidth * 0.35, river.halfWidth * 0.35));
      acc.placements.push([spotId, fx, fRow]);
      if (rng.chance(0.14)) {
        const logId = pickNR("log", LOGS, ["prop-pond-log-a", "prop-pond-log-b", "prop-pond-log-c"]);
        if (logId) {
          acc.placements.push([logId, fx, fRow - 1, 0.72, 0.72]);
        }
      }
    }

    // Exploration reward: place 1–2 far-west and 1–2 far-east river fishing/debris spots well off the road!
    const farZones: readonly [number, number][] = [
      [78, 330],
      [950, 1202],
    ];
    for (let zi = 0; zi < farZones.length; zi++) {
      const [zMin, zMax] = farZones[zi];
      const farCount = rng.chance(0.55) ? 2 : 1;
      let prevFx = -999;
      for (let fi = 0; fi < farCount; fi++) {
        const spotId = pickNR("spot", SPOTS, ["prop-fish-spot"]);
        if (!spotId) break;
        const span = (zMax - zMin) / farCount;
        const fx = Math.round(rng.range(zMin + fi * span + 10, zMin + (fi + 1) * span - 10));
        if (Math.abs(fx - cr.x) < 210 || Math.abs(fx - prevFx) < 92) continue;
        prevFx = fx;
        const fRow = Math.round(evalRiverCenterRow(river, fx) + rng.range(-river.halfWidth * 0.34, river.halfWidth * 0.34));
        acc.placements.push([spotId, fx, fRow]);
        if (rng.chance(0.36)) {
          const logId = pickNR("log", LOGS, ["prop-pond-log-a", "prop-pond-log-b", "prop-pond-log-c"]);
          if (logId) {
            acc.placements.push([logId, fx, fRow - 1, 0.76, 0.76]);
          }
        }
      }
    }

    // Rare Angler's Rod Post beside the south approach of a river crossing (12% chance)
    if (i === 0 && rng.chance(0.12)) {
      const rodId = pickNR("rod", RODS, ["prop-rod-dock-b"]);
      if (rodId) {
        const side = rng.chance(0.5) ? -1 : 1;
        const px = Math.max(76, Math.min(PLAY_CHUNK_WIDTH - 76, Math.round(cr.x + side * 66)));
        const pRow = Math.round(evalRiverCenterRow(river, px) + river.halfWidth + 24);
        acc.placements.push([rodId, px, pRow]);
      }
    }
  }

  // Dress riverbanks organically with anti-repeat reeds, mossy stones, lily pads & outer biome verge flora
  const stepX = 112;
  let vergeIdx = 0;
  for (let x = 68; x < PLAY_CHUNK_WIDTH - 68; x += stepX) {
    const jitterX = Math.round(x + rng.range(-26, 26));
    const nearCrossing = river.crossings.some(cr => Math.abs(jitterX - cr.x) < cr.halfWidth + 50);
    if (nearCrossing) continue;
    const cRow = evalRiverCenterRow(river, jitterX);
    const bankSign = vergeIdx % 2 === 0 ? -1 : 1;
    vergeIdx++;
    const bankRow = Math.round(cRow + bankSign * (river.halfWidth + rng.range(6, 17)));
    if (rng.chance(biome === "snow" ? 0.38 : 0.72)) {
      const reedId = pickNR("reeds", REEDS, ["prop-pond-reeds-a", "prop-pond-reeds-b", "prop-pond-reeds-c"]);
      if (reedId) {
        const sc = +rng.range(0.84, 1.14).toFixed(2);
        acc.placements.push([reedId, jitterX, bankRow, sc, sc]);
      }
    }
    if (rng.chance(0.46)) {
      const stId = pickNR("stones", STONES, STONE_FALLBACK);
      if (stId) {
        const sRow = Math.round(cRow - bankSign * (river.halfWidth + rng.range(6, 16)));
        acc.placements.push([stId, jitterX + Math.round(rng.range(-18, 18)), sRow]);
      }
    }
    if (rng.chance(0.24)) {
      const padId = biome === "snow"
        ? pickNR("lilypads", ["prop-snow-lilypads-a", "prop-snow-lilypads-b", "prop-snow-lilypads-c"])
        : pickNR("lilypads", LILYPADS, ["prop-pond-lilypads-a", "prop-pond-lilypads-b", "prop-pond-lilypads-c"]);
      if (padId) {
        acc.placements.push([padId, jitterX, Math.round(cRow + rng.range(-10, 10))]);
      }
    }
    // Outer biome verge dressing (native trees, shrubs, flowers, rocks) with anti-repeat
    const outerRow = Math.round(cRow + bankSign * (river.halfWidth + rng.range(28, 46)));
    const vergeKind = vergeIdx % 3;
    const outerId =
      vergeKind === 0
        ? pickNR("river_tree", flora.trees, flora.shrubs)
        : vergeKind === 1
          ? pickNR("river_shrub", flora.shrubs, flora.accents)
          : pickNR("river_rock", flora.rocks, flora.pebbles);
    if (outerId && rng.chance(0.75)) {
      pushProp(acc, outerId, jitterX + Math.round(rng.range(-16, 16)), outerRow, undefined, undefined, vergeKind !== 1);
    }
  }
}
