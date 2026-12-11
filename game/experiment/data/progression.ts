import { CREATURES, MOB_NAMES, type MobKind } from "./creatures";
import {
  CLOTH_SPECS,
  type EquipSlot,
  type EquippedMap,
  ITEMS,
  isBow,
  sumEquipmentStats,
} from "./items";
import type { BeastMutationInfo, BeastMutationKind } from "../state";
import {
  type ComputedStats,
  type CoreStatAllocation,
  type CoreStatKey,
  SP_PER_LEVEL,
  type SpeciesStatBaseline,
  type StatModifiers,
  computeActorStats,
  createEmptyAllocation,
} from "../stats";

/**
 * Slice 5 Unified Enemy Potency Budget (`EPB`) & Shared 4-Stat NPC/Beast Progression:
 *   EPB = Count^0.75 * (BaseCost + Level + GearOrAffix)
 */
export type EncounterProfileId =
  | "duelist"
  | "elite_pack"
  | "patrol"
  | "loot_squad"
  | "swarm"
  | "bullet_hell";

export interface EncounterProfileSpec {
  id: EncounterProfileId;
  weight: number;
  minCount: number;
  maxCount: number;
  /** Fraction of individual unit budget spent on Gear (humanoids) or Mutations (wildlife). */
  gearShare: number;
  /** Extra Lucky Treasure Mob probability bump on this profile. */
  treasureBonus: number;
  /** Prefer ranged bows (humanoids) or Venomous Spitter mutations (wildlife). */
  preferRanged?: boolean;
}

export const ENCOUNTER_PROFILES: readonly EncounterProfileSpec[] = [
  { id: "duelist", weight: 0.24, minCount: 1, maxCount: 1, gearShare: 0.48, treasureBonus: 0.0035 },
  { id: "elite_pack", weight: 0.2, minCount: 2, maxCount: 3, gearShare: 0.38, treasureBonus: 0.003 },
  { id: "patrol", weight: 0.24, minCount: 2, maxCount: 4, gearShare: 0.3, treasureBonus: 0.002 },
  { id: "loot_squad", weight: 0.08, minCount: 2, maxCount: 4, gearShare: 0.42, treasureBonus: 0.012 },
  { id: "swarm", weight: 0.14, minCount: 5, maxCount: 8, gearShare: 0.16, treasureBonus: 0.0015 },
  { id: "bullet_hell", weight: 0.1, minCount: 3, maxCount: 5, gearShare: 0.34, treasureBonus: 0.002, preferRanged: true },
];

/** Base intrinsic potency cost per species before Level and Gear/Mutation budget. */
export const SPECIES_BASE_COST: Record<MobKind, number> = {
  chicken: 2,
  pig: 4,
  cow: 5,
  slime: 6,
  boar: 8,
  shroom: 8,
  spider: 9,
  wolf: 10,
  human: 11,
  bear: 28,
  goblin_trader: 99,
  trader_mule: 99,
};

const SPECIES_SP_WEIGHTS: Record<MobKind, Readonly<Record<CoreStatKey, number>>> = {
  chicken: { power: 0.1, speed: 0.55, energy: 0.15, luck: 0.2 },
  pig: { power: 0.22, speed: 0.2, energy: 0.46, luck: 0.12 },
  cow: { power: 0.2, speed: 0.12, energy: 0.58, luck: 0.1 },
  slime: { power: 0.22, speed: 0.14, energy: 0.52, luck: 0.12 },
  boar: { power: 0.42, speed: 0.28, energy: 0.22, luck: 0.08 },
  shroom: { power: 0.25, speed: 0.15, energy: 0.38, luck: 0.22 },
  spider: { power: 0.36, speed: 0.42, energy: 0.12, luck: 0.1 },
  wolf: { power: 0.38, speed: 0.4, energy: 0.14, luck: 0.08 },
  bear: { power: 0.44, speed: 0.14, energy: 0.34, luck: 0.08 },
  human: { power: 0.32, speed: 0.26, energy: 0.28, luck: 0.14 },
  goblin_trader: { power: 0.1, speed: 0.2, energy: 0.3, luck: 0.4 },
  trader_mule: { power: 0.1, speed: 0.2, energy: 0.6, luck: 0.1 },
};

type HumanArchetype = "bruiser" | "cutthroat" | "marksman" | "warlord" | "fortune";

