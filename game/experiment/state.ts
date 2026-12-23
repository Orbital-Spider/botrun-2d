import { getQuality, qualityMult, arrowQualityBonus, type Quality } from "./quality";
import { Bag } from "./bag";
import type { Action, MobKind, MobSheetSpec } from "./data/creatures";
import {
  ARROW_DMG_BONUS,
  type ActorSheet,
  BOW_SHOT_ABILITY,
  DEFAULT_BAG_CAPACITY,
  type DiscoveryCtx,
  type EnchantLevel,
  type EquippedEnchantsMap,
  type EquippedQualityMap,
  type EquippedMap,
  type HudArtifactKey,
  ITEMS,
  type ItemDef,
  type ItemStats,
  LOOT,
  type WeaponAbility,
  getWeaponAbility,
  isBow,
  isCombatWeapon,
  sumEquipmentStats,
} from "./equipment";
import {
  type ComputedStats,
  type CoreStatAllocation,
  type CoreStatKey,
  PRAYER_BUFF_DURATION_SEC,
  PRAYER_FORTUNE_LUCK_BONUS,
  PRAYER_FORTUNE_XP_GOLD_MULT,
  PRAYER_WARD_BLOCK_BONUS,
  PRAYER_WARD_HP_REGEN,
  PRAYER_WARD_MAX_HP_MULT,
  PRAYER_ZEAL_ENERGY_BONUS,
  PRAYER_ZEAL_POWER_BONUS,
  PRAYER_ZEAL_SPD_MULT,
  WELL_FED_EP_REGEN,
  WELL_FED_HP_REGEN,
  WELL_FED_MAX_HP_MULT,
  computeHeroStats,
  createEmptyAllocation,
} from "./stats";
import type { GroundPondMask } from "./ground";
import { type FireSpot, depth } from "./world";

declare const __BOTRUN_DEV_SANDBOX__: boolean | undefined;
/** Auto-enable Dev mode & Test Dummy on Great Plan working branches; auto-disable when pushed/built on `main`. */
export const DEV_SANDBOX_DEFAULT: boolean =
  typeof __BOTRUN_DEV_SANDBOX__ === "boolean" ? __BOTRUN_DEV_SANDBOX__ : false;

export const FOOD_EAT_DURATION_SEC = 3;
export const FOOD_REGEN_DURATION_SEC = 3;
export const WELL_FED_DURATION_SEC = 600;
export const PARRY_QTE_WINDOW_SEC = 1.05;
export const PARRY_QTE_HORDE_CD_SEC = 6.5;
export {
  PRAYER_BUFF_DURATION_SEC,
  PRAYER_FORTUNE_LUCK_BONUS,
  PRAYER_FORTUNE_XP_GOLD_MULT,
  PRAYER_WARD_BLOCK_BONUS,
  PRAYER_WARD_HP_REGEN,
  PRAYER_WARD_MAX_HP_MULT,
  PRAYER_ZEAL_ENERGY_BONUS,
  PRAYER_ZEAL_POWER_BONUS,
  PRAYER_ZEAL_SPD_MULT,
  WELL_FED_EP_REGEN,
  WELL_FED_HP_REGEN,
  WELL_FED_MAX_HP_MULT,
};

export const FLASK_POTENCY_TIERS = [
  { hp: 185, ep: 35, upgradeCost: 35 },
  { hp: 285, ep: 55, upgradeCost: 75 },
  { hp: 410, ep: 80, upgradeCost: 145 },
  { hp: 575, ep: 110, upgradeCost: 260 },
  { hp: 775, ep: 150, upgradeCost: null },
] as const;

export const GOLDEN_POTION_MIN_COST = 14;

export const FLASK_COST_TIERS = [
  { sipCost: 25, upgradeCost: 45 },
  { sipCost: 21, upgradeCost: 95 },
  { sipCost: 17, upgradeCost: 180 },
  { sipCost: GOLDEN_POTION_MIN_COST, upgradeCost: null },
] as const;

export const LANTERN_BASE_BURN_SEC = 40;

export const LANTERN_RADIUS_TIERS = [
  { radius: 276, burnMult: 1.0, upgradeCost: 35 },
  { radius: 316, burnMult: 1.22, upgradeCost: 70 },
  { radius: 356, burnMult: 1.46, upgradeCost: 135 },
  { radius: 392, burnMult: 1.72, upgradeCost: null },
] as const;

export const LANTERN_EFF_TIERS = [
  { burnMult: 1.0, upgradeCost: 40 },
  { burnMult: 0.8, upgradeCost: 85 },
  { burnMult: 0.64, upgradeCost: 160 },
  { burnMult: 0.5, upgradeCost: null },
] as const;

export const STARTER_BAG = [
  "chest-wooden",
  "loot-firewood",
  "loot-dry-grass",
  "loot-dry-grass",
  "loot-dry-grass",
  "loot-dry-grass",
  "loot-dry-grass",
] as const;

