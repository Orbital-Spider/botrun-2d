import { getQuality, qualityMult, type Quality } from "./quality";
import { sfx } from "./audio";
import type { Bag } from "./bag";
import type { BiomeId } from "./director";
import {
  BAIT_IDS_BEST_FIRST,
  CHESTS,
  type EnchantLevel,
  FISH_SPECIES_GRADES,
  ITEMS,
  LOOT,
} from "./equipment";
import type { RunState } from "./state";
import { hasBuff } from "./state";
import type { VfxSystem } from "./vfx";
import { type HarvestNodeView, getBiomeAtWorldZ } from "./world";

export type FishAiKind = "calm" | "sinker" | "floater" | "darter" | "apex" | "heavy_sinker";

interface CatchRoll {
  id: string;
  name: string;
  icon: string;
  isCrate: boolean;
  gradeTag: "" | "SMALL" | "PRIME" | "TROPHY";
  rarityTag: "CLASSIC" | "BIOME RARE" | "MATERIAL" | "APEX" | "CRATE" | "SEAWEED" | "PRIZE" | "BUFF" | "CHARM";
  rarityColor: string;
  ai: FishAiKind;
  difficulty: number; // 0.30..1.06
  bonusCrateId: string | null;
}

export interface FishingCatchOutcome {
  node: HarvestNodeView;
  primaryId: string;
  isPrimaryCrate: boolean;
  bonusCrateId: string | null;
  bonusGold: number;
  usedBaitId: string | null;
  consumedBait: boolean;
}

export type FishingPhase = "idle" | "cast" | "wait" | "bite" | "reel" | "land" | "escaped";

export interface FishingUI {
  readonly el: HTMLElement;
  openForSpot(node: HarvestNodeView): void;
  close(): void;
  isOpen(): boolean;
  getPhase(): FishingPhase;
  triggerTapFromWorld(): boolean;
  activeSpotRef(): { chunkId: number; localNodeIdx: number } | null;
  tick(dt: number): void;
}

const FISH_CSS = `
#fish-pop{
  position:absolute;inset:0;z-index:24;pointer-events:none;
  user-select:none;-webkit-user-select:none;
}
#fish-pop[hidden]{display:none}
#fish-hit-zone{
  position:absolute;left:50%;transform:translateX(-50%);z-index:24;
  width:min(296px,90vw);pointer-events:auto;touch-action:none;cursor:pointer;
  background:transparent;
}
#fish-hit-zone[hidden]{display:none}
#fish-reel-box{
  position:absolute;left:50%;transform:translateX(-50%);z-index:25;
  width:88px;height:360px;border-radius:8px;border:2px solid #7a6442;
  background:#15120e;box-shadow:0 8px 26px rgba(0,0,0,0.85),0 0 18px rgba(255,212,72,0.22),inset 0 2px 10px #000c;
  pointer-events:auto;touch-action:none;cursor:pointer;overflow:visible;
  animation:fishBarIn .16s cubic-bezier(.18,1.32,.3,1) both;
}
#fish-reel-box[hidden]{display:none}
@keyframes fishBarIn{
  0%{opacity:0;transform:translateX(-50%) translateY(10px) scale(.9)}
  100%{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}
}
.fish-canvas{display:block;width:84px;height:356px;border-radius:6px;image-rendering:pixelated;touch-action:none}
.fish-mini-bait{
  position:absolute;left:-12px;top:-11px;z-index:27;
  width:26px;height:26px;padding:0;border-radius:50%;cursor:pointer;
  background:rgba(20,34,29,0.95);border:1.5px solid #6b9e88;
  box-shadow:0 2px 8px rgba(0,0,0,0.8);
  display:flex;align-items:center;justify-content:center;
}
.fish-mini-bait.empty{background:rgba(30,24,18,0.92);border-color:#6b5a42}
.fish-mini-bait img{width:17px;height:17px;image-rendering:pixelated;object-fit:contain;pointer-events:none}
.fish-mini-bait small{
  position:absolute;right:-4px;bottom:-3px;padding:0 3px;border-radius:4px;
  background:rgba(10,12,11,0.92);border:1px solid #6b5a42;
  font:800 8px/1.1 system-ui;color:#f6e8c8;pointer-events:none;
}
.fish-mini-close{
  position:absolute;right:-11px;top:-11px;z-index:27;
  width:24px;height:24px;padding:0;border-radius:50%;cursor:pointer;
  background:rgba(18,14,10,0.95);border:1.5px solid #7a6442;color:#f5e4c2;
  font:800 15px/1 system-ui;display:flex;align-items:center;justify-content:center;
  box-shadow:0 2px 8px rgba(0,0,0,0.8);
}
.fish-drag-grip{
  position:absolute;left:50%;top:-10px;transform:translateX(-50%);z-index:27;
  width:34px;height:14px;border-radius:7px;cursor:grab;
  background:rgba(28,22,15,0.95);border:1.5px solid #8a724d;
  box-shadow:0 2px 6px rgba(0,0,0,0.75);touch-action:none;
}
.fish-drag-grip::after{
  content:"";position:absolute;left:7px;right:7px;top:4px;height:3px;
  border-top:1px solid #d6bf92;border-bottom:1px solid #d6bf92;
}
.fish-drag-grip:active{cursor:grabbing}

/* Round Glowing "Tap!" Button — matches #parry-qte-btn size (62x62), location & golden aura VFX */
#fish-tap-btn{
  position:absolute;left:50%;bottom:calc(var(--hud-bottom) + 8px);transform:translateX(-50%);z-index:26;
  width:62px;height:62px;padding:0;border-radius:50%;overflow:visible;
  background:radial-gradient(circle at 50% 38%,rgba(78,56,14,0.96) 0%,rgba(22,15,5,0.98) 78%);
  border:2px solid #b88e32;color:#fff7dc;
  box-shadow:0 0 18px rgba(255,212,72,0.58),0 4px 14px rgba(0,0,0,0.88),inset 0 0 10px rgba(255,222,110,0.32);
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  pointer-events:auto;touch-action:none;cursor:pointer;
  animation:pqPop .16s cubic-bezier(.18,1.38,.3,1) both;
  transition:transform .06s ease,box-shadow .08s ease,border-color .08s ease;
}
#fish-tap-btn[hidden]{display:none}
#fish-tap-btn.bite{
  border-color:#ffe470;
  box-shadow:0 0 24px rgba(255,220,76,0.88),0 4px 14px rgba(0,0,0,0.88),inset 0 0 14px rgba(255,236,134,0.45);
}
#fish-tap-btn.holding{
  transform:translateX(-50%) scale(.92);
  border-color:#d8ff9e;
  background:radial-gradient(circle at 50% 38%,rgba(66,112,38,0.96) 0%,rgba(16,32,12,0.98) 80%);
  box-shadow:0 0 26px rgba(154,248,128,0.88),0 2px 12px rgba(0,0,0,0.9),inset 0 0 14px rgba(206,255,164,0.48);
}
#fish-tap-btn .pq-ring{
  position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);
  transform:rotate(-90deg);pointer-events:none;z-index:2;
}
#fish-tap-btn .pq-track{fill:none;stroke:rgba(255,232,140,0.20);stroke-width:4}
#fish-tap-btn .pq-arc{
  fill:none;stroke:#ffe066;stroke-width:4.2;stroke-linecap:round;
  stroke-dasharray:175.93;stroke-dashoffset:0;
  filter:drop-shadow(0 0 4px rgba(255,212,64,0.85));
}
#fish-tap-btn.holding .pq-arc{
  stroke:#b6ff8a;
  filter:drop-shadow(0 0 5px rgba(138,248,116,0.92));
}
#fish-tap-btn .pq-ico{
  position:relative;z-index:1;width:30px;height:30px;margin-top:-6px;
  image-rendering:pixelated;object-fit:contain;
  filter:drop-shadow(0 0 5px rgba(255,220,96,0.8));pointer-events:none;
}
#fish-tap-btn .pq-lbl{
  position:absolute;bottom:4px;left:50%;transform:translateX(-50%);z-index:3;
  padding:1px 6px;border-radius:6px;background:rgba(12,9,3,0.9);border:1px solid #ffd859cc;
  font:900 8.5px/1 system-ui;letter-spacing:.5px;color:#fff4b8;white-space:nowrap;
  text-shadow:1px 1px 0 #000;pointer-events:none;
}
#fish-tap-btn .fish-mote{
  position:absolute;width:4px;height:4px;border-radius:50%;pointer-events:none;z-index:0;
  background:#fff4a6;box-shadow:0 0 6px #ffd84a,0 0 10px rgba(255,208,60,0.8);
  animation:fishMoteRise var(--d,1.4s) ease-out infinite;
  animation-delay:var(--dl,0s);
  left:var(--x,50%);top:var(--y,50%);opacity:0;
}
@keyframes fishMoteRise{
  0%{opacity:0;transform:translate(-50%,2px) scale(.5)}
  25%{opacity:.95;transform:translate(-50%,-4px) scale(1.1)}
  100%{opacity:0;transform:translate(-50%,-22px) scale(.35)}
}
`;