const HUMAN_ARCHETYPE_WEIGHTS: Record<HumanArchetype, Readonly<Record<CoreStatKey, number>>> = {
  bruiser: { power: 0.44, speed: 0.18, energy: 0.3, luck: 0.08 },
  cutthroat: { power: 0.32, speed: 0.42, energy: 0.14, luck: 0.12 },
  marksman: { power: 0.34, speed: 0.38, energy: 0.16, luck: 0.12 },
  warlord: { power: 0.34, speed: 0.18, energy: 0.4, luck: 0.08 },
  fortune: { power: 0.24, speed: 0.24, energy: 0.18, luck: 0.34 },
};

export interface RolledUnitSpec {
  name: string;
  kind: MobKind;
  level: number;
  danger: number;
  equipped: EquippedMap;
  allocatedStats: CoreStatAllocation;
  actorStats: ComputedStats;
  baseHp: number;
  baseDmg: number;
  speed: number;
  aggro: number;
  xp: number;
  isLeader: boolean;
  isTreasureMob: boolean;
  mutation: BeastMutationInfo | null;
  visualScale: number;
  packCount: number;
  offsetXDelta: number;
  rowDelta: number;
}

const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Compute target Encounter Potency Budget (`EPB`) from road zone progress, stretch, and optional branch multiplier. */
export function computeEncounterEpb(zoneProgress01: number, stretch = 1, branchMult = 1): number {
  const z = clamp(zoneProgress01, 0, 1);
  const stretchBonus = Math.max(0, stretch - 1);
  // Early south meadow starts gentle (~6..12 EPB); deep northern forest & higher stretches climb smoothly.
  const baseEpb = 6 + z * 24 + stretchBonus * (16 + z * 12);
  return Math.max(3, baseEpb * branchMult * (0.88 + Math.random() * 0.26));
}

/** Biome minimum Level floor from road progress & stretch. */
export function getBiomeLevelFloor(zoneProgress01: number, stretch = 1): number {
  const z = clamp(zoneProgress01, 0, 1);
  return Math.max(1, 1 + Math.floor(z * 3) + Math.max(0, stretch - 1) * 3);
}

/** Compact 2-unit profile used on the current short test road when rolling a sparse duo instead of a solo mob. */
const SPARSE_DUO_PROFILE: EncounterProfileSpec = {
  id: "elite_pack",
  weight: 0.24,
  minCount: 2,
  maxCount: 2,
  gearShare: 0.34,
  treasureBonus: 0.02,
};

export function pickEncounterProfile(
  kind: MobKind,
  zoneProgress01: number,
  stretch = 1,
  shortRoadSparse = true
): EncounterProfileSpec {
  // Short 3-chunk test road: treat the road as a brief early stretch with sparse solo (~78%) or duo (~22%) encounters.
  if (shortRoadSparse) {
    if (kind === "bear") return ENCOUNTER_PROFILES[0];
    if (kind === "chicken") return Math.random() < 0.65 ? ENCOUNTER_PROFILES[0] : SPARSE_DUO_PROFILE;
    if (kind === "cow" || kind === "pig") return ENCOUNTER_PROFILES[0];
    return Math.random() < 0.78 ? ENCOUNTER_PROFILES[0] : SPARSE_DUO_PROFILE;
  }

  // Passive farm critters & early south meadow keep gentle counts; bears prefer solo/duo elites.
  if (kind === "bear") {
    return stretch >= 3 && Math.random() < 0.32
      ? ENCOUNTER_PROFILES[1] // elite_pack (duo bears late-game!)
      : ENCOUNTER_PROFILES[0]; // duelist (solo champion bear)
  }
  if (kind === "chicken" || kind === "cow" || kind === "pig") {
    return zoneProgress01 < 0.25 && stretch === 1
      ? ENCOUNTER_PROFILES[0]
      : Math.random() < 0.72
        ? ENCOUNTER_PROFILES[0]
        : ENCOUNTER_PROFILES[2];
  }
  // Early south road (< 18% of stretch 1) favors solo/duo encounters so naked Lv.1 starter Bots ramp smoothly.
  if (stretch === 1 && zoneProgress01 < 0.22) {
    return Math.random() < 0.7 ? ENCOUNTER_PROFILES[0] : ENCOUNTER_PROFILES[2];
  }

  let total = 0;
  for (const p of ENCOUNTER_PROFILES) total += p.weight;
  let r = Math.random() * total;
  for (const p of ENCOUNTER_PROFILES) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return ENCOUNTER_PROFILES[0];
}