export const DIRECTIONS = [
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
  "north",
  "north-east",
] as const;

export const face = (x: number, z: number): string =>
  DIRECTIONS[(Math.round(Math.atan2(-z * Math.SQRT1_2, x) / (Math.PI / 4)) + 8) % 8];

export const isAttack = (a: Action): boolean => a === "attack1" || a === "attack2";

export const distTo = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, (a.z - b.z) * Math.SQRT1_2);

export type StatusDotKind = "bleed" | "burn" | "venom";

export type BeastMutationKind = "alpha" | "rabid" | "hardened" | "spitter";

export interface BeastMutationInfo {
  kind: BeastMutationKind;
  star: 1 | 2 | 3;
  prefix: string;
}

export interface NpcSpecialCast {
  ability: WeaponAbility;
  epCost: number;
  startedAt: number;
  fireAt: number;
  duration: number;
  shape: "circle" | "line";
  aimX: number;
  aimZ: number;
  originX: number;
  originZ: number;
  radius: number;
  lineLength: number;
  lineHalfWidth: number;
}

export interface ParryQteState {
  target: Actor | null;
  startedAt: number;
  until: number;
  duration: number;
}

export interface ActorSwingState {
  hand: "w1" | "w2";
  kind: "slash" | "smash1h" | "thrust" | "slam" | "cleave" | "counter" | "sweep2h" | "lunge2h" | "bowbash";
  startedAt: number;
  duration: number;
  /** Alternating combo parity (0 or 1) for natural consecutive strikes. */
  alt?: 0 | 1;
}

export interface Actor {
  uid: number;
  name: string;
  kind: MobKind;
  spec: MobSheetSpec;
  sheet: ActorSheet | null;
  equipped: EquippedMap;
  equippedEnchants?: EquippedEnchantsMap;
  equippedQualities?: EquippedQualityMap;
  equipStats: Required<ItemStats>;
  equipFlatDmgBonus?: number;
  lastSwing?: ActorSwingState | null;
  lastBowShotAt?: number;
  cell: number;
  spawnRow: number;
  /** Hit by the Bot (e.g. an arrow from outside aggro range): chase the Bot until this time. */
  provokedUntil: number;
  moraleThreshold?: number;
  fledOnce?: boolean;
  fleeUntil?: number;
  offsetX: number;
  danger: number;
  baseHp: number;
  baseDmg: number;
  baseSpeed: number;
  aggro: number;
  xpReward: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  level: number;
  ep: number;
  maxEp: number;
  allocatedStats?: CoreStatAllocation;
  actorStats?: ComputedStats;
  /** Runtime CC & Status effect timers (`0` when inactive). */
  stunUntil: number;
  slowUntil: number;
  slowFactor: number;
  dotUntil: number;
  dotDps: number;
  dotKind: StatusDotKind | null;
  dotNextTickAt: number;
  dotSource: Actor | null;
  /** NPC special ability & ranged projectile state. */
  specialReadyAt: number;
  rangedReadyAt: number;
  specialCast: NpcSpecialCast | null;
  /** EPB wildlife mutation, visual scale, Lucky Treasure Mob & pack drop scaling metadata. */
  mutation?: BeastMutationInfo | null;
  visualScale?: number;
  isTreasureMob?: boolean;
  treasureAnnounced?: boolean;
  packCount?: number;
  dir: string;
  action: Action;
  start: number;
  next: number;
  respawnAt: number;
  hitFlashUntil: number;
  sprinting: boolean;
  animPhase: number;
  animScale: number;
  wanderX: number;
  wanderZ: number;
  wanderNext: number;
  wandering: boolean;
  friendly: boolean;
  /** Row-band spatial bucket index (maintained by spawner). */
  zBucket?: number;
  /** Elite / Boss / Horde Leader flag (always shows HP bar & reserves unique ActorSheetPool slot in hordes). */
  isLeader?: boolean;
  /** True Boss actor (always drops 1..3 Chaos Gems; distinct from regular pack leaders & stress-test leaders). */
  isBoss?: boolean;
  /** Visual-only skin-tone palette index for Human Bandits (`0..4`: fair, warm tan, olive, sun-bronzed, deep umber). */
  skinTone?: number;
  /** Spawned by Dev Horde Stress Test (`clearStressMobs` disposes these cleanly). */
  isStressMob?: boolean;
  /** Stationary, unkillable, non-hostile human mannequin spawned near start for weapon animation testing. */
  isTestDummy?: boolean;
  /** Assigned to guard the stretch's Bandit-overrun camp (`state.overrunCampFire`). */
  isCampGuard?: boolean;
  /** Procedural chunk index owning this actor (`undefined` for persistent actors or stress mobs). */
  chunkId?: number;
  /** Weird Event Deck faction brawl side (`"bandit"` vs `"wildlife"` fight each other). */
  brawlFaction?: "bandit" | "wildlife";
  /** Hidden coin-trail or trap ambush predator waiting for the Bot to approach `(ambushTriggerX, ambushTriggerRow)`. */
  isAmbushHidden?: boolean;
  ambushTriggerX?: number;
  ambushTriggerRow?: number;
  /** When true, springing this ambush snaps a bandit snare that briefly slows the Hero. */
  ambushSnare?: boolean;
  /** Bandit currently besieging the Goblin Trader camp (`sieged_trader` Weird Event). */
  isSiegeRaider?: boolean;
  /** Runtime combat duel footwork state (`0` when idle). */
  nextFootworkAt?: number;
  footworkUntil?: number;
  footworkAngOff?: number;
  footworkRadOff?: number;
  /** Marked true once disposed by spawner. */
  disposed?: boolean;
}