const STAR_COLORS = ["#b8b3a6", "#dce4ec", "#f2c84b", "#ff9e2c"] as const;
const ROD_DAMPING = [0.96, 0.88, 0.80, 0.72] as const;
const ROD_BAIT_CONSUME_MULT = [1.0, 0.85, 0.70, 0.52] as const;

const ROD_BAR_H = [86, 114, 146, 182] as const;

const FISH_PROFILES: Record<
  string,
  { rarityTag: CatchRoll["rarityTag"]; rarityColor: string; ai: FishAiKind; difficulty: number }
> = {
  "loot-fish-trout": { rarityTag: "CLASSIC", rarityColor: "#b8d6a8", ai: "calm", difficulty: 0.36 },
  "loot-fish-carp": { rarityTag: "CLASSIC", rarityColor: "#d9c292", ai: "calm", difficulty: 0.42 },
  "loot-fish-pike": { rarityTag: "CLASSIC", rarityColor: "#a4cf99", ai: "darter", difficulty: 0.56 },
  "loot-fish-eel": { rarityTag: "CLASSIC", rarityColor: "#e6ca7a", ai: "floater", difficulty: 0.52 },
  "loot-fish-koi": { rarityTag: "CHARM", rarityColor: "#9ff8c8", ai: "floater", difficulty: 0.68 },
  "loot-fish-barbel": { rarityTag: "BUFF", rarityColor: "#d9a6ff", ai: "sinker", difficulty: 0.72 },
  "loot-fish-char": { rarityTag: "BUFF", rarityColor: "#9cd6ed", ai: "darter", difficulty: 0.76 },
  "loot-fish-blindfish": { rarityTag: "CHARM", rarityColor: "#9ff8c8", ai: "floater", difficulty: 0.78 },
  "loot-fish-ironsnout": { rarityTag: "MATERIAL", rarityColor: "#b7c9d9", ai: "sinker", difficulty: 0.62 },
  "loot-fish-cinder-eel": { rarityTag: "MATERIAL", rarityColor: "#f09c5a", ai: "darter", difficulty: 0.64 },
  "loot-fish-goldscale": { rarityTag: "PRIZE", rarityColor: "#f7d56a", ai: "floater", difficulty: 0.74 },
  "loot-fish-quartzfin": { rarityTag: "MATERIAL", rarityColor: "#9ee5eb", ai: "darter", difficulty: 0.80 },
  "loot-fish-bronzeback": { rarityTag: "MATERIAL", rarityColor: "#ebae5b", ai: "apex", difficulty: 0.90 },
  "loot-fish-leviathan": { rarityTag: "PRIZE", rarityColor: "#9cc9f5", ai: "apex", difficulty: 1.0 },
};

const iconImgCache = new Map<string, HTMLImageElement>();
function getCachedImg(src: string): HTMLImageElement {
  let img = iconImgCache.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    iconImgCache.set(src, img);
  }
  return img;
}

function rollCrateTier(baitPower: number, rodStar: number, rareMult: number): string {
  const score = baitPower * 0.0085 + rodStar * 0.14 + Math.max(0, rareMult - 1) * 0.22;
  const r = Math.random();
  const pAbyss = Math.min(0.24, Math.max(0.01, (score - 0.36) * 0.28));
  const pGold = Math.min(0.36, 0.06 + score * 0.28);
  const pIron = Math.min(0.42, 0.22 + score * 0.22);
  if (r < pAbyss) return "crate-abyssal";
  if (r < pAbyss + pGold) return "crate-golden";
  if (r < pAbyss + pGold + pIron) return "crate-iron";
  return "crate-wooden";
}

function pickWeighted<T>(entries: readonly { item: T; w: number }[]): T {
  let total = 0;
  for (let i = 0; i < entries.length; i++) total += Math.max(0, entries[i].w);
  let r = Math.random() * Math.max(0.0001, total);
  for (let i = 0; i < entries.length; i++) {
    r -= Math.max(0, entries[i].w);
    if (r <= 0) return entries[i].item;
  }
  return entries[entries.length - 1].item;
}

/** Deterministic #1 most-common classic fish species for a specific fishing spot (matches catch-table top weight). */
export function resolveFishingSpotHabitat(
  node: HarvestNodeView,
  biomeOverride?: BiomeId
): { biome: BiomeId; commonFishId: string; isDebris: boolean } {
  const biome = biomeOverride ?? getBiomeAtWorldZ(node.z);
  const isDebris = node.spotKind === "debris";
  const isRiver = Boolean(node.isRiverSpot);
  const detSeed = Math.imul(node.ref.chunkId * 4099 + node.ref.localNodeIdx + 13, 2654435761) >>> 0;
  const roll = (detSeed % 100) / 100;

  let commonFishId = "loot-fish-trout";
  if (biome === "snow") {
    commonFishId = isRiver || roll < 0.65 ? "loot-fish-pike" : "loot-fish-trout";
  } else if (biome === "desert") {
    commonFishId = isRiver ? "loot-fish-eel" : "loot-fish-carp";
  } else if (biome === "undead") {
    commonFishId = roll < 0.7 ? "loot-fish-eel" : "loot-fish-pike";
  } else if (biome === "woodland" || biome === "forest") {
    commonFishId = isRiver
      ? roll < 0.6 ? "loot-fish-trout" : "loot-fish-pike"
      : roll < 0.55 ? "loot-fish-carp" : "loot-fish-pike";
  } else {
    commonFishId = isRiver ? "loot-fish-trout" : "loot-fish-carp";
  }

  return { biome, commonFishId, isDebris };
}