/** Allocate `(level - 1) * 3` SP across `PWR / SPD / ENR / LCK` using species or humanoid archetype weights. */
export function allocateNpcStatPoints(
  kind: MobKind,
  level: number,
  archetype?: HumanArchetype,
  bonusLuckSp = 0
): CoreStatAllocation {
  const alloc = createEmptyAllocation();
  const totalSp = Math.max(0, level - 1) * SP_PER_LEVEL;
  const weights = kind === "human" && archetype ? HUMAN_ARCHETYPE_WEIGHTS[archetype] : SPECIES_SP_WEIGHTS[kind];
  const keys: readonly CoreStatKey[] = ["power", "speed", "energy", "luck"];

  for (let s = 0; s < totalSp; s++) {
    let r = Math.random();
    let chosen: CoreStatKey = "power";
    for (const k of keys) {
      r -= weights[k];
      if (r <= 0) {
        chosen = k;
        break;
      }
    }
    alloc[chosen]++;
  }
  if (bonusLuckSp > 0) {
    alloc.luck += bonusLuckSp;
  }
  return alloc;
}

const MELEE_KEYS_1H = ["club", "shank", "hammer", "mace", "axe", "sword"] as const;
const ALL_MELEE_KEYS = ["club", "shank", "hammer", "mace", "axe", "sword", "spear"] as const;

/**
 * Humanoid Virtual Shopper:
 * Spends `gearBudgetGold` (`1 EPB gear point ≈ 4.5 virtual Gold`) prioritizing weapons first,
 * filling Cloth armor slots, and running virtual 3-of-a-kind star upgrades (`0★ -> 3★`) boosted by `LCK`.
 */
export function shopHumanoidEquipment(
  gearBudgetPoints: number,
  luckStat: number,
  opts?: { preferBow?: boolean; preferDual?: boolean; isLeader?: boolean }
): EquippedMap {
  const equipped: EquippedMap = {};
  let gold = Math.max(0, Math.round(gearBudgetPoints * 4.6 + (opts?.isLeader ? 24 : 0)));
  if (gold < 5) return equipped;

  const luckBonus = Math.min(0.32, Math.max(0, luckStat - 1) * 0.025);
  const pickAffordableStar = (prices: readonly [number, number, number, number], maxBudgetShare: number): 0 | 1 | 2 | 3 | null => {
    const cap = gold * maxBudgetShare;
    let best: 0 | 1 | 2 | 3 | null = null;
    for (const st of [0, 1, 2, 3] as const) {
      if (prices[st] <= cap) best = st;
    }
    if (best === null && gold >= prices[0]) best = 0;
    if (best !== null && best < 3 && Math.random() < luckBonus && gold >= prices[best]) {
      // High-LCK virtual shop star roll!
      best = (best + 1) as 1 | 2 | 3;
    }
    return best;
  };

  // 1) Weapon priority first
  const useBow = Boolean(opts?.preferBow || (!opts?.preferDual && Math.random() < 0.22));
  if (useBow) {
    const bowPrices: readonly [number, number, number, number] = [12, 24, 44, 78];
    const st = pickAffordableStar(bowPrices, 0.58);
    if (st !== null) {
      equipped.weapon1 = `weapon-bow-${st}`;
      gold = Math.max(0, gold - bowPrices[st]);
    }
  } else {
    const key = pick(opts?.preferDual ? MELEE_KEYS_1H : ALL_MELEE_KEYS);
    const prices: readonly [number, number, number, number] = [
      ITEMS[`weapon-${key}-0`]?.price ?? 12,
      ITEMS[`weapon-${key}-1`]?.price ?? 25,
      ITEMS[`weapon-${key}-2`]?.price ?? 46,
      ITEMS[`weapon-${key}-3`]?.price ?? 82,
    ];
    const st = pickAffordableStar(prices, 0.54);
    if (st !== null) {
      const wId = `weapon-${key}-${st}`;
      equipped.weapon1 = wId;
      gold = Math.max(0, gold - prices[st]);

      // Optional dual-wield offhand for 1H Cutthroats / Warlords with surplus budget
      if (!ITEMS[wId]?.twoHanded && gold >= 12 && (opts?.preferDual || Math.random() < 0.28)) {
        const offKey = pick(MELEE_KEYS_1H);
        const offPrices: readonly [number, number, number, number] = [
          ITEMS[`weapon-${offKey}-0`]?.price ?? 10,
          ITEMS[`weapon-${offKey}-1`]?.price ?? 22,
          ITEMS[`weapon-${offKey}-2`]?.price ?? 42,
          ITEMS[`weapon-${offKey}-3`]?.price ?? 74,
        ];
        const offSt = pickAffordableStar(offPrices, 0.45);
        if (offSt !== null) {
          equipped.weapon2 = `weapon-${offKey}-${offSt}`;
          gold = Math.max(0, gold - offPrices[offSt]);
        }
      }
    }
  }

  // 2) Buy Cloth armor pieces & combine/upgrade stars with remaining virtual Gold
  const clothPrices: readonly [number, number, number, number] = [6, 14, 28, 52];
  const slotOrder = [...CLOTH_SPECS].sort(() => Math.random() - 0.5);
  for (const spec of slotOrder) {
    if (gold < clothPrices[0]) break;
    equipped[spec.slot] = `cloth-${spec.key}-0`;
    gold -= clothPrices[0];
  }

  // 3) Virtual 3-of-a-kind star upgrade pass (`0★ -> 1★ -> 2★ -> 3★`)
  for (let pass = 0; pass < 8 && gold >= 8; pass++) {
    let upgraded = false;
    for (const spec of slotOrder) {
      const curId = equipped[spec.slot];
      if (!curId) continue;
      const curItem = ITEMS[curId];
      if (!curItem || curItem.star >= 3 || !curItem.nextId) continue;
      const nextItem = ITEMS[curItem.nextId];
      const stepCost = Math.max(6, Math.round((nextItem.price - curItem.price) * (1 - luckBonus * 0.35)));
      if (gold >= stepCost) {
        equipped[spec.slot] = nextItem.id;
        gold -= stepCost;
        upgraded = true;
      }
    }
    if (!upgraded) break;
  }

  return equipped;
}