export type BuffId =
  | "haste"
  | "pwr"
  | "invuln"
  | "food_regen"
  | "well_fed"
  | "prayer_ward"
  | "prayer_fortune"
  | "prayer_zeal"
  | "fish_fortune"
  | "fish_carapace"
  | "fish_quicksilver"
  | "fish_nighteye"
  | "fish_leviathan";

export const PRAYER_BUFF_IDS: readonly BuffId[] = ["prayer_ward", "prayer_fortune", "prayer_zeal"];

export interface BuffDef {
  id: BuffId;
  title: string;
  icon: string;
  desc: string;
  gold?: boolean;
  powerBonus?: number;
}

export const BUFF_DEFS: Record<BuffId, BuffDef> = {
  haste: {
    id: "haste",
    title: "Haste",
    icon: "./hud/buff-haste.png",
    desc: "+22 Move Speed, +32% Attack Speed & +25% Cast Speed.",
  },
  pwr: {
    id: "pwr",
    title: "Power Boost",
    icon: "./hud/ab-cleave.png",
    desc: "+5 PWR (higher damage, crit, status & CC break).",
    gold: true,
    powerBonus: 5,
  },
  invuln: {
    id: "invuln",
    title: "Grace Shield",
    icon: "./hud/grace-feather.png",
    desc: "Briefly immune to all damage after revival.",
    gold: true,
  },
  food_regen: {
    id: "food_regen",
    title: "Meal Regen",
    icon: "./equipment/icons/food-roast-2.png",
    desc: "Rapidly restoring HP & EP from a camp meal.",
  },
  well_fed: {
    id: "well_fed",
    title: "Well Fed",
    icon: "./equipment/icons/food-roast-3.png",
    desc: "+10% Max HP, +4.2 HP/s & +1.2 EP/s from a 3★ Master Meal.",
    gold: true,
  },
  prayer_ward: {
    id: "prayer_ward",
    title: "Blessing of Iron",
    icon: "./hud/buff-prayer-ward.png",
    desc: "+15% Max HP, +4.8 HP/s Regen & +10% Block Chance for 10m.",
    gold: true,
  },
  prayer_fortune: {
    id: "prayer_fortune",
    title: "Blessing of Fortune",
    icon: "./hud/buff-prayer-fortune.png",
    desc: "+6 LCK and +25% Bonus XP & Gold for 10m.",
    gold: true,
  },
  prayer_zeal: {
    id: "prayer_zeal",
    title: "Blessing of Zeal",
    icon: "./hud/buff-prayer-zeal.png",
    desc: "+4 PWR, +4 ENR & +12% Attack/Cast Speed for 10m.",
    gold: true,
  },
  fish_fortune: {
    id: "fish_fortune",
    title: "Sunscale Fortune",
    icon: "./equipment/icons/food-fish-feast.png",
    desc: "+5 LCK, +20% Gold Find & +20% Bait Power for 10m.",
    gold: true,
  },
  fish_carapace: {
    id: "fish_carapace",
    title: "Scarab Carapace",
    icon: "./equipment/icons/food-fish-feast.png",
    desc: "+12% Max HP, +8% Block Chance & +5.5 HP/s for 10m.",
  },
  fish_quicksilver: {
    id: "fish_quicksilver",
    title: "Glacier Quicksilver",
    icon: "./equipment/icons/food-fish-feast.png",
    desc: "+16 Move Speed & +18% Attack/Cast Speed for 10m.",
  },
  fish_nighteye: {
    id: "fish_nighteye",
    title: "Lantern-Angler Sight",
    icon: "./equipment/icons/food-fish-feast.png",
    desc: "+6% Crit Chance, +3 ENR & +2.0 EP/s Regen for 10m.",
  },
  fish_leviathan: {
    id: "fish_leviathan",
    title: "Leviathan's Grace",
    icon: "./equipment/icons/food-fish-feast.png",
    desc: "+4 PWR, +4 SPD, +4 ENR & +4 LCK for 10m.",
    gold: true,
  },
};