/** World gather popup icon/color/tooltip showing the most common fish at this spot (or golden crate on Floating Debris). */
export function getFishingSpotPopupInfo(node: HarvestNodeView): { icon: string; col: string; title: string } {
  const { commonFishId, isDebris } = resolveFishingSpotHabitat(node);
  const repId = (FISH_SPECIES_GRADES[commonFishId] ?? [])[1] ?? commonFishId;
  const fishDef = LOOT[repId] ?? ITEMS[repId];
  const fishName = fishDef?.name ?? "River Trout";
  if (isDebris) {
    return {
      icon: "./equipment/icons/crate-wooden.png",
      col: "#f5cc66",
      title: `Floating Debris · High Treasure Chance (Common: ${fishName})`,
    };
  }
  return {
    icon: fishDef?.icon ?? "./equipment/icons/loot-fish-trout.png",
    col: "#9ce3e8",
    title: `Tap to Fish · Common: ${fishName}`,
  };
}

function rollCatchForWater(
  biome: BiomeId,
  commonFishId: string,
  isDebris: boolean,
  pondSize01: number,
  offRoad01: number,
  baitPower: number,
  baitCrateBonus: number,
  baitPrimeBonus: number,
  rodStar: number,
  rodEnchant: EnchantLevel,
  rareMult: number
): CatchRoll {
  const bp = Math.max(0, baitPower);
  const waterQuality = pondSize01 * 0.55 + offRoad01 * 0.55;
  const luckScore =
    (bp / 60) * 0.72 +
    rodStar * 0.22 +
    rodEnchant * 0.12 +
    Math.max(0, rareMult - 1) * 0.35 +
    waterQuality * 0.65;
  const debrisMult = isDebris ? 2.4 : 1.0;
  const crateTierMult = rareMult + waterQuality * 0.35 + (isDebris ? 0.45 : 0);

  // Mode 2 (Terraria Direct Heavy-Sinker Crate Hook): genuinely rare (~4–5× rarer), nudged by Debris, Bait & deep off-road Lakes
  const baseDirectCrate =
    bp > 0
      ? 0.004 + (bp / 60) * 0.005 + rodStar * 0.0012 + Math.max(0, rareMult - 1) * 0.003 + waterQuality * 0.004
      : 0.001 + waterQuality * 0.0015;
  const directCrateChance = isDebris
    ? Math.min(0.10, Math.max(0.014, baseDirectCrate * debrisMult) + baitCrateBonus * 0.35)
    : Math.min(0.05, baseDirectCrate + baitCrateBonus * 0.30);
  if (Math.random() < directCrateChance) {
    const cid = rollCrateTier(bp, rodStar, crateTierMult);
    const cDef = CHESTS[cid];
    return {
      id: cid,
      name: cDef?.name ?? "Sunken Crate",
      icon: cDef?.frames[0] ?? `./equipment/icons/${cid}.png`,
      isCrate: true,
      gradeTag: "",
      rarityTag: "CRATE",
      rarityColor: STAR_COLORS[cDef?.star ?? 0],
      ai: "heavy_sinker",
      difficulty: 0.58 + (cDef?.star ?? 0) * 0.14,
      bonusCrateId: null,
    };
  }

  // Seaweed snag (4%–17%, more common in small shallow roadside ponds without bait; disguised as a generic fish while reeling!)
  const seaweedChance = Math.max(
    0.04,
    Math.min(0.17, 0.14 - (bp / 60) * 0.06 - pondSize01 * 0.045 - offRoad01 * 0.03 - rodStar * 0.01)
  );
  if (Math.random() < seaweedChance) {
    const swDef = LOOT["loot-seaweed"];
    return {
      id: "loot-seaweed",
      name: swDef?.name ?? "River Seaweed",
      icon: swDef?.icon ?? "./meadow/woodland/8de10f03-356d-4d26-a7a8-ca1c9f9159cb.png",
      isCrate: false,
      gradeTag: "",
      rarityTag: "SEAWEED",
      rarityColor: "#7ea862",
      ai: "calm",
      difficulty: 0.28,
      bonusCrateId: null,
    };
  }

  // Fish table weighted by Spot Common Fish + Biome + Pond Size + Off-Road Distance + Bait Power + Rod tier
  const biomeRareId =
    biome === "desert"
      ? "loot-fish-barbel"
      : biome === "snow"
        ? "loot-fish-char"
        : biome === "undead"
          ? "loot-fish-blindfish"
          : "loot-fish-koi";

  const rareScale = 1 + luckScore * 2.2;
  const apexScale =
    bp >= 13 || rodStar >= 1 || waterQuality >= 0.45 ? 0.30 + luckScore * 1.85 + baitPrimeBonus * 0.9 : 0.06;

  const pool: { item: string; w: number }[] = [
    { item: "loot-fish-trout", w: commonFishId === "loot-fish-trout" ? 46 : 22 },
    { item: "loot-fish-carp", w: commonFishId === "loot-fish-carp" ? 46 : 21 },
    { item: "loot-fish-pike", w: commonFishId === "loot-fish-pike" ? 46 : 18 + luckScore * 4 },
    { item: "loot-fish-eel", w: commonFishId === "loot-fish-eel" ? 46 : 18 + luckScore * 5 },
    { item: biomeRareId, w: 6.5 * rareScale },
    { item: "loot-fish-ironsnout", w: 8.5 * rareScale },
    { item: "loot-fish-cinder-eel", w: 7.5 * rareScale },
    { item: "loot-fish-goldscale", w: 4.5 * rareScale },
    { item: "loot-fish-quartzfin", w: 4.0 * rareScale },
    { item: "loot-fish-bronzeback", w: 2.2 * apexScale },
    { item: "loot-fish-leviathan", w: 1.05 * apexScale },
  ];

  const baseSpeciesId = pickWeighted(pool);
  const grades = FISH_SPECIES_GRADES[baseSpeciesId];
  let rolledStar: 0 | 1 | 2 | 3 = 1;
  let fishId = grades ? grades[1] : baseSpeciesId;
  if (grades) {
    const p3 = Math.min(0.24, Math.max(0.015, 0.02 + luckScore * 0.085 + baitPrimeBonus * 0.55));
    const p2 = Math.min(0.36, 0.12 + luckScore * 0.13 + baitPrimeBonus * 0.55);
    const p0 = Math.max(0.08, 0.48 - luckScore * 0.21 - baitPrimeBonus * 0.65);
    const r = Math.random();
    if (r < p0) {
      rolledStar = 0;
    } else if (r < 1 - (p2 + p3)) {
      rolledStar = 1;
    } else if (r < 1 - p3) {
      rolledStar = 2;
    } else {
      rolledStar = 3;
    }
    fishId = grades[rolledStar];
  }

  const def = LOOT[fishId] ?? ITEMS[fishId];
  const prof = FISH_PROFILES[baseSpeciesId] ?? FISH_PROFILES["loot-fish-trout"];
  const diffMult = rolledStar === 0 ? 0.85 : rolledStar === 1 ? 0.98 : rolledStar === 2 ? 1.10 : 1.22;
  const gradeTag: CatchRoll["gradeTag"] =
    rolledStar === 0 ? "SMALL" : rolledStar >= 3 ? "TROPHY" : rolledStar === 2 ? "PRIME" : "";

  // Mode 1 (Stardew Bonus Treasure Chest inside Reel Column): rare treasure roll (~4–5× rarer)
  const baseBonusChest =
    bp > 0
      ? 0.008 + (bp / 60) * 0.008 + rodStar * 0.002 + Math.max(0, rareMult - 1) * 0.004 + waterQuality * 0.008
      : 0.005 + rodStar * 0.0015 + waterQuality * 0.004;
  const bonusChestChance = isDebris
    ? Math.min(0.15, Math.max(0.025, baseBonusChest * 2.2) + baitCrateBonus * 0.55)
    : Math.min(0.08, baseBonusChest + baitCrateBonus * 0.50);
  const bonusCrateId = Math.random() < bonusChestChance ? rollCrateTier(bp, rodStar, crateTierMult) : null;

  return {
    id: fishId,
    name: def?.name ?? "River Trout",
    icon: def?.icon ?? `./equipment/icons/${baseSpeciesId}.png`,
    isCrate: false,
    gradeTag,
    rarityTag: prof.rarityTag,
    rarityColor: prof.rarityColor,
    ai: prof.ai,
    difficulty: Math.min(1.08, Math.max(0.28, prof.difficulty * diffMult)),
    bonusCrateId,
  };
}