const MUTATION_ALLOWED_BY_KIND: Record<MobKind, readonly BeastMutationKind[]> = {
  chicken: ["rabid", "alpha"],
  pig: ["alpha", "hardened"],
  cow: ["hardened", "alpha"],
  slime: ["spitter", "hardened", "alpha"],
  boar: ["rabid", "hardened", "alpha"],
  shroom: ["spitter", "alpha", "hardened"],
  spider: ["spitter", "rabid", "alpha"],
  wolf: ["rabid", "alpha"],
  bear: ["alpha", "hardened", "rabid"],
  human: [],
  goblin_trader: [],
  trader_mule: [],
};

const MUTATION_PREFIX: Record<BeastMutationKind, readonly [string, string, string]> = {
  alpha: ["Stout", "Alpha", "Dire Alpha"],
  rabid: ["Feral", "Rabid", "Frenzied"],
  hardened: ["Tough", "Hardened", "Ironhide"],
  spitter: ["Venom", "Spitting", "Blight Spitter"],
};

/** Roll a `1★–3★` Beast Mutation from available `gearOrAffix` EPB points (`null` when `0★` baseline). */
export function rollBeastMutation(
  kind: MobKind,
  affixBudgetPoints: number,
  preferRanged = false
): { mutation: BeastMutationInfo | null; mods: StatModifiers; visualScale: number } {
  const allowed = MUTATION_ALLOWED_BY_KIND[kind];
  if (!allowed || allowed.length === 0 || affixBudgetPoints < 2.4) {
    return { mutation: null, mods: {}, visualScale: 1 };
  }

  const star: 1 | 2 | 3 = affixBudgetPoints >= 11 ? 3 : affixBudgetPoints >= 5.5 ? 2 : 1;
  let mutKind: BeastMutationKind;
  if (preferRanged && allowed.includes("spitter")) {
    mutKind = "spitter";
  } else {
    mutKind = pick(allowed);
  }

  const prefix = MUTATION_PREFIX[mutKind][star - 1];
  const mutation: BeastMutationInfo = { kind: mutKind, star, prefix };

  if (mutKind === "alpha") {
    return {
      mutation,
      visualScale: 1 + star * 0.085,
      mods: {
        mult: {
          maxHp: 0.22 * star,
          power: 0.15 * star,
        },
        add: {
          ccBreak: 0.08 * star,
        },
      },
    };
  }
  if (mutKind === "rabid") {
    return {
      mutation,
      visualScale: 1 + star * 0.03,
      mods: {
        mult: {
          moveSpeed: 0.12 * star,
          attackSpeed: 0.14 * star,
        },
        add: {
          efctChance: 0.1 * star,
          critChance: 0.05 * star,
        },
      },
    };
  }
  if (mutKind === "hardened") {
    return {
      mutation,
      visualScale: 1 + star * 0.05,
      mods: {
        mult: {
          maxHp: 0.15 * star,
        },
        add: {
          blockChance: 0.12 * star,
          blockDmgRdct: 0.08 * star,
          ccBreak: 0.1 * star,
        },
      },
    };
  }
  // spitter (Venomous / Spitter ranged beast)
  return {
    mutation,
    visualScale: 1 + star * 0.04,
    mods: {
      mult: {
        maxHp: 0.1 * star,
      },
      add: {
        efctChance: 0.14 * star,
        castSpeed: 0.1 * star,
      },
    },
  };
}