export interface FishingCastState {
  phase: "cast" | "wait" | "bite" | "reel" | "land";
  rodId: string;
  rodEnchant: EnchantLevel;
  targetX: number;
  targetZ: number;
  bobberX: number;
  bobberZ: number;
  startedAt: number;
  phaseAt: number;
  tension: number;
  /** Live 3D rod-tip coordinates written each frame by `weapon-cards.ts` for taut 3D line rendering. */
  rodTipX: number;
  rodTipY: number;
  rodTipZ: number;
  catchIcon?: string;
}

export interface EatingState {
  itemId: string;
  slotUid?: number;
  startedAt: number;
  duration: number;
  nextBiteAt: number;
  biteStep: number;
  cancelTapAt: number;
  startX: number;
  startZ: number;
  startedAtCamp: boolean;
}

export interface ActiveBuff {
  id: BuffId;
  until: number;
  maxDur: number;
}

export interface BowShotState {
  target: Actor;
  phase: "aim" | "draw" | "recover";
  until: number;
  /** Aim + draw progress for the brown shot bar under the Bot. */
  start: number;
  total: number;
  /** Weapon special (Piercing Shot) fired on release instead of a plain arrow. */
  special?: "w1" | "w2";
}

export interface FlyingArrow {
  target: Actor;
  hitAt: number;
  bonus: number;
}

export type LootPickupMode = "both" | "swipe" | "tap";

export interface PendingLocationCue {
  branchId: string;
  title: string;
  kind: "main" | "safe" | "elite" | "mystery";
  runSec: number;
  revealed: boolean;
  musicStarted: boolean;
}

export interface RunState {
  mode: "play" | "dev";
  /** Local Dev comparison only. Never equipped, saved or used for gameplay. */
  devBot?: import("./dev-bots/preview").BotPreview;
  lootPickupMode: LootPickupMode;
  paused: boolean;
  /** Player-toggled Chill Mode: pauses automatic northbound road march without pausing the live world. */
  autoRunPaused: boolean;
  unlockAutoPaused: boolean;
  time: number;
  stretch: number;
  /** Slice 6 deterministic procedural road seed & active chunk/branch state. */
  runSeed: number;
  currentChunkIndex: number;
  currentBranchId: string;
  currentBranchKind: "main" | "safe" | "elite" | "mystery";
  currentBranchLabel: string;
  currentBiomeLabel: string;
  chosenCrossroadLane: "left" | "main" | "right";
  chosenCrossroadChunk: number;
  /** Armed after picking/committing to a Crossroads branch: triggers Dark Souls title at 30s running + music at ~43s. */
  pendingLocationCue: PendingLocationCue | null;
  /** Southernmost safe world row above `[Behind]`'s south edge (for bow-kiting & movement clamp). */
  southClampRow: number;
  distanceMeters: number;
  lastRow: number;
  level: number;
  xp: number;
  gold: number;
  unspentSP: number;
  spPulseUntil: number;
  allocatedStats: CoreStatAllocation;
  grace: number;
  kills: number;
  ep: number;
  maxEp: number;
  heroStats: ComputedStats | null;
  lastBuffSig: string;
  unlockedAbilities: Record<HudArtifactKey, boolean>;
  seenTutorials: Set<string>;
  goldShotsOn: boolean;
  potionReadyAt: number;
  flaskPotencyLvl: number;
  flaskCostLvl: number;
  lanternLit: boolean;
  lanternBurnSec: number;
  lanternRadiusLvl: number;
  lanternEffLvl: number;
  lanternWarnedNight: boolean;
  w1ReadyAt: number;
  w2ReadyAt: number;
  lastCastHand: "w1" | "w2";
  lastCastTotal: number;
  parryQte: ParryQteState | null;
  parryQteCooldownUntil: number;
  onTriggerParryCounter: (() => void) | null;
  buffs: Map<BuffId, ActiveBuff>;
  eating: EatingState | null;
  foodRegenHpRate: number;
  foodRegenEpRate: number;
  foodRegenIcon: string;
  atCamp: boolean;
  activeCampFire: FireSpot | null;
  overrunCampFire: FireSpot | null;
  overrunCampCleared: boolean;
  campTarget: { x: number; z: number } | null;
  atPond: boolean;
  activePond: GroundPondMask | null;
  pondTarget: { x: number; z: number } | null;
  devTarget: { x: number; z: number } | null;
  steerTarget: { x: number; z: number } | null;
  steerUntil: number;
  priorityTarget: Actor | null;
  pendingSpecial: { hand: "w1" | "w2"; target: Actor } | null;
  pendingBowSpecial: { hand: "w1" | "w2" | null };
  bowShot: BowShotState | null;
  bowKite: { x: number; z: number; until: number } | null;
  bowReadyAt: number;
  bowShotCount: number;
  bowKiteShot: number;
  bowKiteHold: boolean;
  flyingArrows: FlyingArrow[];
  /** Slice 11 live 3D fishing rod, line & bobber render state (null when not actively fishing). */
  fishingCast: FishingCastState | null;
  /** Temporary 3D swing override when chopping/mining with an unequipped gathering tool straight from Bag. */
  gatherToolSwing: { itemId: string; kind: "slash" | "slam"; startedAt: number; duration: number } | null;
  /** Arrows stored inside the currently equipped Magical Quiver (zero Bag slots consumed). */
  quiverArrows: number;
  /** Loot ID of arrows inside the equipped Quiver (e.g. `ammo-arrow-0..3` or `ammo-arrow-mw`). */
  quiverArrowId: string;
  quiverQuality: Quality;
  tradingWithGoblin: boolean;
  lastCombat: number;
  shakeMag: number;
  lastCamX: number;
  lastCamZ: number;
  bag: Bag;
  hero: Actor;
  enemies: Actor[];
  goblinTrader: Actor;
  traderMule: Actor;
}