export function createFishingUI(opts: {
  host: HTMLElement;
  state: RunState;
  bag: Bag;
  vfx: VfxSystem;
  getBestRod: () => { id: string; star: 0 | 1 | 2 | 3; enchant: EnchantLevel; quality: Quality } | null;
  getRareFindMult: () => number;
  isNodeAlive: (ref: { chunkId: number; localNodeIdx: number }) => boolean;
  onLayout: () => void;
  onLanded: (outcome: FishingCatchOutcome) => void;
  onEscaped: (node: HarvestNodeView, usedBaitId: string | null, consumedBait: boolean) => void;
}): FishingUI {
  if (!document.getElementById("fish-styles")) {
    const style = document.createElement("style");
    style.id = "fish-styles";
    style.textContent = FISH_CSS;
    document.head.appendChild(style);
  }

  const el = document.createElement("div");
  el.id = "fish-pop";
  el.hidden = true;
  el.innerHTML = `
    <div id="fish-hit-zone" hidden></div>
    <div id="fish-reel-box" hidden>
      <div class="fish-drag-grip" aria-label="Drag fishing bar"></div>
      <button type="button" class="fish-mini-bait" data-fish-bait title="Tap to switch Bait">
        <img src="./equipment/icons/loot-bait-worm.png" alt="">
        <small></small>
      </button>
      <button type="button" class="fish-mini-close" aria-label="Stop fishing">×</button>
      <canvas class="fish-canvas" width="84" height="356"></canvas>
    </div>
    <button type="button" id="fish-tap-btn" aria-label="Tap to reel fish" hidden>
      <span class="fish-mote" style="--x:18%;--y:24%;--d:1.35s;--dl:0s"></span>
      <span class="fish-mote" style="--x:84%;--y:28%;--d:1.55s;--dl:.35s"></span>
      <span class="fish-mote" style="--x:14%;--y:68%;--d:1.45s;--dl:.7s"></span>
      <span class="fish-mote" style="--x:86%;--y:66%;--d:1.3s;--dl:.95s"></span>
      <span class="fish-mote" style="--x:50%;--y:8%;--d:1.5s;--dl:.2s"></span>
      <span class="fish-mote" style="--x:34%;--y:14%;--d:1.65s;--dl:.55s"></span>
      <svg class="pq-ring" viewBox="0 0 64 64" aria-hidden="true">
        <circle class="pq-track" cx="32" cy="32" r="28"></circle>
        <circle class="pq-arc" data-fish-arc cx="32" cy="32" r="28"></circle>
      </svg>
      <img class="pq-ico" data-fish-ico src="./equipment/icons/weapon-rod-0.png" alt="">
      <span class="pq-lbl" data-fish-lbl>TAP!</span>
    </button>
  `;
  opts.host.appendChild(el);

  const hitZoneEl = el.querySelector<HTMLElement>("#fish-hit-zone")!;
  const reelBoxEl = el.querySelector<HTMLElement>("#fish-reel-box")!;
  const baitBtnEl = el.querySelector<HTMLButtonElement>("[data-fish-bait]")!;
  const closeBtn = el.querySelector<HTMLButtonElement>(".fish-mini-close")!;
  const tapBtnEl = el.querySelector<HTMLButtonElement>("#fish-tap-btn")!;
  const tapArcEl = tapBtnEl.querySelector<SVGCircleElement>("[data-fish-arc]")!;
  const tapIcoEl = tapBtnEl.querySelector<HTMLImageElement>("[data-fish-ico]")!;
  const tapLblEl = tapBtnEl.querySelector<HTMLElement>("[data-fish-lbl]")!;
  const canvas = el.querySelector<HTMLCanvasElement>(".fish-canvas")!;
  const ctx = canvas.getContext("2d")!;

  const W = canvas.width;
  const H = canvas.height;
  // Centered Stardew Vertical Reel Column (1.5× taller: 346px) + Catch Progress Gauge
  const COL_X = 5;
  const COL_Y = 5;
  const COL_W = 50;
  const COL_H = 346;
  const BOX_H = 360;
  const GAUGE_X = 61;
  const GAUGE_W = 18;
  const RING_CIRC = 175.93;

  let activeNode: HarvestNodeView | null = null;
  let activeRod: { id: string; star: 0 | 1 | 2 | 3; enchant: EnchantLevel; quality: Quality } = { id: "weapon-rod-0", star: 0, enchant: 0, quality: 1 };
  let activeBiome: BiomeId = "grasslands";
  let selectedBaitPref: string | null | "auto" = "auto";
  let activeBaitId: string | null = null;

  let phase: FishingPhase = "idle";
  let phaseTimer = 0;
  let waitDuration = 2.4;
  let biteWindow = 1.55;
  let animTime = 0;

  let currentCatch: CatchRoll | null = null;
  let holding = false;
  let barY = 120; // 0 = top of COL_H, COL_H - barH = bottom
  let barVel = 0;
  let barH = 76;
  let fishY = 132;
  let fishVel = 0;
  let fishTargetY = 115;
  let fishAiTimer = 0;
  let catchGauge = 0.30;

  // Stardew bonus chest inside column
  let chestY = 72;
  let chestGauge = 0;
  let chestLocked = false;
  let nextSplashSfxAt = 0;

  function resolveBaitId(): string | null {
    if (selectedBaitPref === null) return null;
    if (selectedBaitPref !== "auto" && opts.bag.count(selectedBaitPref) > 0) return selectedBaitPref;
    return opts.bag.snapshot().bestBaitId;
  }

  function effectiveBaitPower(): number {
    const base = activeBaitId ? (LOOT[activeBaitId]?.baitPower ?? 0) : 0;
    const q = Math.max(1, ...opts.bag.slots.filter(s => s.id === activeBaitId).map(s => getQuality(s.meta))) as 1|2|3|4;
    return base * qualityMult(q) + (hasBuff(opts.state, "fish_fortune") ? 20 : 0);
  }

  function syncPositions() {
    if (opts.host.classList.contains("landscape")) {
      tapBtnEl.style.removeProperty("bottom");
      reelBoxEl.style.removeProperty("bottom");
      hitZoneEl.style.removeProperty("bottom");
      hitZoneEl.style.removeProperty("height");
      const vpH = opts.host.clientHeight || window.innerHeight || 390;
      const fit = Math.max(0.55, Math.min(1.25, (vpH * 0.6) / BOX_H));
      reelBoxEl.style.transformOrigin = "50% 50%";
      reelBoxEl.style.transform = `translate(-50%, -50%) scale(${fit.toFixed(3)})`;
      return;
    }
    const vpH = opts.host.clientHeight || window.innerHeight || 675;
    const rawHud = getComputedStyle(opts.host).getPropertyValue("--hud-bottom");
    const hudBottom = Number.parseFloat(rawHud) || 104;
    const campEl = document.getElementById("camp-actions");
    const campOffset = campEl && !campEl.hidden && campEl.offsetHeight > 0 ? campEl.offsetHeight + 10 : 8;
    const tapBottom = Math.round(hudBottom + campOffset);
    const reelBottom = Math.round(Math.min(tapBottom + 72, Math.max(tapBottom + 64, vpH - (BOX_H + 14))));
    if (vpH < reelBottom + BOX_H + 8) {
      const fit = Math.max(0.68, (vpH - reelBottom - 10) / BOX_H);
      reelBoxEl.style.transformOrigin = "50% 100%";
      reelBoxEl.style.transform = `translateX(-50%) scale(${fit.toFixed(3)})`;
    } else {
      reelBoxEl.style.transformOrigin = "";
      reelBoxEl.style.transform = "";
    }
    const hitBottom = Math.max(8, tapBottom - 12);
    const hitTop = Math.max(16, vpH - (reelBottom + BOX_H + 28));
    const hitHeight = Math.max(140, vpH - hitTop - hitBottom);

    tapBtnEl.style.bottom = `${tapBottom}px`;
    reelBoxEl.style.bottom = `${reelBottom}px`;
    hitZoneEl.style.bottom = `${hitBottom}px`;
    hitZoneEl.style.height = `${Math.round(hitHeight)}px`;
  }

  function syncUiState() {
    activeBaitId = resolveBaitId();
    const rodDef = ITEMS[activeRod.id];
    tapIcoEl.src = rodDef?.icon ?? `./equipment/icons/${activeRod.id}.png`;

    if (activeBaitId && LOOT[activeBaitId]) {
      const bDef = LOOT[activeBaitId];
      const qty = opts.bag.count(activeBaitId);
      baitBtnEl.className = "fish-mini-bait";
      baitBtnEl.innerHTML = `<img src="${bDef.icon}" alt=""><small>${qty}</small>`;
    } else {
      baitBtnEl.className = "fish-mini-bait empty";
      baitBtnEl.innerHTML = `<img src="./equipment/icons/loot-bait-worm.png" alt="" style="opacity:.4"><small>0</small>`;
    }

    const showTap = phase === "bite" || phase === "reel";
    const showBar = phase === "reel" || phase === "land" || phase === "escaped";
    const showAny = showTap || showBar;

    el.hidden = !showAny;
    tapBtnEl.hidden = !showTap;
    reelBoxEl.hidden = !showBar;
    hitZoneEl.hidden = !showTap;

    tapBtnEl.classList.toggle("bite", phase === "bite");
    tapBtnEl.classList.toggle("holding", phase === "reel" && holding);
    tapLblEl.textContent = "TAP!";

    if (showAny) {
      syncPositions();
      const frac =
        phase === "bite"
          ? Math.max(0, Math.min(1, 1 - phaseTimer / Math.max(0.2, biteWindow)))
          : Math.max(0, Math.min(1, catchGauge));
      tapArcEl.style.strokeDashoffset = (RING_CIRC * (1 - frac)).toFixed(2);
    }
  }

  function cycleBait() {
    if (phase === "land" || phase === "escaped") return;
    const owned = BAIT_IDS_BEST_FIRST.filter(id => opts.bag.count(id) > 0);
    const options: (string | null)[] = [...owned, null];
    const cur = resolveBaitId();
    const idx = options.indexOf(cur);
    const next = options[(idx + 1) % options.length];
    selectedBaitPref = next;
    sfx.play("ui_click", 0.55);
    syncUiState();
  }

  baitBtnEl.addEventListener("pointerdown", e => e.stopPropagation());
  baitBtnEl.onclick = e => {
    e.stopPropagation();
    cycleBait();
  };
  closeBtn.addEventListener("pointerdown", e => e.stopPropagation());
  closeBtn.onclick = e => {
    e.stopPropagation();
    sfx.play("ui_click", 0.6);
    close();
  };

  function syncWorldCast(nextPhase: "cast" | "wait" | "bite" | "reel" | "land", tension = 0) {
    if (!activeNode) return;
    const prev = opts.state.fishingCast;
    opts.state.fishingCast = {
      phase: nextPhase,
      rodId: activeRod.id,
      rodEnchant: activeRod.enchant,
      targetX: activeNode.x,
      targetZ: activeNode.z,
      bobberX: activeNode.x,
      bobberZ: activeNode.z,
      startedAt: prev?.startedAt ?? opts.state.time,
      phaseAt: opts.state.time,
      tension,
      rodTipX: prev?.rodTipX ?? opts.state.hero.x,
      rodTipY: prev?.rodTipY ?? 36,
      rodTipZ: prev?.rodTipZ ?? opts.state.hero.z,
      catchIcon: nextPhase === "land" ? currentCatch?.icon : undefined,
    };
  }

  function rollBaitConsume(baitId: string | null): boolean {
    if (!baitId) return false;
    const def = LOOT[baitId];
    if (!def?.baitConsumeChance) return false;
    const saveMult = ROD_BAIT_CONSUME_MULT[activeRod.star] * Math.max(0.68, 1 - activeRod.enchant * 0.08);
    if (Math.random() < def.baitConsumeChance * saveMult) {
      const slot = opts.bag.slots.filter(s => s.id === baitId).sort((a,b) => getQuality(b.meta)-getQuality(a.meta))[0];
      return Boolean(slot && opts.bag.removeByUid(slot.uid, 1) > 0);
    }
    return false;
  }

  function beginReelPhase(hookBoost: boolean) {
    if (!activeNode) return;
    phase = "reel";
    phaseTimer = 0;
    const bp = effectiveBaitPower();
    const baitDef = activeBaitId ? LOOT[activeBaitId] : undefined;
    const habitat = resolveFishingSpotHabitat(activeNode, activeBiome);
    currentCatch = rollCatchForWater(
      activeBiome,
      habitat.commonFishId,
      habitat.isDebris,
      activeNode.pondSize01 ?? 0.35,
      activeNode.offRoad01 ?? 0,
      bp,
      baitDef?.baitCrateBonus ?? 0,
      baitDef?.baitPrimeBonus ?? 0,
      activeRod.star,
      activeRod.enchant,
      opts.getRareFindMult() * qualityMult(activeRod.quality)
    );
    // Better fishing poles grant a noticeably taller green reel-in catch bar (0★..3★ + enchant)
    const gearBarH = ROD_BAR_H[activeRod.star] + activeRod.enchant * 9 + (activeRod.quality - 1) * 3;
    const diffShrink = Math.max(0.76, 1 - currentCatch.difficulty * 0.20);
    barH = Math.round(Math.max(68, Math.min(214, gearBarH * diffShrink)));
    barY = COL_H - barH - 16;
    barVel = 0;
    fishY = COL_H * 0.58;
    fishVel = 0;
    fishTargetY = COL_H * 0.50;
    fishAiTimer = 0.42;
    catchGauge = hookBoost ? 0.28 : 0.22;
    chestY = 34 + Math.random() * (COL_H - 76);
    chestGauge = 0;
    chestLocked = false;
    nextSplashSfxAt = animTime + 0.7;
    syncWorldCast("reel", 0.5);
    opts.vfx.spawnWaterSplash(activeNode.x, activeNode.z, 1.0);
    syncUiState();
    opts.onLayout();
    draw();
  }

  function openForSpot(node: HarvestNodeView) {
    const rod = opts.getBestRod();
    if (!rod) return;
    activeNode = node;
    activeRod = rod;
    activeBiome = getBiomeAtWorldZ(node.z);
    holding = false;
    animTime = 0;
    currentCatch = null;
    phase = "cast";
    phaseTimer = 0;
    activeBaitId = resolveBaitId();
    const bp = effectiveBaitPower();
    const baitSpeedMult = activeBaitId ? (LOOT[activeBaitId]?.baitBiteSpeedMult ?? 1) : 1;
    // Unbaited casts wait very long (11.5–19.0s); baited casts bite much sooner scaled by Bait Power & Rod tier.
    if (!activeBaitId) {
      waitDuration = Math.max(
        8.8,
        (11.5 + Math.random() * 7.5) * (1 - activeRod.star * 0.05 - activeRod.enchant * 0.02)
      );
    } else {
      waitDuration = Math.max(
        1.45,
        (3.3 + Math.random() * 3.1) *
          baitSpeedMult *
          Math.max(0.45, 1 - bp * 0.0078) *
          Math.max(0.68, 1 - activeRod.star * 0.07 - activeRod.enchant * 0.025)
      );
    }
    biteWindow = 1.32 + activeRod.star * 0.10;
    syncWorldCast("cast", 0);
    syncUiState();
    sfx.play("fish_cast", 0.9);
    opts.onLayout();
  }

  function close() {
    const wasActive = activeNode !== null || !el.hidden;
    sfx.stopFishingReel();
    el.hidden = true;
    hitZoneEl.hidden = true;
    reelBoxEl.hidden = true;
    tapBtnEl.hidden = true;
    activeNode = null;
    phase = "idle";
    holding = false;
    currentCatch = null;
    opts.state.fishingCast = null;
    if (wasActive) opts.onLayout();
  }

  function triggerTapFromWorld(): boolean {
    if (!activeNode) return false;
    if (phase === "bite") {
      holding = true;
      sfx.play("fish_splash", 0.85);
      beginReelPhase(phaseTimer < 0.65);
      return true;
    }
    if (phase === "reel") {
      holding = true;
      tapBtnEl.classList.add("holding");
      return true;
    }
    return false;
  }

  const onPressDown = (e: PointerEvent) => {
    if (!activeNode) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    if ((e.target as Element | null)?.closest(".fish-drag-grip")) return;
    e.preventDefault();
    triggerTapFromWorld();
  };
  const onPressUp = () => {
    if (!holding) return;
    holding = false;
    tapBtnEl.classList.remove("holding");
  };
  const onUiPointerUp = (e: Event) => {
    e.stopPropagation();
    onPressUp();
  };
  const stopClickThrough = (e: Event) => {
    e.stopPropagation();
  };
  tapBtnEl.addEventListener("pointerdown", onPressDown);
  reelBoxEl.addEventListener("pointerdown", onPressDown);
  hitZoneEl.addEventListener("pointerdown", onPressDown);
  tapBtnEl.addEventListener("pointerup", onUiPointerUp);
  reelBoxEl.addEventListener("pointerup", onUiPointerUp);
  hitZoneEl.addEventListener("pointerup", onUiPointerUp);
  tapBtnEl.addEventListener("click", stopClickThrough);
  reelBoxEl.addEventListener("click", stopClickThrough);
  hitZoneEl.addEventListener("click", stopClickThrough);
  window.addEventListener("pointerup", onPressUp, true);
  window.addEventListener("pointercancel", onPressUp, true);
  window.addEventListener("blur", onPressUp);
  window.addEventListener("keydown", e => {
    if (!activeNode) return;
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      if (!holding && phase === "bite") {
        sfx.play("fish_splash", 0.85);
        beginReelPhase(phaseTimer < 0.65);
      }
      holding = true;
      if (phase === "reel") tapBtnEl.classList.add("holding");
    } else if (e.code === "Escape") {
      close();
    }
  });
  window.addEventListener("keyup", e => {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      holding = false;
      tapBtnEl.classList.remove("holding");
    }
  });

  function tickFishAi(dt: number, c: CatchRoll) {
    const damp = ROD_DAMPING[activeRod.star];
    const diff = c.difficulty * damp;
    fishAiTimer -= dt;
    if (fishAiTimer <= 0) {
      if (c.ai === "calm") {
        fishAiTimer = 0.82 + Math.random() * 0.68;
        fishTargetY = Math.max(20, Math.min(COL_H - 22, fishY + (Math.random() - 0.5) * 146));
      } else if (c.ai === "sinker") {
        fishAiTimer = 0.66 + Math.random() * 0.56;
        fishTargetY = Math.random() < 0.66 ? COL_H - 24 - Math.random() * 96 : 36 + Math.random() * 142;
      } else if (c.ai === "heavy_sinker") {
        fishAiTimer = 0.68 + Math.random() * 0.52;
        fishTargetY = Math.random() < 0.72 ? COL_H - 22 - Math.random() * 68 : 48 + Math.random() * 126;
      } else if (c.ai === "floater") {
        fishAiTimer = 0.66 + Math.random() * 0.56;
        fishTargetY = Math.random() < 0.66 ? 22 + Math.random() * 108 : COL_H - 28 - Math.random() * 126;
      } else if (c.ai === "darter") {
        fishAiTimer = 0.48 + Math.random() * 0.46;
        const maxJump = 192;
        fishTargetY = Math.max(20, Math.min(COL_H - 22, fishY + (Math.random() - 0.5) * 2 * maxJump));
        if (animTime >= nextSplashSfxAt) {
          sfx.play("fish_splash", 0.45);
          nextSplashSfxAt = animTime + 1.1;
          if (activeNode) opts.vfx.spawnWaterSplash(activeNode.x, activeNode.z, 0.65);
        }
      } else {
        fishAiTimer = 0.38 + Math.random() * 0.38;
        const maxJump = 226;
        fishTargetY = Math.max(18, Math.min(COL_H - 20, fishY + (Math.random() - 0.5) * 2 * maxJump));
        if (animTime >= nextSplashSfxAt) {
          sfx.play("fish_splash", 0.58);
          nextSplashSfxAt = animTime + 0.9;
          if (activeNode) opts.vfx.spawnWaterSplash(activeNode.x, activeNode.z, 0.8);
        }
      }
    }

    const stiffness = 4.8 + diff * 7.6;
    const maxV = 102 + diff * 186;
    const acc = (fishTargetY - fishY) * stiffness;
    fishVel += acc * dt;
    fishVel *= Math.exp(-3.7 * dt);
    if (fishVel > maxV) fishVel = maxV;
    if (fishVel < -maxV) fishVel = -maxV;
    fishY += fishVel * dt;
    if (fishY < 18) {
      fishY = 18;
      fishVel = Math.abs(fishVel) * 0.35;
    } else if (fishY > COL_H - 18) {
      fishY = COL_H - 18;
      fishVel = -Math.abs(fishVel) * 0.35;
    }
  }

  function tick(dt: number) {
    if (!activeNode) return;
    if (!opts.isNodeAlive(activeNode.ref)) {
      close();
      return;
    }
    animTime += dt;
    phaseTimer += dt;

    if (phase === "cast") {
      if (phaseTimer >= 0.34) {
        phase = "wait";
        phaseTimer = 0;
        sfx.play("fish_plop", 0.92);
        opts.vfx.spawnWaterSplash(activeNode.x, activeNode.z, 0.9);
        syncWorldCast("wait", 0);
      }
    } else if (phase === "wait") {
      if (phaseTimer >= waitDuration) {
        phase = "bite";
        phaseTimer = 0;
        sfx.play("fish_bite", 1.0);
        opts.vfx.spawnWaterSplash(activeNode.x, activeNode.z, 1.2);
        syncWorldCast("bite", 0.45);
        syncUiState();
        opts.onLayout();
      }
    } else if (phase === "bite") {
      syncUiState();
      if (phaseTimer >= biteWindow) {
        // Missed Stardew '!' bite: fish slips off unhooked (zero bait or spot charge lost)
        sfx.playFishLost();
        opts.vfx.spawnFloatingText(activeNode.x, 34, activeNode.z, "Missed!", "normal");
        close();
        return;
      }
    } else if (phase === "reel" && currentCatch) {
      // Smooth damped Stardew vertical Catch Bar physics scaled to 1.5× (346px) track height
      const accel = holding ? -960 : 780;
      barVel += accel * dt;
      barVel *= Math.exp(-3.3 * dt);
      barVel = Math.max(-350, Math.min(320, barVel));
      barY += barVel * dt;
      if (barY < 0) {
        barY = 0;
        barVel = Math.abs(barVel) * 0.16;
      } else if (barY > COL_H - barH) {
        barY = COL_H - barH;
        barVel = -Math.abs(barVel) * 0.18;
      }

      tickFishAi(dt, currentCatch);

      const overlapping = fishY >= barY - 6 && fishY <= barY + barH + 6;
      // 2× longer reel fight (~9–10.5s on 0★, scaling faster with Rod tier) & slightly firmer off-bar drain
      const baseFillRate = 0.088 + activeRod.star * 0.015 + activeRod.enchant * 0.007;
      const fillRate = baseFillRate * Math.max(0.78, 1 - currentCatch.difficulty * 0.16);
      const drainRate = Math.max(
        0.052,
        0.068 + currentCatch.difficulty * 0.046 - activeRod.star * 0.007 - activeRod.enchant * 0.003
      );
      catchGauge = Math.max(0, Math.min(1, catchGauge + (overlapping ? fillRate : -drainRate) * dt));

      // Continuous Stardew-style reactive reel-in (tapping) vs reel-out (not tapping) SFX
      sfx.updateFishingReel({ active: true, holding, overlapping, catchGauge, dt });

      if (opts.state.fishingCast) {
        opts.state.fishingCast.tension = overlapping ? 0.72 + catchGauge * 0.28 : 0.28;
      }

      // Mode 1: Stardew Bonus Treasure Chest inside Reel Column (disappears once locked)
      if (currentCatch.bonusCrateId && !chestLocked) {
        const overChest = chestY >= barY - 5 && chestY <= barY + barH + 5;
        if (overChest) {
          chestGauge = Math.min(1, chestGauge + dt / 2.2);
          if (chestGauge >= 1) {
            chestLocked = true;
            sfx.play("coin_pickup", 0.92);
          }
        } else {
          chestGauge = Math.max(0, chestGauge - dt * 0.12);
        }
      }

      // Live golden ring gauge update on round Tap! button
      tapArcEl.style.strokeDashoffset = (RING_CIRC * (1 - catchGauge)).toFixed(2);
      tapBtnEl.classList.toggle("holding", holding);

      if (catchGauge >= 1) {
        const node = activeNode;
        const landed = currentCatch;
        const usedBait = activeBaitId;
        const consumedBait = rollBaitConsume(usedBait);
        phase = "land";
        phaseTimer = 0;
        holding = false;
        syncWorldCast("land", 1);
        sfx.playFishCaught(landed.isCrate || (landed.rarityTag !== "CLASSIC" && landed.rarityTag !== "SEAWEED"));
        opts.vfx.triggerFishingCatchArc(node.x, node.z, opts.state.hero.x, opts.state.hero.z, landed.icon);
        const landedGrade = LOOT[landed.id]?.fishGrade ?? 2;
        const fishBonusGold =
          !landed.isCrate && landed.rarityTag !== "SEAWEED" && landedGrade === 3
            ? Math.min(8, Math.max(1, Math.round((LOOT[landed.id]?.sellPrice ?? 6) * 0.15)))
            : 0;
        opts.onLanded({
          node,
          primaryId: landed.id,
          isPrimaryCrate: landed.isCrate,
          bonusCrateId: chestLocked ? landed.bonusCrateId : null,
          bonusGold: landed.isCrate ? 2 + (CHESTS[landed.id]?.star ?? 0) * 2 : fishBonusGold,
          usedBaitId: usedBait,
          consumedBait,
        });
        syncUiState();
      } else if (catchGauge <= 0) {
        const node = activeNode;
        const usedBait = activeBaitId;
        const consumedBait = rollBaitConsume(usedBait);
        phase = "escaped";
        phaseTimer = 0;
        holding = false;
        opts.state.fishingCast = null;
        sfx.playFishLost();
        opts.vfx.spawnFloatingText(node.x, 34, node.z, "Slipped away!", "normal");
        opts.onEscaped(node, usedBait, consumedBait);
        syncUiState();
      }
      draw();
    } else if (phase === "land" || phase === "escaped") {
      if (phaseTimer >= 0.46) {
        close();
        return;
      }
      draw();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;

    // Centered Stardew Vertical Reel Column (1.5× taller: 346px) + Catch Progress Gauge
    ctx.fillStyle = "#191510";
    ctx.fillRect(0, 0, W, H);

    const colGrad = ctx.createLinearGradient(0, COL_Y, 0, COL_Y + COL_H);
    if (activeBiome === "desert") {
      colGrad.addColorStop(0, "#436d65");
      colGrad.addColorStop(1, "#193033");
    } else if (activeBiome === "snow") {
      colGrad.addColorStop(0, "#416175");
      colGrad.addColorStop(1, "#182938");
    } else if (activeBiome === "undead") {
      colGrad.addColorStop(0, "#314539");
      colGrad.addColorStop(1, "#131d1a");
    } else {
      colGrad.addColorStop(0, "#355d69");
      colGrad.addColorStop(1, "#162d38");
    }
    ctx.fillStyle = colGrad;
    ctx.fillRect(COL_X, COL_Y, COL_W, COL_H);
    ctx.strokeStyle = "#7a6648";
    ctx.lineWidth = 2;
    ctx.strokeRect(COL_X, COL_Y, COL_W, COL_H);

    // Subtle horizontal depth ticks
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let ty = 32; ty < COL_H; ty += 36) {
      ctx.fillRect(COL_X + 3, COL_Y + ty, COL_W - 6, 1);
    }

    // Green Catch Bar
    const overlapping = phase === "reel" && fishY >= barY - 6 && fishY <= barY + barH + 6;
    ctx.fillStyle = overlapping ? "rgba(104,224,90,0.92)" : "rgba(104,148,90,0.50)";
    ctx.fillRect(COL_X + 3, Math.round(COL_Y + barY), COL_W - 6, Math.round(barH));
    ctx.strokeStyle = overlapping ? "#dcffa8" : "#8ab07c";
    ctx.lineWidth = 2;
    ctx.strokeRect(COL_X + 4, Math.round(COL_Y + barY) + 1, COL_W - 8, Math.max(4, Math.round(barH) - 2));

    // Generic Stardew-style pixel-art Fish & Crate silhouettes so catch species/tier stays hidden until landed!
    const drawGenericFish = (cx: number, cy: number) => {
      const x = Math.round(cx);
      const y = Math.round(cy);
      // Dark selective outline silhouette
      ctx.fillStyle = "#16242b";
      ctx.fillRect(x - 10, y - 5, 16, 10);
      ctx.fillRect(x - 8, y - 7, 11, 14);
      ctx.fillRect(x + 5, y - 6, 5, 12);
      ctx.fillRect(x + 9, y - 8, 3, 16);
      // Desaturated steel-teal fish body
      ctx.fillStyle = "#6ca8b8";
      ctx.fillRect(x - 8, y - 4, 13, 8);
      ctx.fillRect(x - 6, y - 5, 9, 10);
      // Belly highlight & dorsal shading
      ctx.fillStyle = "#c9e2e6";
      ctx.fillRect(x - 6, y + 1, 9, 3);
      ctx.fillStyle = "#477987";
      ctx.fillRect(x - 6, y - 5, 9, 2);
      // Tail fin
      ctx.fillStyle = "#5b92a1";
      ctx.fillRect(x + 6, y - 4, 3, 8);
      ctx.fillRect(x + 8, y - 6, 3, 4);
      ctx.fillRect(x + 8, y + 2, 3, 4);
      // Crisp bright eye
      ctx.fillStyle = "#fff8df";
      ctx.fillRect(x - 6, y - 2, 3, 3);
      ctx.fillStyle = "#11181c";
      ctx.fillRect(x - 6, y - 1, 2, 2);
    };

    const drawGenericCrate = (cx: number, cy: number, size: number) => {
      const half = Math.round(size * 0.5);
      const x = Math.round(cx - half);
      const y = Math.round(cy - half);
      const w = half * 2;
      const h = Math.round(size * 0.86);
      // Outline
      ctx.fillStyle = "#1d140c";
      ctx.fillRect(x - 1, y, w + 2, h + 2);
      // Warm weathered wood body
      ctx.fillStyle = "#946539";
      ctx.fillRect(x, y + 1, w, h);
      ctx.fillStyle = "#b5834e";
      ctx.fillRect(x + 1, y + 2, w - 2, Math.max(3, Math.round(h * 0.36)));
      // Dark plank seam & vertical gold-brass bands
      ctx.fillStyle = "#5c3b1e";
      ctx.fillRect(x + 1, y + Math.round(h * 0.48), w - 2, 2);
      ctx.fillStyle = "#dfb352";
      ctx.fillRect(x + 2, y + 1, 3, h);
      ctx.fillRect(x + w - 5, y + 1, 3, h);
      // Center clasp
      ctx.fillStyle = "#ffe58a";
      ctx.fillRect(Math.round(cx - 2), y + Math.round(h * 0.42), 4, 4);
    };

    // Mode 1: Bonus Sunken Treasure Crate inside the column (always generic simple crate icon; disappears once locked)
    if (phase === "reel" && currentCatch?.bonusCrateId && !chestLocked) {
      const cy = Math.round(COL_Y + chestY);
      drawGenericCrate(COL_X + COL_W * 0.5, cy, 20);
      ctx.fillStyle = "rgba(0,0,0,0.78)";
      ctx.fillRect(COL_X + 7, cy + 12, COL_W - 14, 5);
      ctx.fillStyle = "#f0b842";
      ctx.fillRect(COL_X + 7, cy + 12, Math.round((COL_W - 14) * chestGauge), 5);
    }

    // Swimming Target Icon: generic simple fish or crate while reeling; reveals real caught sprite only on "land"
    if ((phase === "reel" || phase === "land") && currentCatch) {
      const fy = Math.round(COL_Y + fishY);
      if (phase === "land") {
        const tIco = getCachedImg(currentCatch.icon);
        if (tIco.complete && tIco.naturalWidth > 0) {
          ctx.drawImage(tIco, COL_X + 10, fy - 15, 30, 30);
        } else if (currentCatch.isCrate) {
          drawGenericCrate(COL_X + COL_W * 0.5, fy, 22);
        } else {
          drawGenericFish(COL_X + COL_W * 0.5, fy);
        }
      } else if (currentCatch.isCrate) {
        drawGenericCrate(COL_X + COL_W * 0.5, fy, 22);
      } else {
        drawGenericFish(COL_X + COL_W * 0.5, fy);
      }
    }

    // Rightmost Vertical Catch Progress Gauge (0% -> 100%)
    ctx.fillStyle = "#120f0c";
    ctx.fillRect(GAUGE_X, COL_Y, GAUGE_W, COL_H);
    ctx.strokeStyle = "#6e5c42";
    ctx.lineWidth = 2;
    ctx.strokeRect(GAUGE_X, COL_Y, GAUGE_W, COL_H);
    const fillH = Math.round(COL_H * Math.max(0, Math.min(1, catchGauge)));
    const gCol = catchGauge >= 0.72 ? "#6ee364" : catchGauge >= 0.38 ? "#e8c448" : "#d95742";
    ctx.fillStyle = gCol;
    ctx.fillRect(GAUGE_X + 2, COL_Y + COL_H - fillH, GAUGE_W - 4, fillH);
  }

  return {
    el,
    openForSpot,
    close,
    isOpen: () => activeNode !== null,
    getPhase: () => phase,
    triggerTapFromWorld,
    activeSpotRef: () => (activeNode ? activeNode.ref : null),
    tick,
  };
}