export function buildSpeciesBaseline(kind: MobKind, strength01: number): SpeciesStatBaseline {
  const def = CREATURES[kind];
  const t = clamp(strength01, 0, 1);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const baseHp = Math.round(lerp(def.stats.hp[0], def.stats.hp[1]));
  const baseMoveSpeed = Math.round(lerp(def.stats.speed[0], def.stats.speed[1]));
  const baseAttackSpeed = +(1 / Math.max(0.35, def.combat.attackCd)).toFixed(3);
  const midDmg = lerp(def.stats.dmg[0], def.stats.dmg[1]);
  const dmgMin = Math.max(1, Math.round(midDmg * 0.85));
  const dmgMax = Math.max(dmgMin, Math.round(midDmg * 1.15));
  return {
    baseHp,
    hpPerLevel: kind === "bear" ? 26 : kind === "human" ? 11 : Math.max(3, Math.round(baseHp * 0.11)),
    baseEp: kind === "human" ? 48 : 34,
    epPerLevel: kind === "human" ? 6 : 3,
    baseMoveSpeed,
    baseAttackSpeed,
    dmgMin,
    dmgMax,
    dmgPerLevel: kind === "bear" ? 2.6 : kind === "human" ? 1.35 : Math.max(0.4, +(midDmg * 0.12).toFixed(2)),
  };
}

/** Compute shared `ComputedStats` for any NPC or animal actor. */
export function computeNpcOrBeastStats(opts: {
  kind: MobKind;
  level: number;
  strength01: number;
  equipped: EquippedMap;
  allocated: CoreStatAllocation;
  extraMods?: StatModifiers;
}): ComputedStats {
  const equipStats = sumEquipmentStats(opts.equipped);
  const hasWep = Boolean(opts.equipped.weapon1 || opts.equipped.weapon2);
  const hasMelee = hasWep && !isBow(opts.equipped.weapon1);
  const isDual = Boolean(opts.equipped.weapon1 && opts.equipped.weapon2);
  const speciesBase = buildSpeciesBaseline(opts.kind, opts.strength01);
  return computeActorStats(
    {
      level: opts.level,
      exp: 0,
      unspentSP: 0,
      allocated: opts.allocated,
      equipStats,
      hasWeapon: hasWep,
      hasMeleeWeapon: opts.kind === "human" ? hasMelee : false,
      isDualWield: isDual,
      speciesBase,
    },
    opts.extraMods
  );
}

/**
 * Roll a complete `EPB`-scaled encounter group (`1..8` units) for a road slot or biome spawn:
 *   EPB = Count^0.75 * (BaseCost + Level + GearOrAffix)
 */
