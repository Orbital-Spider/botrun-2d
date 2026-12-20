import { applyEnchantIcon } from "./enchant-icon";
import { type Quality, getQuality, withQuality, qualityName } from "./quality";
import { sfx } from "./audio";
import type { ContainerParcel, SavedBagSlot } from "./bag";
import type { BranchKind, CrossroadLane } from "./director";
import {
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  type EnchantLevel,
  type EquipSlot,
  type EquippedEnchantsMap,
  type EquippedMap,
  type HudArtifactKey,
  ITEMS,
  LOOT,
  getItemIcon,
  getSlotEnchant,
  isBow,
  isStackableItem,
  normalizeLegacyItemId,
  withEnchantMeta,
} from "./equipment";
import {
  BUFF_DEFS,
  type BuffId,
  FLASK_COST_TIERS,
  FLASK_POTENCY_TIERS,
  LANTERN_EFF_TIERS,
  LANTERN_RADIUS_TIERS,
  type PendingLocationCue,
  type RunState,
  getEffectiveBagCapacity,
  recalcHeroCaps,
} from "./state";
import { type CoreStatAllocation, createEmptyAllocation } from "./stats";

export const SAVE_SCHEMA_VERSION = 1 as const;
export const BOTRUN_SAVE_KEY = "botrun.activeRun.v1";
export const BOTRUN_STASH_KEY = "botrun.heirloomStash.v1";
export const HEIRLOOM_STASH_CAPACITY = 2;

const EQUIP_SLOTS: readonly EquipSlot[] = [
  "head",
  "shoulders",
  "chest",
  "gloves",
  "pants",
  "boots",
  "weapon1",
  "weapon2",
  "back",
  "wings",
];

const BRANCH_KINDS = new Set<BranchKind>(["main", "safe", "elite", "mystery"]);
const CROSSROAD_LANES = new Set<CrossroadLane>(["left", "main", "right"]);

export interface SavedChunkSpec {
  chunkIndex: number;
  branchId: string;
  branchKind: BranchKind;
  entryX: number;
  unchosenForkExits: number[];
}

export interface SavedBuffEntry {
  id: BuffId;
  remainingSec: number;
  maxDur: number;
}

export interface ActiveRunSaveV1 {
  version: typeof SAVE_SCHEMA_VERSION;
  savedAt: number;
  runStarted?: boolean;
  mode: "play" | "dev";
  runSeed: number;
  currentChunkIndex: number;
  stretch: number;
  distanceMeters: number;
  currentBranchId: string;
  currentBranchKind: BranchKind;
  currentBranchLabel: string;
  currentBiomeLabel: string;
  chosenCrossroadLane: CrossroadLane;
  chosenCrossroadChunk: number;
  heroRow: number;
  heroX: number;
  atCamp: boolean;
  campFireBurnSec: number;
  chunkSpecs: {
    behind?: SavedChunkSpec;
    current: SavedChunkSpec;
    ahead?: SavedChunkSpec;
  };
  pendingLocationCue: PendingLocationCue | null;
  level: number;
  xp: number;
  unspentSP: number;
  allocatedStats: CoreStatAllocation;
  hp: number;
  savedMaxHp?: number;
  ep: number;
  gold: number;
  grace: number;
  kills: number;
  unlockedAbilities: Record<HudArtifactKey, boolean>;
  seenTutorials: string[];
  goldShotsOn: boolean;
  flaskPotencyLvl: number;
  flaskCostLvl: number;
  lanternLit: boolean;
  lanternBurnSec: number;
  lanternRadiusLvl: number;
  lanternEffLvl: number;
  equipped: Partial<Record<EquipSlot, string>>;
  equippedEnchants: Partial<Record<EquipSlot, 1 | 2 | 3>>;
  equippedQualities?: Partial<Record<EquipSlot, Quality>>;
  quiverArrows?: number;
  quiverArrowId?: string;
  quiverQuality?: Quality;
  bagCapacity: number;
  bagSlots: SavedBagSlot[];
  parcelQueues: Record<string, ContainerParcel[]>;
  buffs: SavedBuffEntry[];
  foodRegen: { hpRate: number; epRate: number; icon: string };
  cooldowns: { potionRem: number; w1Rem: number; w2Rem: number };
}

export interface HeirloomStashEntry {
  id: string;
  qty: number;
  enchant?: 1 | 2 | 3;
  quality?: Quality;
  quiverQty?: number;
  quiverArrowId?: string;
  quiverQuality?: Quality;
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseChunkSpec(raw: unknown): SavedChunkSpec | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const chunkIndex = clampInt(r.chunkIndex, -2, 1000000, Number.NaN);
  if (!Number.isFinite(chunkIndex)) return undefined;
  const branchKind: BranchKind = BRANCH_KINDS.has(r.branchKind as BranchKind)
    ? (r.branchKind as BranchKind)
    : "main";
  const branchId =
    typeof r.branchId === "string" && r.branchId.length > 0 ? r.branchId.slice(0, 64) : "main";
  const entryX = clampNum(r.entryX, 100, 1180, 640);
  const unchosenForkExits = Array.isArray(r.unchosenForkExits)
    ? r.unchosenForkExits
        .filter((x): x is number => typeof x === "number" && Number.isFinite(x))
        .slice(0, 4)
    : [];
  return { chunkIndex, branchId, branchKind, entryX, unchosenForkExits };
}