export function createRunState(hero: Actor, goblinTrader: Actor, traderMule: Actor): RunState {
  return {
    mode: DEV_SANDBOX_DEFAULT ? "dev" : "play",
    lootPickupMode: "both",
    paused: false,
    autoRunPaused: false,
    unlockAutoPaused: false,
    time: 0,
    stretch: 1,
    runSeed: ((Math.random() * 0xffffffff) >>> 0) || 0x5b07a123,
    currentChunkIndex: 0,
    currentBranchId: "main",
    currentBranchKind: "main",
    currentBranchLabel: "Main Road",
    currentBiomeLabel: "Grasslands",
    chosenCrossroadLane: "main",
    chosenCrossroadChunk: -1,
    pendingLocationCue: null,
    southClampRow: 3560,
    distanceMeters: 0,
    lastRow: 3380,
    level: 1,
    xp: 0,
    gold: 25,
    unspentSP: 0,
    spPulseUntil: 0,
    allocatedStats: createEmptyAllocation(),
    grace: 0,
    kills: 0,
    ep: 50,
    maxEp: 50,
    heroStats: null,
    lastBuffSig: "",
    unlockedAbilities: {
      goldShots: false,
      goldenPotion: false,
      rescueStrike: false,
    },
    seenTutorials: new Set<string>(),
    goldShotsOn: false,
    potionReadyAt: 0,
    flaskPotencyLvl: 0,
    flaskCostLvl: 0,
    lanternLit: false,
    lanternBurnSec: 0,
    lanternRadiusLvl: 0,
    lanternEffLvl: 0,
    lanternWarnedNight: false,
    w1ReadyAt: 0,
    w2ReadyAt: 0,
    lastCastHand: "w1",
    lastCastTotal: 1,
    parryQte: null,
    parryQteCooldownUntil: 0,
    onTriggerParryCounter: null,
    buffs: new Map<BuffId, ActiveBuff>(),
    eating: null,
    foodRegenHpRate: 0,
    foodRegenEpRate: 0,
    foodRegenIcon: "./equipment/icons/food-roast-2.png",
    atCamp: false,
    activeCampFire: null,
    overrunCampFire: null,
    overrunCampCleared: false,
    campTarget: null,
    atPond: false,
    activePond: null,
    pondTarget: null,
    devTarget: null,
    steerTarget: null,
    steerUntil: 0,
    priorityTarget: null,
    pendingSpecial: null,
    pendingBowSpecial: { hand: null },
    bowShot: null,
    bowKite: null,
    bowReadyAt: 0,
    bowShotCount: 0,
    bowKiteShot: -1,
    bowKiteHold: false,
    flyingArrows: [],
    fishingCast: null,
    gatherToolSwing: null,
    quiverArrows: 0,
    quiverArrowId: "ammo-arrow-0",
    quiverQuality: 1,
    tradingWithGoblin: false,
    lastCombat: -99,
    shakeMag: 0,
    lastCamX: 640,
    lastCamZ: depth(3380),
    bag: new Bag(STARTER_BAG, DEFAULT_BAG_CAPACITY),
    hero,
    enemies: [],
    goblinTrader,
    traderMule,
  };
}

export function getEquippedQuiver(state: Pick<RunState, "hero">): ItemDef | null {
  const backId = state.hero.equipped.back;
  if (!backId) return null;
  const def = ITEMS[backId];
  return def?.backKind === "quiver" && (def.quiverCapacity ?? 0) > 0 ? def : null;
}

export function getEffectiveBagCapacity(equipped: EquippedMap): number {
  const backId = equipped.back;
  const bonus = backId ? (ITEMS[backId]?.bagCapacityBonus ?? 0) : 0;
  return DEFAULT_BAG_CAPACITY + bonus;
}

export function getEquippedGatherBonus(equipped: EquippedMap): number {
  const backId = equipped.back;
  return backId ? (ITEMS[backId]?.gatherBonusQty ?? 0) : 0;
}

export function getArrowBonusDmgById(arrowId: string | null | undefined): number {
  if (!arrowId) return -1;
  const def = LOOT[arrowId];
  if (!def || def.arrowStar === undefined) return -1;
  return def.arrowBonusDmg ?? ARROW_DMG_BONUS[def.arrowStar] ?? 0;
}