export function rollEpbEncounterGroup(opts: {
  kind: MobKind;
  zoneProgress01: number;
  stretch: number;
  heroLuckMult?: number;
  branchMult?: number;
  forceSingle?: boolean;
  allowTreasure?: boolean;
  shortRoadSparse?: boolean;
  forceTreasure?: boolean;
  forceLeader?: boolean;
  customTitle?: string;
}): RolledUnitSpec[] {
  const { kind, zoneProgress01, stretch } = opts;
  const isShortSparse = opts.shortRoadSparse !== false;
  const epb = computeEncounterEpb(zoneProgress01, isShortSparse ? 1 + (stretch - 1) * 0.45 : stretch, opts.branchMult ?? 1);
  const baseCost = SPECIES_BASE_COST[kind] ?? 6;
  const levelFloor = getBiomeLevelFloor(zoneProgress01, stretch);
  const profile = opts.forceSingle
    ? ENCOUNTER_PROFILES[0]
    : pickEncounterProfile(kind, zoneProgress01, stretch, isShortSparse);

  // Choose Count within profile bounds such that individual budget >= BaseCost + levelFloor * 0.75
  let maxAffordableCount = profile.maxCount;
  while (
    maxAffordableCount > profile.minCount &&
    epb / Math.pow(maxAffordableCount, 0.75) < baseCost + levelFloor * 0.85
  ) {
    maxAffordableCount--;
  }
  const count = opts.forceSingle
    ? 1
    : profile.minCount + Math.floor(Math.random() * Math.max(1, maxAffordableCount - profile.minCount + 1));

  const unitBudget = Math.max(baseCost + 1, epb / Math.pow(count, 0.75));
  const surplus = Math.max(0, unitBudget - baseCost);
  const rawGearBudget = surplus * profile.gearShare;
  const levelBudget = surplus - rawGearBudget;
  const baseLevel = clamp(Math.max(levelFloor, 1 + Math.floor(levelBudget * 0.62)), 1, 40);

  const heroLuckScale = 1 + Math.min(0.85, Math.max(0, (opts.heroLuckMult ?? 1) - 1) * 0.45);
  const def = CREATURES[kind];

  // Shared squad outfit template for 4+ humanoid packs so `ActorSheetPool <= 6` hits 100% cache!
  const squadHumanArchetype: HumanArchetype = profile.preferRanged
    ? "marksman"
    : pick(["bruiser", "cutthroat", "warlord", "marksman"]);
  const sharedSquadKit: EquippedMap | null =
    kind === "human" && count >= 3
      ? shopHumanoidEquipment(rawGearBudget, 2, {
          preferBow: profile.preferRanged,
          preferDual: squadHumanArchetype === "cutthroat",
        })
      : null;

  // Roll Mu Online-style Golden Lucky Mob AT MOST ONCE per encounter group (never on farm critters, <= 1 per stretch).
  const canRollTreasure =
    opts.allowTreasure !== false &&
    kind !== "chicken" &&
    kind !== "pig" &&
    kind !== "cow" &&
    zoneProgress01 >= 0.16;
  const baseTreasureRate = isShortSparse ? 0.022 : profile.treasureBonus;
  const groupTreasureOdds = canRollTreasure
    ? Math.min(0.045, baseTreasureRate * heroLuckScale)
    : 0;
  const groupHasTreasure = Boolean(opts.forceTreasure) || (groupTreasureOdds > 0 && Math.random() < groupTreasureOdds);

  const out: RolledUnitSpec[] = [];
  for (let i = 0; i < count; i++) {
    const isLeader = (Boolean(opts.forceLeader) || count >= 3) && i === 0;
    const isTreasureMob = groupHasTreasure && i === 0;

    const unitLevel = clamp(baseLevel + (isLeader ? 1 : 0) + (isTreasureMob ? 1 : 0), 1, 45);
    const strength01 = clamp(zoneProgress01 * 0.75 + (isLeader ? 0.22 : Math.random() * 0.25), 0, 1);
    const archetype: HumanArchetype = isTreasureMob
      ? "fortune"
      : isLeader
        ? "warlord"
        : squadHumanArchetype;
    const allocatedStats = allocateNpcStatPoints(kind, unitLevel, archetype, isTreasureMob ? 6 : 0);

    let equipped: EquippedMap = {};
    let mutation: BeastMutationInfo | null = null;
    let extraMods: StatModifiers | undefined;
    let visualScale = 1;

    if (kind === "human") {
      if (sharedSquadKit && !isLeader && !isTreasureMob) {
        equipped = { ...sharedSquadKit };
      } else {
        equipped = shopHumanoidEquipment(
          rawGearBudget * (isLeader ? 1.45 : isTreasureMob ? 1.75 : 1),
          1 + allocatedStats.luck,
          {
            preferBow: profile.preferRanged && !isLeader,
            preferDual: archetype === "cutthroat",
            isLeader: isLeader || isTreasureMob,
          }
        );
      }
      if (isTreasureMob) {
        visualScale = 1.08;
      }
    } else {
      const mut = rollBeastMutation(
        kind,
        rawGearBudget * (isLeader ? 1.5 : isTreasureMob ? 1.55 : 1),
        Boolean(profile.preferRanged)
      );
      mutation = mut.mutation;
      extraMods = mut.mods;
      visualScale = mut.visualScale * (isTreasureMob ? 1.12 : 1);
    }

    // Mu Online Golden Monster rule: VERY HIGH HP (~4.0x) + high CC resistance, LOW ATTACK (~0.45x), RARE LOOT!
    if (isTreasureMob) {
      extraMods = {
        add: {
          ...(extraMods?.add ?? {}),
          ccBreak: (extraMods?.add?.ccBreak ?? 0) + 0.35,
        },
        mult: {
          ...(extraMods?.mult ?? {}),
          maxHp: (extraMods?.mult?.maxHp ?? 0) + 3.0,
        },
      };
    }

    const rawActorStats = computeNpcOrBeastStats({
      kind,
      level: unitLevel,
      strength01,
      equipped,
      allocated: allocatedStats,
      extraMods,
    });
    const actorStats: ComputedStats = isTreasureMob
      ? {
          ...rawActorStats,
          minBasicAtkDmg: Math.max(2, Math.round(rawActorStats.minBasicAtkDmg * 0.45)),
          maxBasicAtkDmg: Math.max(3, Math.round(rawActorStats.maxBasicAtkDmg * 0.45)),
        }
      : rawActorStats;

    const baseName = MOB_NAMES[kind];
    let displayName = baseName;
    if (opts.customTitle && i === 0) {
      displayName = opts.customTitle;
    } else if (isTreasureMob) {
      displayName = `Golden ${baseName}`;
    } else if (mutation) {
      displayName = `${mutation.prefix} ${baseName}`;
    } else if (isLeader && kind === "human") {
      displayName = "Bandit Captain";
    }

    // Pack XP scales gently per minion (`1 / count^0.22`) so swarms reward well without runaway instant multi-levels.
    const rawXp = def.stats.xp[0] + (def.stats.xp[1] - def.stats.xp[0]) * strength01 + (unitLevel - 1) * 4;
    const xp = Math.max(
      2,
      Math.round((rawXp / Math.pow(count, 0.22)) * (isLeader ? 1.35 : 1) * (isTreasureMob ? 1.6 : 1))
    );

    const spreadAngle = count <= 1 ? 0 : (i / count) * Math.PI * 2 + 0.4;
    const spreadRad = count <= 1 ? 0 : isLeader ? 0 : 18 + Math.min(34, count * 3.5);
    const offsetXDelta = Math.round(Math.cos(spreadAngle) * spreadRad);
    const rowDelta = Math.round(Math.sin(spreadAngle) * spreadRad * 0.85);

    out.push({
      name: displayName,
      kind,
      level: unitLevel,
      danger: clamp(strength01 + (unitLevel - 1) * 0.06 + (isTreasureMob ? 0.25 : 0), 0, 1.5),
      equipped,
      allocatedStats,
      actorStats,
      baseHp: Math.max(10, actorStats.maxHp - sumEquipmentStats(equipped).hp),
      baseDmg: Math.round((actorStats.minBasicAtkDmg + actorStats.maxBasicAtkDmg) * 0.5),
      speed: Math.round(actorStats.moveSpeed),
      aggro: def.stats.aggro + (mutation?.kind === "spitter" || isBow(equipped.weapon1) ? 28 : 0),
      xp,
      isLeader: isLeader || isTreasureMob || (mutation !== null && mutation.star >= 3),
      isTreasureMob,
      mutation,
      visualScale,
      packCount: count,
      offsetXDelta,
      rowDelta,
    });
  }

  return out;
}