export function serializeActiveRun(
  state: RunState,
  ctx: {
    heroRow: number;
    chunkSpecs: ActiveRunSaveV1["chunkSpecs"];
    markedUids: ReadonlySet<number>;
    bagCapacity: number;
    runStarted?: boolean;
  }
): ActiveRunSaveV1 {
  const { hero } = state;
  const equipped: Partial<Record<EquipSlot, string>> = {};
  const equippedEnchants: Partial<Record<EquipSlot, 1 | 2 | 3>> = {};
  const equippedQualities: Partial<Record<EquipSlot, Quality>> = {};
  for (let i = 0; i < EQUIP_SLOTS.length; i++) {
    const slot = EQUIP_SLOTS[i];
    const id = hero.equipped[slot];
    if (id && ITEMS[id]) {
      equipped[slot] = id;
      const q = hero.equippedQualities?.[slot] ?? 1;
      if (q > 1) equippedQualities[slot] = q;
      const ench = hero.equippedEnchants?.[slot];
      if (ench === 1 || ench === 2 || ench === 3) {
        equippedEnchants[slot] = ench;
      }
    }
  }

  const bagSlots: SavedBagSlot[] = [];
  for (let i = 0; i < state.bag.slots.length; i++) {
    const s = state.bag.slots[i];
    if (s.qty <= 0) continue;
    const ench = getSlotEnchant(s.meta);
    const meta = withQuality(withEnchantMeta(s.meta, ench), getQuality(s.meta));
    const markedSell = ctx.markedUids.has(s.uid) ? true : undefined;
    bagSlots.push({
      id: s.id,
      qty: s.qty,
      ...(meta ? { meta } : {}),
      ...(markedSell ? { markedSell } : {}),
    });
  }

  const buffs: SavedBuffEntry[] = [];
  for (const b of state.buffs.values()) {
    const remainingSec = Math.max(0, +(b.until - state.time).toFixed(2));
    if (remainingSec > 0.25 && BUFF_DEFS[b.id]) {
      buffs.push({
        id: b.id,
        remainingSec,
        maxDur: Math.max(remainingSec, b.maxDur),
      });
    }
  }

  const campFireBurnSec =
    state.atCamp && state.activeCampFire ? Math.max(0, Math.round(state.activeCampFire.burnRemaining)) : 0;

  return {
    version: SAVE_SCHEMA_VERSION,
    savedAt: Date.now(),
    runStarted: ctx.runStarted ?? true,
    mode: state.mode,
    runSeed: state.runSeed >>> 0 || 1,
    currentChunkIndex: state.currentChunkIndex,
    stretch: state.stretch,
    distanceMeters: Math.max(0, +state.distanceMeters.toFixed(1)),
    currentBranchId: state.currentBranchId,
    currentBranchKind: state.currentBranchKind,
    currentBranchLabel: state.currentBranchLabel,
    currentBiomeLabel: state.currentBiomeLabel,
    chosenCrossroadLane: state.chosenCrossroadLane,
    chosenCrossroadChunk: state.chosenCrossroadChunk,
    heroRow: Math.round(ctx.heroRow),
    heroX: Math.round(hero.x),
    atCamp: state.atCamp,
    campFireBurnSec,
    chunkSpecs: ctx.chunkSpecs,
    pendingLocationCue: state.pendingLocationCue ? { ...state.pendingLocationCue } : null,
    level: state.level,
    xp: Math.max(0, Math.floor(state.xp)),
    unspentSP: Math.max(0, Math.floor(state.unspentSP)),
    allocatedStats: {
      power: Math.max(0, Math.floor(state.allocatedStats.power || 0)),
      speed: Math.max(0, Math.floor(state.allocatedStats.speed || 0)),
      energy: Math.max(0, Math.floor(state.allocatedStats.energy || 0)),
      luck: Math.max(0, Math.floor(state.allocatedStats.luck || 0)),
    },
    hp: Math.max(1, Math.round(hero.hp)),
    savedMaxHp: Math.max(1, Math.round(hero.maxHp)),
    ep: Math.max(0, +state.ep.toFixed(1)),
    gold: Math.max(0, Math.floor(state.gold)),
    grace: Math.max(0, Math.floor(state.grace)),
    kills: Math.max(0, Math.floor(state.kills)),
    unlockedAbilities: {
      goldShots: Boolean(state.unlockedAbilities.goldShots),
      goldenPotion: Boolean(state.unlockedAbilities.goldenPotion),
      rescueStrike: Boolean(state.unlockedAbilities.rescueStrike),
    },
    seenTutorials: Array.from(state.seenTutorials),
    goldShotsOn: state.goldShotsOn,
    flaskPotencyLvl: state.flaskPotencyLvl,
    flaskCostLvl: state.flaskCostLvl,
    lanternLit: state.lanternLit,
    lanternBurnSec: Math.max(0, +state.lanternBurnSec.toFixed(1)),
    lanternRadiusLvl: state.lanternRadiusLvl,
    lanternEffLvl: state.lanternEffLvl,
    equipped,
    equippedEnchants,
      equippedQualities,
    quiverArrows: Math.max(0, Math.floor(state.quiverArrows || 0)),
    quiverArrowId: state.quiverArrowId || "ammo-arrow-0",
    quiverQuality: state.quiverQuality,
    bagCapacity: Math.max(DEFAULT_BAG_CAPACITY, ctx.bagCapacity),
    bagSlots,
    parcelQueues: state.bag.exportParcels(),
    buffs,
    foodRegen: {
      hpRate: state.foodRegenHpRate,
      epRate: state.foodRegenEpRate,
      icon: state.foodRegenIcon,
    },
    cooldowns: {
      potionRem: Math.max(0, +(state.potionReadyAt - state.time).toFixed(2)),
      w1Rem: Math.max(0, +(state.w1ReadyAt - state.time).toFixed(2)),
      w2Rem: Math.max(0, +(state.w2ReadyAt - state.time).toFixed(2)),
    },
  };
}