/** Returns the highest-damage arrow ID available across Bag + equipped Quiver reservoir. */
export function getBestAvailableArrowId(state: RunState): string | null {
  const bagBest = state.bag.snapshot();
  const qDef = getEquippedQuiver(state);
  const qId = qDef && state.quiverArrows > 0 && LOOT[state.quiverArrowId] ? state.quiverArrowId : null;
  if (!bagBest.bestArrowId) return qId;
  if (!qId) return bagBest.bestArrowId;
  return getArrowBonusDmgById(qId) + arrowQualityBonus(state.quiverQuality) >= bagBest.bestArrowBonus ? qId : bagBest.bestArrowId;
}

/** Total arrows available to fire (Bag stacks + equipped Quiver reservoir). */
export function getTotalArrowCount(state: RunState): number {
  const bagCount = state.bag.snapshot().arrowCount;
  const qDef = getEquippedQuiver(state);
  return bagCount + (qDef ? Math.max(0, state.quiverArrows) : 0);
}

export function applyBuff(state: RunState, id: BuffId, durSec: number): void {
  const prev = state.buffs.get(id);
  const nextUntil = state.time + durSec;
  if (!prev || nextUntil > prev.until) {
    state.buffs.set(id, { id, until: nextUntil, maxDur: durSec });
  }
}

export function getActiveBuff(state: RunState, id: BuffId): ActiveBuff | null {
  const b = state.buffs.get(id);
  if (!b) return null;
  if (state.time >= b.until) {
    state.buffs.delete(id);
    return null;
  }
  return b;
}

export function hasBuff(state: RunState, id: BuffId): boolean {
  return getActiveBuff(state, id) !== null;
}

export function clearActorStatuses(a: Actor): void {
  a.stunUntil = 0;
  a.slowUntil = 0;
  a.slowFactor = 1;
  a.dotUntil = 0;
  a.dotDps = 0;
  a.dotKind = null;
  a.dotNextTickAt = 0;
  a.dotSource = null;
  a.specialCast = null;
}

export function clearAllBuffs(state: RunState): void {
  state.buffs.clear();
  state.eating = null;
  state.parryQte = null;
  state.foodRegenHpRate = 0;
  state.foodRegenEpRate = 0;
  clearActorStatuses(state.hero);
}

export function startEatingFood(state: RunState, itemId: string, slotUid?: number): boolean {
  if (state.hero.hp <= 0) return false;
  const def = LOOT[itemId];
  if (!def?.isFood) return false;
  const slotMatch =
    slotUid !== undefined ? state.bag.findByUid(slotUid) : undefined;
  const hasItem =
    (slotMatch !== undefined && slotMatch.id === itemId && slotMatch.qty > 0) ||
    state.bag.has(itemId);
  if (!hasItem) return false;
  const resolvedUid =
    slotMatch !== undefined && slotMatch.id === itemId && slotMatch.qty > 0
      ? slotMatch.uid
      : slotUid;
  state.eating = {
    itemId,
    slotUid: resolvedUid,
    startedAt: state.time,
    duration: def.eatDurationSec ?? FOOD_EAT_DURATION_SEC,
    nextBiteAt: state.time,
    biteStep: 0,
    cancelTapAt: -999,
    startX: state.hero.x,
    startZ: state.hero.z,
    startedAtCamp: state.atCamp,
  };
  state.campTarget = null;
  state.steerTarget = null;
  return true;
}

export function cancelEatingFood(state: RunState): boolean {
  if (!state.eating) return false;
  state.eating = null;
  return true;
}

export function getEatingProgress(state: RunState): number | null {
  const eating = state.eating;
  if (!eating) return null;
  return Math.max(0, Math.min(1, (state.time - eating.startedAt) / Math.max(0.05, eating.duration)));
}

export function formatBuffDurLabel(sec: number): string {
  return sec >= 60 ? `${Math.round(sec / 60)}m` : `${sec}s`;
}

export function formatBuffCountdown(remSec: number): string {
  if (remSec >= 60) return `${Math.ceil(remSec / 60)}m`;
  return `${Math.max(1, Math.ceil(remSec))}s`;
}

export function formatExactBuffTime(remSec: number): string {
  const s = Math.max(1, Math.ceil(remSec));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  }
  return `${s}s`;
}

export const goldShotCount = (state: RunState): number => state.bag.count("loot-gold-shot");

export function consumeGoldShot(state: RunState): number {
  const shot = state.bag.slots.filter(s => s.id === "loot-gold-shot").sort((a,b) => getQuality(b.meta)-getQuality(a.meta))[0];
  return shot && state.bag.removeByUid(shot.uid,1) > 0 ? qualityMult(getQuality(shot.meta)) : 0;
}

export const goldShotCost = (state: RunState): number =>
  1 + Math.floor((Math.max(1, state.level) - 1) / 5);