/** Per-minion item/intact-gear drop multiplier (`1 / Count^0.75`) so packs don't spam-overflow 200-slot bags. */
export function getPackItemDropScale(packCount = 1): number {
  if (packCount <= 1) return 1;
  return 1 / Math.pow(packCount, 0.75);
}

/**
 * Roll the Bandit-Overrun Camp garrison (`1` Boss/Chieftain + `3` Bandit Raiders) around a roadside campfire.
 */
export function rollOverrunCampGarrison(opts: {
  campRow: number;
  campX: number;
  roadAtCampX: number;
  stretch: number;
}): RolledUnitSpec[] {
  const zoneProgress01 = clamp((3100 - opts.campRow) / 10000, 0, 1);
  const levelFloor = getBiomeLevelFloor(zoneProgress01, opts.stretch);
  const epb = computeEncounterEpb(Math.max(0.32, zoneProgress01), opts.stretch, 1.35);
  const campOffsetX = Math.round(opts.campX - opts.roadAtCampX);
  const side = campOffsetX >= 0 ? 1 : -1;

  // Garrison positions straddle BOTH the campfire clearing AND the nearby road edge so auto-running Bots engage!
  const posts: readonly {
    role: "boss" | "archer" | "cutthroat" | "raider";
    dx: number;
    dRow: number;
  }[] = [
    { role: "boss", dx: campOffsetX - side * 24, dRow: -12 },
    { role: "raider", dx: Math.round(campOffsetX * 0.35), dRow: 28 },
    { role: "cutthroat", dx: Math.round(campOffsetX * 0.55) + side * 14, dRow: -26 },
    { role: "archer", dx: campOffsetX + side * 18, dRow: 18 },
  ];

  const sharedRaiderGearBudget = Math.max(5, (epb - 11) * 0.42);
  const sharedMeleeKit = shopHumanoidEquipment(sharedRaiderGearBudget, 2, { preferDual: false });
  if (!sharedMeleeKit.weapon1) sharedMeleeKit.weapon1 = "weapon-club-0";

  const units: RolledUnitSpec[] = [];
  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    const isBoss = post.role === "boss";
    const unitLevel = clamp(levelFloor + (isBoss ? 2 : 0), 2, 45);
    const archetype: HumanArchetype = isBoss
      ? "warlord"
      : post.role === "archer"
        ? "marksman"
        : post.role === "cutthroat"
          ? "cutthroat"
          : "bruiser";
    const allocatedStats = allocateNpcStatPoints("human", unitLevel, archetype, isBoss ? 2 : 0);

    let equipped: EquippedMap;
    if (isBoss) {
      equipped = shopHumanoidEquipment(Math.max(12, sharedRaiderGearBudget * 2.35), 2 + allocatedStats.luck, {
        isLeader: true,
      });
      if (!equipped.weapon1 || isBow(equipped.weapon1)) {
        equipped.weapon1 = opts.stretch >= 2 ? "weapon-axe-2" : "weapon-sword-1";
      }
      if (!equipped.chest) equipped.chest = opts.stretch >= 2 ? "cloth-chest-2" : "cloth-chest-1";
      if (!equipped.head) equipped.head = "cloth-head-1";
    } else if (post.role === "archer") {
      equipped = shopHumanoidEquipment(sharedRaiderGearBudget, 2, { preferBow: true });
      if (!isBow(equipped.weapon1)) equipped.weapon1 = "weapon-bow-0";
    } else if (post.role === "cutthroat") {
      equipped = shopHumanoidEquipment(sharedRaiderGearBudget * 1.1, 2, { preferDual: true });
      if (!equipped.weapon1) equipped.weapon1 = "weapon-shank-0";
    } else {
      equipped = { ...sharedMeleeKit };
    }

    const extraMods: StatModifiers | undefined = isBoss
      ? {
          mult: { maxHp: 0.95 },
          add: { ccBreak: 0.22 },
        }
      : undefined;
    const strength01 = clamp(zoneProgress01 * 0.7 + (isBoss ? 0.28 : 0.12), 0.18, 1);
    const actorStats = computeNpcOrBeastStats({
      kind: "human",
      level: unitLevel,
      strength01,
      equipped,
      allocated: allocatedStats,
      extraMods,
    });
    const def = CREATURES.human;
    const rawXp = def.stats.xp[0] + (def.stats.xp[1] - def.stats.xp[0]) * strength01 + (unitLevel - 1) * 4;

    units.push({
      name: isBoss ? "Bandit Chieftain" : post.role === "archer" ? "Bandit Archer" : "Camp Raider",
      kind: "human",
      level: unitLevel,
      danger: clamp(strength01 + (isBoss ? 0.35 : 0.08), 0, 1.5),
      equipped,
      allocatedStats,
      actorStats,
      baseHp: Math.max(12, actorStats.maxHp - sumEquipmentStats(equipped).hp),
      baseDmg: Math.round((actorStats.minBasicAtkDmg + actorStats.maxBasicAtkDmg) * 0.5),
      speed: Math.round(actorStats.moveSpeed),
      // Wider aggro around the camp so passing along the road by the overrun camp triggers the ambush cleanly!
      aggro: isBoss ? 142 : 136,
      xp: Math.max(8, Math.round(rawXp * (isBoss ? 1.85 : 0.85))),
      isLeader: isBoss,
      isTreasureMob: false,
      mutation: null,
      visualScale: isBoss ? 1.1 : 1,
      packCount: posts.length,
      offsetXDelta: post.dx,
      rowDelta: post.dRow,
    });
  }
  return units;
}