export function saveActiveRun(payload: ActiveRunSaveV1): boolean {
  try {
    window.localStorage.setItem(BOTRUN_SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function wipeActiveRunSave(): void {
  try {
    window.localStorage.removeItem(BOTRUN_SAVE_KEY);
  } catch {
    // Ignore storage access errors (private browsing / disabled storage).
  }
}

export function loadActiveRunSave(): ActiveRunSaveV1 | null {
  try {
    const raw = window.localStorage.getItem(BOTRUN_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.version !== SAVE_SCHEMA_VERSION) return null;

    const runSeed = clampInt(parsed.runSeed, 1, 0xffffffff, 0);
    if (runSeed <= 0) return null;
    const hp = clampNum(parsed.hp, 0, 1e6, 0);
    if (hp <= 0) return null;

    const currentChunkIndex = clampInt(parsed.currentChunkIndex, 0, 1000000, 0);
    const currentBranchKind: BranchKind = BRANCH_KINDS.has(parsed.currentBranchKind as BranchKind)
      ? (parsed.currentBranchKind as BranchKind)
      : "main";
    const chosenCrossroadLane: CrossroadLane = CROSSROAD_LANES.has(
      parsed.chosenCrossroadLane as CrossroadLane
    )
      ? (parsed.chosenCrossroadLane as CrossroadLane)
      : "main";

    const rawSpecs = (parsed.chunkSpecs ?? {}) as Record<string, unknown>;
    const curSpec = parseChunkSpec(rawSpecs.current) ?? {
      chunkIndex: currentChunkIndex,
      branchId: typeof parsed.currentBranchId === "string" ? parsed.currentBranchId : "main",
      branchKind: currentBranchKind,
      entryX: 640,
      unchosenForkExits: [],
    };

    const allocRaw = (parsed.allocatedStats ?? {}) as Record<string, unknown>;
    const allocatedStats: CoreStatAllocation = {
      power: clampInt(allocRaw.power, 0, 9999, 0),
      speed: clampInt(allocRaw.speed, 0, 9999, 0),
      energy: clampInt(allocRaw.energy, 0, 9999, 0),
      luck: clampInt(allocRaw.luck, 0, 9999, 0),
    };

    const unlockedRaw = (parsed.unlockedAbilities ?? {}) as Record<string, unknown>;
    const eqRaw = (parsed.equipped ?? {}) as Record<string, unknown>;
    const eqEnchRaw = (parsed.equippedEnchants ?? {}) as Record<string, unknown>;
    const eqQualityRaw = (parsed.equippedQualities ?? {}) as Record<string, unknown>;
    const equipped: Partial<Record<EquipSlot, string>> = {};
    const equippedEnchants: Partial<Record<EquipSlot, 1 | 2 | 3>> = {};
  const equippedQualities: Partial<Record<EquipSlot, Quality>> = {};
    for (let i = 0; i < EQUIP_SLOTS.length; i++) {
      const slot = EQUIP_SLOTS[i];
      const rawId = eqRaw[slot];
      const id = typeof rawId === "string" ? normalizeLegacyItemId(rawId) : undefined;
      if (typeof id === "string" && ITEMS[id]) {
        equipped[slot] = id;
        const q = getQuality({quality: eqQualityRaw[slot]});
        if (q > 1) equippedQualities[slot] = q;
        const e = Number(eqEnchRaw[slot]);
        if (e === 1 || e === 2 || e === 3) equippedEnchants[slot] = e;
      }
    }
    if (equipped.weapon1 && (isBow(equipped.weapon1) || ITEMS[equipped.weapon1]?.twoHanded)) {
      delete equipped.weapon2;
      delete equippedEnchants.weapon2;
      delete equippedQualities.weapon2;
    }

    const rawCue = parsed.pendingLocationCue as Record<string, unknown> | null | undefined;
    let pendingLocationCue: PendingLocationCue | null = null;
    if (
      rawCue &&
      typeof rawCue === "object" &&
      typeof rawCue.branchId === "string" &&
      typeof rawCue.title === "string"
    ) {
      pendingLocationCue = {
        branchId: rawCue.branchId,
        title: rawCue.title,
        kind: BRANCH_KINDS.has(rawCue.kind as BranchKind) ? (rawCue.kind as BranchKind) : "main",
        runSec: clampNum(rawCue.runSec, 0, 600, 0),
        revealed: Boolean(rawCue.revealed),
        musicStarted: Boolean(rawCue.musicStarted),
      };
    }

    const buffs: SavedBuffEntry[] = [];
    if (Array.isArray(parsed.buffs)) {
      for (let i = 0; i < parsed.buffs.length; i++) {
        const b = parsed.buffs[i] as Record<string, unknown> | null;
        if (!b || typeof b !== "object") continue;
        const id = b.id as BuffId;
        if (!BUFF_DEFS[id]) continue;
        const rem = clampNum(b.remainingSec, 0, 7200, 0);
        if (rem <= 0.25) continue;
        buffs.push({
          id,
          remainingSec: rem,
          maxDur: Math.max(rem, clampNum(b.maxDur, rem, 7200, rem)),
        });
      }
    }

    const rawFood = (parsed.foodRegen ?? {}) as Record<string, unknown>;
    const rawCd = (parsed.cooldowns ?? {}) as Record<string, unknown>;

    return {
      version: SAVE_SCHEMA_VERSION,
      savedAt: clampInt(parsed.savedAt, 0, 9e15, Date.now()),
      runStarted: parsed.runStarted === undefined ? true : Boolean(parsed.runStarted),
      mode: parsed.mode === "dev" ? "dev" : "play",
      runSeed,
      currentChunkIndex,
      stretch: clampInt(parsed.stretch, 1, 999999, 1 + Math.floor(currentChunkIndex / 3)),
      distanceMeters: clampNum(parsed.distanceMeters, 0, 1e9, 0),
      currentBranchId:
        typeof parsed.currentBranchId === "string" && parsed.currentBranchId.length > 0
          ? parsed.currentBranchId
          : "main",
      currentBranchKind,
      currentBranchLabel:
        typeof parsed.currentBranchLabel === "string" && parsed.currentBranchLabel.length > 0
          ? parsed.currentBranchLabel
          : "Main Road",
      currentBiomeLabel:
        typeof parsed.currentBiomeLabel === "string" && parsed.currentBiomeLabel.length > 0
          ? parsed.currentBiomeLabel
          : "Grasslands",
      chosenCrossroadLane,
      chosenCrossroadChunk: clampInt(parsed.chosenCrossroadChunk, -1, 1000000, -1),
      heroRow: clampNum(parsed.heroRow, -2e9, 4000, 3380),
      heroX: clampNum(parsed.heroX, 32, 1248, 640),
      atCamp: Boolean(parsed.atCamp),
      campFireBurnSec: clampNum(parsed.campFireBurnSec, 0, 300, 0),
      chunkSpecs: {
        behind: parseChunkSpec(rawSpecs.behind),
        current: curSpec,
        ahead: parseChunkSpec(rawSpecs.ahead),
      },
      pendingLocationCue,
      level: clampInt(parsed.level, 1, 9999, 1),
      xp: clampInt(parsed.xp, 0, 1e12, 0),
      unspentSP: clampInt(parsed.unspentSP, 0, 99999, 0),
      allocatedStats,
      hp,
      ...(typeof parsed.savedMaxHp === "number" && Number.isFinite(parsed.savedMaxHp) && parsed.savedMaxHp > 0
        ? { savedMaxHp: clampNum(parsed.savedMaxHp, 1, 1e6, hp) }
        : {}),
      ep: clampNum(parsed.ep, 0, 1e6, 50),
      gold: clampInt(parsed.gold, 0, 1e9, 25),
      grace: clampInt(parsed.grace, 0, 9999, 0),
      kills: clampInt(parsed.kills, 0, 1e9, 0),
      unlockedAbilities: {
        goldShots: Boolean(unlockedRaw.goldShots),
        goldenPotion: Boolean(unlockedRaw.goldenPotion),
        rescueStrike: Boolean(unlockedRaw.rescueStrike),
      },
      seenTutorials: Array.isArray(parsed.seenTutorials)
        ? parsed.seenTutorials.filter((x): x is string => typeof x === "string").slice(0, 64)
        : [],
      goldShotsOn: Boolean(parsed.goldShotsOn),
      flaskPotencyLvl: clampInt(parsed.flaskPotencyLvl, 0, FLASK_POTENCY_TIERS.length - 1, 0),
      flaskCostLvl: clampInt(parsed.flaskCostLvl, 0, FLASK_COST_TIERS.length - 1, 0),
      lanternLit: Boolean(parsed.lanternLit),
      lanternBurnSec: clampNum(parsed.lanternBurnSec, 0, 3600, 0),
      lanternRadiusLvl: clampInt(parsed.lanternRadiusLvl, 0, LANTERN_RADIUS_TIERS.length - 1, 0),
      lanternEffLvl: clampInt(parsed.lanternEffLvl, 0, LANTERN_EFF_TIERS.length - 1, 0),
      equipped,
      equippedEnchants,
      equippedQualities,
      quiverArrows: clampInt(parsed.quiverArrows, 0, 9999, 0),
      quiverQuality: getQuality({quality: parsed.quiverQuality}),
      quiverArrowId:
        typeof parsed.quiverArrowId === "string" && LOOT[parsed.quiverArrowId]?.arrowStar !== undefined
          ? parsed.quiverArrowId
          : "ammo-arrow-0",
      bagCapacity: clampInt(parsed.bagCapacity, DEFAULT_BAG_CAPACITY, 1000, DEFAULT_BAG_CAPACITY),
      bagSlots: Array.isArray(parsed.bagSlots) ? (parsed.bagSlots as SavedBagSlot[]) : [],
      parcelQueues:
        parsed.parcelQueues && typeof parsed.parcelQueues === "object"
          ? (parsed.parcelQueues as Record<string, ContainerParcel[]>)
          : {},
      buffs,
      foodRegen: {
        hpRate: clampNum(rawFood.hpRate, 0, 500, 0),
        epRate: clampNum(rawFood.epRate, 0, 500, 0),
        icon:
          typeof rawFood.icon === "string" && rawFood.icon.length > 0
            ? rawFood.icon
            : "./equipment/icons/food-roast-2.png",
      },
      cooldowns: {
        potionRem: clampNum(rawCd.potionRem, 0, 600, 0),
        w1Rem: clampNum(rawCd.w1Rem, 0, 600, 0),
        w2Rem: clampNum(rawCd.w2Rem, 0, 600, 0),
      },
    };
  } catch {
    return null;
  }
}

export function applyLoadedRunToState(
  state: RunState,
  save: ActiveRunSaveV1
): { markedUids: number[] } {
  const { hero } = state;
  state.level = save.level;
  state.xp = save.xp;
  state.unspentSP = save.unspentSP;
  state.allocatedStats = { ...createEmptyAllocation(), ...save.allocatedStats };
  state.gold = save.gold;
  state.grace = save.grace;
  state.kills = save.kills;
  state.distanceMeters = save.distanceMeters;
  state.stretch = save.stretch;
  state.unlockedAbilities.goldShots = save.unlockedAbilities.goldShots;
  state.unlockedAbilities.goldenPotion = save.unlockedAbilities.goldenPotion;
  state.unlockedAbilities.rescueStrike = save.unlockedAbilities.rescueStrike;
  state.seenTutorials.clear();
  for (let i = 0; i < save.seenTutorials.length; i++) state.seenTutorials.add(save.seenTutorials[i]);
  state.goldShotsOn = save.goldShotsOn;
  state.flaskPotencyLvl = save.flaskPotencyLvl;
  state.flaskCostLvl = save.flaskCostLvl;
  state.lanternLit = save.lanternLit;
  state.lanternBurnSec = save.lanternBurnSec;
  state.lanternRadiusLvl = save.lanternRadiusLvl;
  state.lanternEffLvl = save.lanternEffLvl;
  state.pendingLocationCue = save.pendingLocationCue ? { ...save.pendingLocationCue } : null;

  for (const k of Object.keys(hero.equipped) as (keyof EquippedMap)[]) delete hero.equipped[k];
  hero.equippedEnchants ??= {};
  hero.equippedQualities ??= {};
  for (const k of Object.keys(hero.equippedQualities) as EquipSlot[]) delete hero.equippedQualities[k];
  for (const k of Object.keys(hero.equippedEnchants) as (keyof EquippedEnchantsMap)[]) {
    delete hero.equippedEnchants[k];
  }
  for (let i = 0; i < EQUIP_SLOTS.length; i++) {
    const slot = EQUIP_SLOTS[i];
    const id = save.equipped[slot];
    if (id && ITEMS[id]) {
      hero.equipped[slot] = id;
      const q = save.equippedQualities?.[slot] ?? 1;
      if (q > 1) hero.equippedQualities[slot] = q;
      const ench = save.equippedEnchants[slot];
      if (ench === 1 || ench === 2 || ench === 3) {
        hero.equippedEnchants[slot] = ench;
      }
    }
  }

  const qDef = hero.equipped.back ? ITEMS[hero.equipped.back] : undefined;
  if (qDef?.backKind === "quiver" && (qDef.quiverCapacity ?? 0) > 0) {
    state.quiverQuality = save.quiverQuality ?? 1;
    state.quiverArrows = Math.max(0, Math.min(qDef.quiverCapacity!, Math.floor(save.quiverArrows ?? 0)));
    state.quiverArrowId =
      save.quiverArrowId && LOOT[save.quiverArrowId]?.arrowStar !== undefined
        ? save.quiverArrowId
        : "ammo-arrow-0";
  } else {
    state.quiverArrows = 0;
    state.quiverArrowId = "ammo-arrow-0";
    state.quiverQuality = 1;
  }

  const targetCap = Math.max(save.bagCapacity, getEffectiveBagCapacity(hero.equipped));
  const markedUids = state.bag.restoreSavedState(save.bagSlots, save.parcelQueues, targetCap);

  state.buffs.clear();
  for (let i = 0; i < save.buffs.length; i++) {
    const b = save.buffs[i];
    if (!BUFF_DEFS[b.id] || b.remainingSec <= 0.25) continue;
    state.buffs.set(b.id, {
      id: b.id,
      until: state.time + b.remainingSec,
      maxDur: Math.max(b.remainingSec, b.maxDur),
    });
  }
  state.foodRegenHpRate = state.buffs.has("food_regen") ? save.foodRegen.hpRate : 0;
  state.foodRegenEpRate = state.buffs.has("food_regen") ? save.foodRegen.epRate : 0;
  state.foodRegenIcon = save.foodRegen.icon;

  state.potionReadyAt = save.cooldowns.potionRem > 0 ? state.time + save.cooldowns.potionRem : 0;
  state.w1ReadyAt = save.cooldowns.w1Rem > 0 ? state.time + save.cooldowns.w1Rem : 0;
  state.w2ReadyAt = save.cooldowns.w2Rem > 0 ? state.time + save.cooldowns.w2Rem : 0;

  // Recalculate caps AFTER gear, allocated stats & buffs so Well Fed / Blessing Max HP is preserved!
  recalcHeroCaps(state, false);
  const migratedHp =
    save.savedMaxHp && save.savedMaxHp > 0
      ? Math.round((save.hp / save.savedMaxHp) * hero.maxHp)
      : Math.round(save.hp * 3);
  hero.hp = Math.max(1, Math.min(hero.maxHp, migratedHp));
  state.ep = Math.max(0, Math.min(state.maxEp, save.ep));
  hero.ep = state.ep;

  return { markedUids };
}

/** Equipment, weapons, tools, and stackable materials/consumables/relics can enter the Heirloom Stash (unopened chests stay in Bag per Guardrail #4). */
export function canStashItem(id: string): boolean {
  return Boolean((ITEMS[id] || LOOT[id]) && !CHESTS[id]);
}

export function loadHeirloomStash(): HeirloomStashEntry[] {
  try {
    const raw = window.localStorage.getItem(BOTRUN_STASH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const list =
      Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : [];
    const out: HeirloomStashEntry[] = [];
    for (let i = 0; i < list.length && out.length < HEIRLOOM_STASH_CAPACITY; i++) {
      const e = list[i] as Record<string, unknown> | null;
      if (!e || typeof e !== "object" || typeof e.id !== "string") continue;
      const normId = normalizeLegacyItemId(e.id);
      if (!canStashItem(normId)) continue;
      if (ITEMS[normId]) {
        const ench = Number(e.enchant);
        const qQty = typeof e.quiverQty === "number" && Number.isFinite(e.quiverQty) ? Math.max(0, Math.floor(e.quiverQty)) : undefined;
        const qAid = typeof e.quiverArrowId === "string" && LOOT[e.quiverArrowId]?.arrowStar !== undefined ? e.quiverArrowId : undefined;
        out.push({
          id: normId,
          qty: 1,
          ...(getQuality(e) > 1 ? { quality: getQuality(e) } : {}),
          ...(ench === 1 || ench === 2 || ench === 3 ? { enchant: ench as 1 | 2 | 3 } : {}),
          ...(qQty !== undefined ? { quiverQty: qQty } : {}),
          ...(qAid !== undefined ? { quiverArrowId: qAid, quiverQuality: getQuality({quality: e.quiverQuality}) } : {}),
        });
      } else {
        const qty = clampInt(e.qty, 1, 99999, 1);
        out.push({ id: normId, qty, ...(getQuality(e) > 1 ? {quality: getQuality(e)} : {}) });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function saveHeirloomStash(entries: readonly HeirloomStashEntry[]): void {
  try {
    const clean = entries.slice(0, HEIRLOOM_STASH_CAPACITY);
    window.localStorage.setItem(
      BOTRUN_STASH_KEY,
      JSON.stringify({ version: SAVE_SCHEMA_VERSION, items: clean })
    );
  } catch {
    // Ignore storage quota/access errors.
  }
}

const STAR_COLORS = ["#9a9a9a", "#d9dde2", "#f0c84b", "#ff9e2c"] as const;

export function createHeirloomStashUI(opts: {
  state: RunState;
  canModify: () => boolean;
  onChanged: () => void;
  onLayout: () => void;
  showToast: (text: string, duration?: number, iconUrl?: string) => void;
}) {
  const { state } = opts;
  const popEl = document.querySelector<HTMLElement>("#stash-pop")!;
  const slotsEl = document.querySelector<HTMLElement>("#stash-slots")!;
  const bagListEl = document.querySelector<HTMLElement>("#stash-bag-list")!;
  const countEl = document.querySelector<HTMLElement>("#stash-count")!;
  const noteEl = document.querySelector<HTMLElement>("#stash-note")!;
  const closeBtn = document.querySelector<HTMLButtonElement>("#stash-close")!;

  let entries: HeirloomStashEntry[] = loadHeirloomStash();
  let isOpenNow = false;

  const itemName = (id: string) => ITEMS[id]?.name ?? LOOT[id]?.name ?? id;
  const itemStar = (id: string): number | undefined => ITEMS[id]?.star ?? LOOT[id]?.star;

  function render() {
    const editable = opts.canModify();
    countEl.textContent = `${entries.length}/${HEIRLOOM_STASH_CAPACITY}`;
    noteEl.textContent = editable
      ? "Survives permadeath · Tap slot to withdraw, tap bag item below to stash"
      : "Survives permadeath (View only — rest at a Camp to deposit or withdraw)";

    slotsEl.innerHTML = "";
    for (let i = 0; i < HEIRLOOM_STASH_CAPACITY; i++) {
      const entry = entries[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = entry ? "stash-slot filled" : "stash-slot empty";
      if (entry) {
        btn.classList.add(`build-q${entry.quality ?? 1}`);
        const ico = getItemIcon(entry.id);
        const st = itemStar(entry.id);
        const starHtml =
          st !== undefined && st > 0
            ? `<span class="st-star" style="color:${STAR_COLORS[Math.min(3, st)]}">${"★".repeat(st)}</span>`
            : "";
        const enchHtml = entry.enchant ? `<span class="st-ench">+${entry.enchant}</span>` : "";
        const qtyHtml = entry.qty > 1 ? `<span class="st-qty">×${entry.qty}</span>` : "";
        btn.innerHTML = `
          <span class="st-ico-wrap">
            ${ico ? `<img src="${ico}" alt="">` : ""}
            ${starHtml}${enchHtml}${qtyHtml}
          </span>
          <span class="st-meta"><b>${itemName(entry.id)}</b><small>${editable ? "Tap to withdraw" : "Stashed heirloom"}</small></span>
        `;
        const iconWrap = btn.querySelector<HTMLElement>(".st-ico-wrap");
        if (iconWrap) applyEnchantIcon(iconWrap, entry.enchant ?? 0);
        btn.disabled = !editable;
        btn.onclick = () => {
          if (!opts.canModify()) {
            opts.showToast("Rest at a Camp to withdraw Heirlooms", 1.6);
            return;
          }
          let meta = withQuality(withEnchantMeta(undefined, entry.enchant ?? 0), entry.quality ?? 1);
          if (entry.quiverQty !== undefined || entry.quiverArrowId) {
            meta = {
              ...(meta ?? {}),
              ...(entry.quiverQty !== undefined ? { quiverQty: entry.quiverQty } : {}),
              ...(entry.quiverArrowId ? { quiverArrowId: entry.quiverArrowId, quiverQuality: entry.quiverQuality ?? 1 } : {}),
            };
          }
          const added = state.bag.add(entry.id, entry.qty, meta);
          if (added <= 0) {
            opts.showToast("Bag is full", 1.5);
            return;
          }
          if (added >= entry.qty) {
            entries.splice(i, 1);
          } else {
            entry.qty -= added;
          }
          saveHeirloomStash(entries);
          sfx.play("equip_gear", 0.72);
          opts.showToast(
            `Withdrew ${itemName(entry.id)}${entry.enchant ? ` +${entry.enchant}` : ""}${added > 1 ? ` ×${added}` : ""}`,
            1.6,
            ico
          );
          render();
          opts.onChanged();
        };
      } else {
        btn.innerHTML = `<span class="st-empty-lbl">EMPTY HEIRLOOM SLOT ${i + 1}</span>`;
        btn.disabled = true;
      }
      slotsEl.appendChild(btn);
    }

    bagListEl.innerHTML = "";
    const eligible = state.bag.slots.filter(s => s.qty > 0 && canStashItem(s.id));
    if (!editable) {
      const msg = document.createElement("div");
      msg.className = "stash-empty-msg";
      msg.textContent = "Reach a Camp (or start a fresh Bot) to swap Heirlooms.";
      bagListEl.appendChild(msg);
      return;
    }
    if (eligible.length === 0) {
      const msg = document.createElement("div");
      msg.className = "stash-empty-msg";
      msg.textContent = "No stashable items in Bag (open Chests first).";
      bagListEl.appendChild(msg);
      return;
    }

    for (let i = 0; i < eligible.length; i++) {
      const s = eligible[i];
      const ench = getSlotEnchant(s.meta);
      const mergeableIdx =
        !ITEMS[s.id] && isStackableItem(s.id)
          ? entries.findIndex(e => e.id === s.id && !e.enchant && (e.quality ?? 1) === getQuality(s.meta))
          : -1;
      const canDeposit = mergeableIdx >= 0 || entries.length < HEIRLOOM_STASH_CAPACITY;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `stash-bag-chip build-q${getQuality(s.meta)}`;
      chip.disabled = !canDeposit;
      const ico = getItemIcon(s.id);
      chip.title = `${itemName(s.id)}${ench > 0 ? ` +${ench}` : ""}${s.qty > 1 ? ` ×${s.qty}` : ""} — tap to stash`;
      chip.innerHTML = `
        ${ico ? `<img src="${ico}" alt="">` : ""}
        ${ench > 0 ? `<span class="st-ench">+${ench}</span>` : ""}
        ${s.qty > 1 ? `<small>×${s.qty}</small>` : ""}
      `;
      applyEnchantIcon(chip, ench);
      chip.onclick = () => {
        if (!opts.canModify()) return;
        const liveSlot = state.bag.findByUid(s.uid);
        if (!liveSlot || liveSlot.qty <= 0) {
          render();
          return;
        }
        const slotEnch = getSlotEnchant(liveSlot.meta);
        const mIdx =
          !ITEMS[liveSlot.id] && isStackableItem(liveSlot.id)
            ? entries.findIndex(e => e.id === liveSlot.id && !e.enchant && (e.quality ?? 1) === getQuality(liveSlot.meta))
            : -1;
        if (mIdx < 0 && entries.length >= HEIRLOOM_STASH_CAPACITY) {
          opts.showToast("Heirloom Stash full (2/2)", 1.5);
          return;
        }
        const removed = state.bag.removeByUid(liveSlot.uid, liveSlot.qty);
        if (removed <= 0) return;
        if (mIdx >= 0) {
          entries[mIdx].qty += removed;
        } else {
          const rawQ = liveSlot.meta?.quiverQty;
          const rawQa = liveSlot.meta?.quiverArrowId;
          entries.push({
            id: liveSlot.id,
            qty: ITEMS[liveSlot.id] ? 1 : removed,
            ...(getQuality(liveSlot.meta) > 1 ? { quality: getQuality(liveSlot.meta) } : {}),
            ...(slotEnch === 1 || slotEnch === 2 || slotEnch === 3 ? { enchant: slotEnch } : {}),
            ...(typeof rawQ === "number" && Number.isFinite(rawQ) ? { quiverQty: Math.max(0, Math.floor(rawQ)) } : {}),
            ...(typeof rawQa === "string" && LOOT[rawQa]?.arrowStar !== undefined ? { quiverArrowId: rawQa, quiverQuality: getQuality({quality: liveSlot.meta?.quiverQuality}) } : {}),
          });
        }
        saveHeirloomStash(entries);
        sfx.play("equip_gear", 0.72);
        opts.showToast(
          `Stashed ${itemName(liveSlot.id)}${slotEnch > 0 ? ` +${slotEnch}` : ""}${removed > 1 ? ` ×${removed}` : ""}`,
          1.6,
          ico
        );
        render();
        opts.onChanged();
      };
      bagListEl.appendChild(chip);
    }
  }

  function open() {
    entries = loadHeirloomStash();
    isOpenNow = true;
    popEl.hidden = false;
    render();
    opts.onLayout();
  }

  function close() {
    if (!isOpenNow && popEl.hidden) return;
    isOpenNow = false;
    popEl.hidden = true;
    opts.onLayout();
  }

  function toggle() {
    if (isOpenNow) close();
    else open();
  }

  closeBtn.onclick = () => {
    sfx.play("ui_click");
    close();
  };
  popEl.addEventListener("pointerdown", e => e.stopPropagation());
  popEl.addEventListener("click", e => e.stopPropagation());

  return {
    open,
    close,
    toggle,
    isOpen: () => isOpenNow,
    getCount: () => entries.length,
    refresh: () => {
      entries = loadHeirloomStash();
      if (isOpenNow) render();
    },
  };
}