export const goldenPotionCost = (state: RunState): number => {
  const idx = Math.min(FLASK_COST_TIERS.length - 1, Math.max(0, state.flaskCostLvl));
  return Math.max(GOLDEN_POTION_MIN_COST, FLASK_COST_TIERS[idx].sipCost);
};

export const goldenPotionRestore = (state: RunState): { hp: number; ep: number } => {
  const idx = Math.min(FLASK_POTENCY_TIERS.length - 1, Math.max(0, state.flaskPotencyLvl));
  return { hp: FLASK_POTENCY_TIERS[idx].hp, ep: FLASK_POTENCY_TIERS[idx].ep };
};

export const lanternLightRadius = (state: RunState): number => {
  const idx = Math.min(LANTERN_RADIUS_TIERS.length - 1, Math.max(0, state.lanternRadiusLvl));
  return LANTERN_RADIUS_TIERS[idx].radius;
};

/** Seconds of night lighting provided by 1 unit of Lard after Radius & Efficiency upgrades. */
export const lanternBurnDurationPerLard = (state: RunState): number => {
  const rIdx = Math.min(LANTERN_RADIUS_TIERS.length - 1, Math.max(0, state.lanternRadiusLvl));
  const eIdx = Math.min(LANTERN_EFF_TIERS.length - 1, Math.max(0, state.lanternEffLvl));
  const rateMult = LANTERN_RADIUS_TIERS[rIdx].burnMult * LANTERN_EFF_TIERS[eIdx].burnMult;
  return LANTERN_BASE_BURN_SEC / Math.max(0.25, rateMult);
};

/** Ability in a HUD weapon slot: a two-handed bow puts its regular Shot into W2. */
export function handAbility(state: RunState, hand: "w1" | "w2") {
  if (hand === "w2" && isBow(state.hero.equipped.weapon1)) return BOW_SHOT_ABILITY;
  return getWeaponAbility(hand === "w1" ? state.hero.equipped.weapon1 : state.hero.equipped.weapon2);
}

function getActivePowerBonus(state: RunState): number {
  let bonus = 0;
  for (const [id] of state.buffs) {
    if (hasBuff(state, id)) bonus += BUFF_DEFS[id].powerBonus ?? 0;
  }
  return bonus;
}

export function refreshHeroStats(state: RunState): ComputedStats {
  const powerBonus = getActivePowerBonus(state);
  const hasteActive = hasBuff(state, "haste");
  const wellFedActive = hasBuff(state, "well_fed");
  const prayerWardActive = hasBuff(state, "prayer_ward");
  const prayerFortuneActive = hasBuff(state, "prayer_fortune");
  const prayerZealActive = hasBuff(state, "prayer_zeal");
  const fishFortuneActive = hasBuff(state, "fish_fortune");
  const fishCarapaceActive = hasBuff(state, "fish_carapace");
  const fishQuicksilverActive = hasBuff(state, "fish_quicksilver");
  const fishNighteyeActive = hasBuff(state, "fish_nighteye");
  const fishLeviathanActive = hasBuff(state, "fish_leviathan");
  const hasCombatW1 = isCombatWeapon(state.hero.equipped.weapon1);
  const hasCombatW2 = isCombatWeapon(state.hero.equipped.weapon2);
  const hasWep = hasCombatW1 || hasCombatW2;
  const hasMelee = hasWep && !isBow(state.hero.equipped.weapon1);
  const flatDmg = state.hero.equipFlatDmgBonus ?? 0;
  const wingSpd = state.hero.equipped.wings ? (ITEMS[state.hero.equipped.wings]?.moveSpeedBonus ?? 0) : 0;
  const stats = computeHeroStats(
    {
      level: state.level,
      exp: state.xp,
      unspentSP: state.unspentSP,
      allocated: state.allocatedStats,
      equipStats: state.hero.equipStats,
      hasWeapon: hasWep,
      hasMeleeWeapon: hasMelee,
      isDualWield: hasCombatW1 && hasCombatW2,
      powerBuff: powerBonus,
      hasteActive,
      wellFedActive,
      prayerWardActive,
      prayerFortuneActive,
      prayerZealActive,
      fishFortuneActive,
      fishCarapaceActive,
      fishQuicksilverActive,
      fishNighteyeActive,
      fishLeviathanActive,
    },
    flatDmg > 0 || wingSpd > 0
      ? {
          add: {
            ...(flatDmg > 0 ? { minBasicAtkDmg: flatDmg, maxBasicAtkDmg: flatDmg } : {}),
            ...(wingSpd > 0 ? { moveSpeed: wingSpd } : {}),
          },
        }
      : undefined
  );
  state.heroStats = stats;
  state.hero.level = state.level;
  state.hero.actorStats = stats;
  state.lastBuffSig = `${powerBonus}:${hasteActive ? 1 : 0}:${wellFedActive ? 1 : 0}:${prayerWardActive ? 1 : 0}:${prayerFortuneActive ? 1 : 0}:${prayerZealActive ? 1 : 0}:${fishFortuneActive ? 1 : 0}:${fishCarapaceActive ? 1 : 0}:${fishQuicksilverActive ? 1 : 0}:${fishNighteyeActive ? 1 : 0}:${fishLeviathanActive ? 1 : 0}:${flatDmg}:${wingSpd}`;
  return stats;
}

export function getLiveHeroStats(state: RunState): ComputedStats {
  const flatDmg = state.hero.equipFlatDmgBonus ?? 0;
  const wingSpd = state.hero.equipped.wings ? (ITEMS[state.hero.equipped.wings]?.moveSpeedBonus ?? 0) : 0;
  const sig = `${getActivePowerBonus(state)}:${hasBuff(state, "haste") ? 1 : 0}:${hasBuff(state, "well_fed") ? 1 : 0}:${hasBuff(state, "prayer_ward") ? 1 : 0}:${hasBuff(state, "prayer_fortune") ? 1 : 0}:${hasBuff(state, "prayer_zeal") ? 1 : 0}:${hasBuff(state, "fish_fortune") ? 1 : 0}:${hasBuff(state, "fish_carapace") ? 1 : 0}:${hasBuff(state, "fish_quicksilver") ? 1 : 0}:${hasBuff(state, "fish_nighteye") ? 1 : 0}:${hasBuff(state, "fish_leviathan") ? 1 : 0}:${flatDmg}:${wingSpd}`;
  if (!state.heroStats || sig !== state.lastBuffSig) {
    return refreshHeroStats(state);
  }
  return state.heroStats;
}

export function recalcHeroCaps(state: RunState, keepRatio = false): void {
  const eq = sumEquipmentStats(state.hero.equipped, state.hero.equippedEnchants, state.hero.equippedQualities);
  state.hero.equipStats = eq;
  state.hero.equipFlatDmgBonus = eq.flatDmgBonus;
  const prevMaxHp = state.hero.maxHp;
  const prevMaxEp = state.maxEp;
  const st = refreshHeroStats(state);
  state.hero.maxHp = st.maxHp;
  state.maxEp = st.maxEp;
  state.hero.maxEp = st.maxEp;
  if (keepRatio) {
    if (state.hero.hp > 0) {
      state.hero.hp = Math.max(1, Math.min(state.hero.maxHp, state.hero.hp + Math.max(0, state.hero.maxHp - prevMaxHp)));
    }
    state.ep = Math.max(0, Math.min(state.maxEp, state.ep + Math.max(0, state.maxEp - prevMaxEp)));
  } else {
    state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp);
    state.ep = Math.min(state.maxEp, state.ep);
  }
  state.hero.ep = state.ep;
}

export function getDiscoveryCtx(state: RunState, groundIds?: string[]): DiscoveryCtx {
  const queuedIds = state.bag.getQueuedParcelItemIds();
  const mergedGroundIds =
    queuedIds.length > 0 ? (groundIds && groundIds.length > 0 ? [...groundIds, ...queuedIds] : queuedIds) : groundIds;
  return {
    unlocked: state.unlockedAbilities,
    bag: state.bag,
    groundIds: mergedGroundIds,
    kills: state.kills,
    grace: state.grace,
    luckMult: getLiveHeroStats(state).rareFindMult,
  };
}

export function spendStatPoint(state: RunState, stat: CoreStatKey): boolean {
  if (state.unspentSP <= 0) return false;
  state.unspentSP--;
  state.allocatedStats[stat] = (state.allocatedStats[stat] ?? 0) + 1;
  recalcHeroCaps(state, true);
  return true;
}

export function resetActorRuntimeState(state: RunState, e: Actor): void {
  e.provokedUntil = 0;
  e.wandering = false;
  e.sprinting = false;
  e.hitFlashUntil = 0;
  e.animPhase = 0;
  e.wanderNext = state.time + 1 + Math.random() * 4;
  e.ep = e.maxEp;
  e.specialReadyAt = state.time + 1.2 + Math.random() * 2.4;
  e.rangedReadyAt = state.time + 0.4 + Math.random() * 0.8;
  e.lastSwing = null;
  e.lastBowShotAt = 0;
  clearActorStatuses(e);
}

export function resetHeroCombatTransientState(state: RunState): void {
  state.flyingArrows.length = 0;
  state.fishingCast = null;
  state.eating = null;
  state.parryQte = null;
  state.bowShot = null;
  state.bowKite = null;
  state.bowReadyAt = 0;
  state.bowShotCount = 0;
  state.bowKiteShot = -1;
  state.bowKiteHold = false;
  state.pendingBowSpecial.hand = null;
  state.pendingSpecial = null;
  state.priorityTarget = null;
  state.steerTarget = null;
  state.devTarget = null;
  state.hero.lastSwing = null;
  state.hero.lastBowShotAt = 0;
  clearActorStatuses(state.hero);
}
