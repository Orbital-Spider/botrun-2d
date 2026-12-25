import { type Quality, withQuality, qualityName, qualityMult } from "./quality";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { sfx } from "./audio";
import { createCraftingUI } from "./crafting";
import { STRINGS, tm } from "./data/strings";
import { LOOT, isCampKindling } from "./equipment";
import { TRADER_INTERACT_DIST } from "./spawner";
import { type RunState, cancelEatingFood, distTo, getEquippedQuiver } from "./state";
import type { VfxSystem } from "./vfx";
import {
  FIRE_MAX_BURN_SEC,
  FIRE_WOOD_SEC,
  type FireSpot,
  depth,
  fires,
  lightCampfire,
  tickCampfires,
} from "./world";

export const SPRITE_FIRE_ROARING = "./meadow/woodland/cf68a6a9-b59d-4559-a5da-219afad286e7.png";
export const SPRITE_FIRE_EMBERS = "./meadow/woodland/93630188-d917-47ba-8e0a-1092b6c8bbe2.png";
export const SPRITE_FIRE_COLD = "./meadow/woodland/9286cb08-a7de-4d9e-bdc2-9af17c250a5d.png";
export const SPRITE_FIREWOOD = "./equipment/icons/loot-firewood.png";
export const SPRITE_CAMP_REST_TOAST = "./meadow/woodland/846b006e-c814-4aeb-8f68-7455509a826b.png";

export const FOOD_STAR_COLORS = ["#9a9a9a", "#d9dde2", "#f0c84b", "#ff9e2c"] as const;
const FIRE_KINDLING_REQ = 5;

export interface CampInventoryAdapter {
  isOpen: () => boolean;
  open: () => void;
  close: () => void;
  refresh: () => void;
  setCanEquip: (can: boolean) => void;
  setCanTrade: (can: boolean) => void;
}

export function createCampSystem(opts: {
  state: RunState;
  vfx: VfxSystem;
  inventory: CampInventoryAdapter;
  spillOverflowToGround: (itemId: string, count: number, meta?: Record<string, unknown>) => void;
  onBagAndHudChanged: () => void;
  onCheckpoint?: (immediate?: boolean) => void;
  isStashOpen?: () => boolean;
  onToggleStash?: () => void;
  closeStash?: () => void;
  closeStatPopups: () => void;
  hideMenuPop: () => void;
  syncHudOffset: () => void;
  syncSmartUI: () => void;
  showToast: (text: string, duration?: number, iconUrl?: string) => void;
}) {
  const { state, vfx, inventory } = opts;
  const viewport = document.querySelector("main")!;
  const campActionsEl = document.querySelector<HTMLElement>("#camp-actions")!;
  const equipBtn = document.querySelector<HTMLButtonElement>("#equip-btn")!;
  const cookBtn = document.querySelector<HTMLButtonElement>("#cook-btn")!;
  const craftBtn = document.querySelector<HTMLButtonElement>("#craft-btn")!;
  const stashBtn = document.querySelector<HTMLButtonElement>("#stash-btn")!;
  const fireBtn = document.querySelector<HTMLButtonElement>("#fire-btn")!;
  const fireBtnIcon = fireBtn.querySelector<HTMLImageElement>("img")!;
  const fireBtnLbl = fireBtn.querySelector<HTMLElement>("span")!;
  const tradeBtn = document.querySelector<HTMLButtonElement>("#trade-btn")!;

  const firePopEl = document.querySelector<HTMLElement>("#fire-pop")!;
  const fireHeadIcoEl = document.querySelector<HTMLImageElement>("#fire-head-ico")!;
  const fireTitleEl = document.querySelector<HTMLElement>("#fire-title")!;
  const fireWoodHaveEl = document.querySelector<HTMLElement>("#fire-wood-have b")!;
  const fireCloseBtn = document.querySelector<HTMLButtonElement>("#fire-close")!;
  const fireStatusEl = document.querySelector<HTMLElement>("#fire-status")!;
  const fireWoodRowEl = document.querySelector<HTMLElement>("#fire-wood-row")!;
  const fireKindlingRowEl = document.querySelector<HTMLElement>("#fire-kindling-row")!;
  const fireActBtn = document.querySelector<HTMLButtonElement>("#fire-act")!;

  const cookPopEl = document.querySelector<HTMLElement>("#cook-pop")!;
  const cookCloseBtn = document.querySelector<HTMLButtonElement>("#cook-close")!;
  const cookListEl = document.querySelector<HTMLElement>("#cook-list")!;
  const cookBarEl = document.querySelector<HTMLElement>("#cook-bar")!;
  const cookSweetLblEl = document.querySelector<HTMLElement>("#cook-sweet-lbl")!;
  const cookTickEls = {
    b0: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="b0"]')!,
    s1l: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="s1l"]')!,
    s2l: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="s2l"]')!,
    s3l: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="s3l"]')!,
    s3r: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="s3r"]')!,
    s2r: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="s2r"]')!,
    s1r: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="s1r"]')!,
    b1: cookBarEl.querySelector<HTMLElement>('[data-ck-tick="b1"]')!,
  };
  const cookCursorEl = document.querySelector<HTMLElement>("#cook-cursor")!;
  const cookActBtn = document.querySelector<HTMLButtonElement>("#cook-act")!;
  const cookResultEl = document.querySelector<HTMLElement>("#cook-result")!;

  interface CookZones {
    center: number;
    burnL: number;
    s1L: number;
    s2L: number;
    s3L: number;
    s3R: number;
    s2R: number;
    s1R: number;
    burnR: number;
  }

  let cookOpen = false;
  let cookSelectedId: string | null = null;
  let cookSizzling = false;
  let cookPos = 0;
  let cookSpeed = 0.56;
  let cookJitter = 0;
  let activeCookZones: CookZones = buildCookZones(0.5);

  function buildCookZones(rawCenter: number): CookZones {
    const c = Math.max(0.22, Math.min(0.78, rawCenter));
    const s3Half = 0.026;
    const s2Half = 0.072;
    const s1Half = 0.15;
    const s3L = Math.max(0.11, c - s3Half);
    const s3R = Math.min(0.89, c + s3Half);
    const s2L = Math.max(0.09, c - s2Half);
    const s2R = Math.min(0.91, c + s2Half);
    const s1L = Math.max(0.07, c - s1Half);
    const s1R = Math.min(0.93, c + s1Half);
    // Lighter left-shifted foods (e.g. Eggs) burn earlier on the right if left on the fire too long;
    // heavier right-shifted cuts (e.g. Pork Chop) ruin on the left if pulled off raw/cold too early.
    const burnL = Math.min(s1L - 0.03, Math.max(0.06, 0.06 + (c - 0.24) * 0.24));
    const burnR = Math.max(s1R + 0.03, Math.min(0.94, 0.68 + (c - 0.24) * 0.48));
    return { center: c, burnL, s1L, s2L, s3L, s3R, s2R, s1R, burnR };
  }

  function syncCookGaugeZones(foodId: string | null) {
    const baseCenter = foodId ? (LOOT[foodId]?.cookTargetCenter ?? 0.5) : 0.5;
    const z = buildCookZones(baseCenter + cookJitter);
    activeCookZones = z;
    const p = (v: number) => `${(v * 100).toFixed(2)}%`;
    cookBarEl.style.background = `linear-gradient(90deg,
      #4b1510 0%,#4b1510 ${p(z.burnL)},
      #5c5852 ${p(z.burnL)},#5c5852 ${p(z.s1L)},
      #94561b ${p(z.s1L)},#94561b ${p(z.s2L)},
      #3d8c2a ${p(z.s2L)},#3d8c2a ${p(z.s3L)},
      #f7ca3e ${p(z.s3L)},#ffe878 ${p(z.s3R)},
      #3d8c2a ${p(z.s3R)},#3d8c2a ${p(z.s2R)},
      #94561b ${p(z.s2R)},#94561b ${p(z.s1R)},
      #5c5852 ${p(z.s1R)},#5c5852 ${p(z.burnR)},
      #4b1510 ${p(z.burnR)},#4b1510 100%)`;
    cookSweetLblEl.style.left = p(z.center);
    cookTickEls.b0.style.left = p(z.burnL);
    cookTickEls.s1l.style.left = p(z.s1L);
    cookTickEls.s2l.style.left = p(z.s2L);
    cookTickEls.s3l.style.left = p(z.s3L);
    cookTickEls.s3r.style.left = p(z.s3R);
    cookTickEls.s2r.style.left = p(z.s2R);
    cookTickEls.s1r.style.left = p(z.s1R);
    cookTickEls.b1.style.left = p(z.burnR);
  }

  let firePopOpen = false;
  let fireTargetSpot: FireSpot | null = null;
  let fireWoodChoice = 1;
  let fireKindlingChoice: string | null = null;

  const countWoodInBag = () => state.bag.snapshot().woodCount;
  const hasRawMeatInBag = () => state.bag.snapshot().hasRawFood;

  const getKindlingCounts = () => {
    const counts = new Map<string, number>();
    for (const slot of state.bag.slots) {
      if (isCampKindling(slot.id) && slot.qty > 0) {
        counts.set(slot.id, (counts.get(slot.id) ?? 0) + slot.qty);
      }
    }
    return counts;
  };

  const formatBurnTime = (sec: number) => {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? "0" : ""}${rem}`;
  };

  function nearestCampfireDist() {
    let best = Infinity;
    let spot: FireSpot | undefined = fires[0];
    for (const f of fires) {
      const dFire = Math.hypot(state.hero.x - f.x, (state.hero.z - depth(f.row)) * Math.SQRT1_2);
      const dZone =
        f.zoneX !== undefined || f.zoneRow !== undefined
          ? Math.hypot(state.hero.x - (f.zoneX ?? f.x), (state.hero.z - depth(f.zoneRow ?? f.row)) * Math.SQRT1_2)
          : dFire;
      const d = Math.min(dFire, dZone);
      if (d < best) {
        best = d;
        spot = f;
      }
    }
    return { dist: best, spot };
  }

  function nearestLitCampfireDist() {
    let best = Infinity;
    for (const f of fires) {
      if (f.burnRemaining <= 0) continue;
      const d = Math.hypot(state.hero.x - f.x, (state.hero.z - depth(f.row)) * Math.SQRT1_2);
      if (d < best) best = d;
    }
    return best;
  }

  /** True when `(wx, wz)` falls inside the camp's visual dirt clearing + tent zone (elliptical art-space). */
  function isInsideCampZone(spot: FireSpot | null | undefined, wx: number, wz: number, pad = 0): boolean {
    if (!spot) return false;
    if (spot.northBoundRow !== undefined) {
      // +Z is North (smaller row), so dNorth > pad means the point has passed north of northBoundRow.
      const dNorth = (wz - depth(spot.northBoundRow)) * Math.SQRT1_2;
      if (dNorth > pad) return false;
    }
    const zx = spot.zoneX ?? spot.x;
    const zRow = spot.zoneRow ?? spot.row;
    const dx = wx - zx;
    const dRow = (wz - depth(zRow)) * Math.SQRT1_2;
    const rx = (spot.rx ?? 92) + 38 + pad;
    const ry = (spot.ry ?? 74) + 38 + pad;
    return (dx * dx) / (rx * rx) + (dRow * dRow) / (ry * ry) <= 1;
  }

  function findCampfireNear(wx: number, wz: number, maxDist = 148): FireSpot | null {
    let best = Infinity;
    let picked: FireSpot | null = null;
    for (const f of fires) {
      const dFire = Math.hypot(wx - f.x, (wz - depth(f.row)) * Math.SQRT1_2);
      const dZone =
        f.zoneX !== undefined || f.zoneRow !== undefined
          ? Math.hypot(wx - (f.zoneX ?? f.x), (wz - depth(f.zoneRow ?? f.row)) * Math.SQRT1_2)
          : dFire;
      const d = Math.min(dFire, dZone);
      if ((isInsideCampZone(f, wx, wz, 14) || d <= maxDist) && d < best) {
        best = d;
        picked = f;
      }
    }
    return picked;
  }

  /** True while hostile enemies (or the stretch's Bandit Chieftain camp garrison) contest this campfire. */
  function isCampContested(spot?: FireSpot | null): boolean {
    if (!spot) return false;
    if (spot.isOverrun && state.enemies.some(e => e.isCampGuard && e.chunkId === spot.chunkId && e.hp > 0)) {
      return true;
    }
    if (spot === state.overrunCampFire && !state.overrunCampCleared) {
      if (state.enemies.some(e => e.isCampGuard && e.hp > 0)) return true;
    }
    const fz = depth(spot.row);
    for (let i = 0; i < state.enemies.length; i++) {
      const en = state.enemies[i];
      if (en.hp <= 0 || en.friendly || en.isTestDummy) continue;
      const d = Math.hypot(en.x - spot.x, (en.z - fz) * Math.SQRT1_2);
      if (d <= 150) return true;
    }
    return false;
  }

  function enterCampRest(quiet = false, chosenSpot?: FireSpot) {
    const spot = chosenSpot ?? nearestCampfireDist().spot;
    if (!spot) return;
    if (state.mode === "play" && isCampContested(spot)) {
      if (!quiet) {
        opts.showToast("Clear bandits to claim camp!", 1.7, SPRITE_FIRE_COLD);
      }
      return;
    }
    state.atCamp = true;
    state.steerTarget = null;
    state.campTarget = null;
    state.activeCampFire = spot;
    inventory.setCanEquip(true);
    opts.onCheckpoint?.(true);
    if (!quiet) {
      opts.showToast(STRINGS.camp.resting, 1.35, SPRITE_CAMP_REST_TOAST);
    }
  }

  function closeFireUI() {
    firePopOpen = false;
    fireTargetSpot = null;
    firePopEl.hidden = true;
    opts.syncSmartUI();
  }

  function renderFireUI() {
    const spot = fireTargetSpot ?? nearestCampfireDist().spot;
    if (!spot || spot.burnRemaining > 0) {
      closeFireUI();
      return;
    }
    fireTargetSpot = spot;
    const woodHave = countWoodInBag();
    const kindlingMap = getKindlingCounts();
    let totalKindling = 0;
    for (const c of kindlingMap.values()) totalKindling += c;
    const kindlingIds = Array.from(kindlingMap.keys()).sort(
      (a, b) => (kindlingMap.get(a) ?? 0) - (kindlingMap.get(b) ?? 0) || a.localeCompare(b)
    );
    if (!fireKindlingChoice || !kindlingMap.has(fireKindlingChoice)) {
      fireKindlingChoice = kindlingIds[0] ?? null;
    }
    if (woodHave > 0 && fireWoodChoice > woodHave) {
      fireWoodChoice = Math.min(3, woodHave);
    } else if (fireWoodChoice < 1) {
      fireWoodChoice = 1;
    }

    fireHeadIcoEl.src = SPRITE_FIRE_COLD;
    fireWoodHaveEl.textContent = String(woodHave);
    fireTitleEl.textContent = "LIGHT FIRE";
    fireStatusEl.textContent = `· Kindling ${totalKindling}/${FIRE_KINDLING_REQ}`;

    fireWoodRowEl.replaceChildren();
    for (let n = 1; n <= 3; n++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `fire-wood-btn${fireWoodChoice === n && woodHave >= n ? " sel" : ""}`;
      b.disabled = woodHave < n;
      const addedSec = Math.min(FIRE_MAX_BURN_SEC, n * FIRE_WOOD_SEC);
      b.innerHTML = `<span class="fire-wood-top"><img class="camp-ico-sm" src="${SPRITE_FIREWOOD}" alt=""><b>${n}×</b></span><small>+${formatBurnTime(addedSec)}</small>`;
      b.onclick = () => {
        if (woodHave < n) return;
        fireWoodChoice = n;
        sfx.play("ui_click", 0.7);
        renderFireUI();
      };
      fireWoodRowEl.appendChild(b);
    }

    fireKindlingRowEl.hidden = false;
    fireKindlingRowEl.replaceChildren();
    if (kindlingIds.length === 0) {
      const empty = document.createElement("div");
      empty.className = "fire-kindling-miss";
      empty.textContent = `Need ${FIRE_KINDLING_REQ} Kindling`;
      fireKindlingRowEl.appendChild(empty);
    } else {
      for (const id of kindlingIds) {
        const def = LOOT[id];
        if (!def) continue;
        const b = document.createElement("button");
        b.type = "button";
        b.className = `fire-kindling-btn${id === fireKindlingChoice ? " sel" : ""}`;
        b.title = `${def.name} (Kindling · burn first)`;
        const img = document.createElement("img");
        img.src = def.icon;
        img.alt = def.name;
        const tag = document.createElement("span");
        tag.className = "k-tag";
        tag.textContent = "Kindling";
        const cnt = document.createElement("small");
        cnt.textContent = `×${kindlingMap.get(id)}`;
        b.append(img, tag, cnt);
        b.onclick = () => {
          fireKindlingChoice = id;
          sfx.play("ui_click", 0.7);
          renderFireUI();
        };
        fireKindlingRowEl.appendChild(b);
      }
    }

    const canAct = woodHave >= fireWoodChoice && totalKindling >= FIRE_KINDLING_REQ;
    fireActBtn.disabled = !canAct;
    if (!canAct) {
      const msg = woodHave < 1 ? "NEED WOOD" : `KINDLING ${totalKindling}/${FIRE_KINDLING_REQ}`;
      fireActBtn.innerHTML = `<img class="camp-ico-md" src="${SPRITE_FIREWOOD}" alt=""><span>${msg}</span>`;
    } else {
      fireActBtn.innerHTML = `<img class="camp-ico-md" src="${SPRITE_FIRE_ROARING}" alt=""><span>LIGHT (${fireWoodChoice}×)</span>`;
    }
  }

  function closeCookingUI() {
    cookOpen = false;
    cookSizzling = false;
    cookPos = 0;
    sfx.stopCookSizzle();
    cookPopEl.hidden = true;
    cookCursorEl.style.left = "0%";
    cookActBtn.classList.remove("sizzling");
    cookActBtn.innerHTML = `<img class="camp-ico-sm" src="${SPRITE_FIRE_ROARING}" alt=""><span>PUT ON FIRE</span>`;
    opts.syncSmartUI();
  }

  function renderCookingUI() {
    const counts = new Map<string, number>();
    for (const slot of state.bag.slots) {
      if (LOOT[slot.id]?.cookable && slot.qty > 0) {
        counts.set(slot.id, (counts.get(slot.id) ?? 0) + slot.qty);
      }
    }
    const ids = Array.from(counts.keys());
    if (!cookSelectedId || !counts.has(cookSelectedId)) {
      cookSelectedId = ids[0] ?? null;
    }
    cookListEl.replaceChildren();
    if (ids.length === 0) {
      const empty = document.createElement("span");
      empty.className = "cook-empty";
      empty.textContent = STRINGS.camp.noRawMeat;
      cookListEl.appendChild(empty);
      cookActBtn.disabled = true;
      cookActBtn.classList.remove("sizzling");
      cookActBtn.textContent = "NO RAW MEAT";
      return;
    }
    for (const id of ids) {
      const def = LOOT[id];
      const b = document.createElement("button");
      b.type = "button";
      b.className = `cook-item${id === cookSelectedId ? " sel" : ""}`;
      b.title = def.name;
      const img = document.createElement("img");
      img.src = def.icon;
      img.alt = def.name;
      const cnt = document.createElement("small");
      cnt.textContent = `×${counts.get(id)}`;
      b.append(img, cnt);
      b.onclick = () => {
        if (cookSizzling) return;
        cookSelectedId = id;
        cookJitter = 0;
        sfx.play("ui_click", 0.7);
        renderCookingUI();
      };
      cookListEl.appendChild(b);
    }
    syncCookGaugeZones(cookSelectedId);
    cookActBtn.disabled = false;
    cookActBtn.classList.toggle("sizzling", cookSizzling);
    const selDef = cookSelectedId ? LOOT[cookSelectedId] : undefined;
    const cookIco = cookSizzling ? SPRITE_FIRE_ROARING : (selDef?.icon ?? SPRITE_FIRE_ROARING);
    const cookLbl = cookSizzling ? "PULL OFF!" : `COOK ${selDef?.name.replace(/^Raw\s+/i, "") ?? "MEAT"}`;
    cookActBtn.innerHTML = `<img class="camp-ico-md" src="${cookIco}" alt=""><span>${cookLbl}</span>`;
  }

  function resolveCookAttempt(pos: number) {
    cookSizzling = false;
    const rawId = cookSelectedId;
    if (!rawId) {
      renderCookingUI();
      return;
    }
    const def = LOOT[rawId];
    if (!def?.cookedTiers || state.bag.removeById(rawId, 1) <= 0) {
      renderCookingUI();
      return;
    }

    const z = activeCookZones;
    let outcomeId: string | null = null;
    let outcomeQty = 1;
    let tierLabel = "";
    let quality: Quality = 1;
    if (pos < z.burnL || pos > z.burnR) {
      sfx.playCookOutcome("burn");
      vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(0.35, 0.32, 0.3, 0.9), 14, 12, new Color4(0.85, 0.32, 0.12, 0.9));
      cookResultEl.innerHTML = `<span style="color:#ff8672">Burnt ${def.name}!</span>`;
      opts.showToast(`${tm.cost("Burnt")} ${tm.esc(def.name)}`, 1.5, def.icon);
    } else if (pos >= z.s3L && pos <= z.s3R) {
      const fishStar = def.isFish ? (def.star ?? 0) : -1;
      quality = 4;
      const bonusDouble = fishStar >= 2;
      outcomeId = def.cookSpecialOutId ?? def.cookedTiers[3];
      outcomeQty = bonusDouble ? 2 : 1;
      tierLabel = bonusDouble ? `3★ PERFECT ×2!` : "3★ PERFECT!";
      sfx.playCookOutcome(3);
      vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(1, 0.86, 0.3, 1), 24, 16, new Color4(1, 1, 0.9, 1));
    } else if (pos >= z.s2L && pos <= z.s2R) {
      const fishStar = def.isFish ? (def.star ?? 0) : -1;
      quality = 3;
      outcomeId = def.cookSpecialOutId ?? def.cookedTiers[2];
      outcomeQty = fishStar >= 3 ? 2 : 1;
      tierLabel = outcomeQty > 1 ? "2★ SAVORY ×2!" : "2★ SAVORY!";
      sfx.playCookOutcome(2);
      vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(1, 0.68, 0.25, 1), 16, 12, new Color4(1, 0.9, 0.55, 1));
    } else if (pos >= z.s1L && pos <= z.s1R) {
      const fishStar = def.isFish ? (def.star ?? 0) : -1;
      quality = 2;
      outcomeId = def.cookedTiers[1];
      outcomeQty = fishStar >= 3 ? 2 : 1;
      tierLabel = outcomeQty > 1 ? "1★ CHARRED ×2" : "1★ CHARRED";
      sfx.playCookOutcome(1);
    } else {
      const fishStar = def.isFish ? (def.star ?? 0) : -1;
      outcomeId = def.cookedTiers[0];
      outcomeQty = fishStar >= 3 ? 2 : 1;
      tierLabel = outcomeQty > 1 ? "0★ LUKEWARM ×2" : "0★ LUKEWARM";
      sfx.playCookOutcome(0);
    }

    if (outcomeId) {
      tierLabel += ` · ${qualityName(quality)}`;
      const { spilled } = state.bag.addOrSpill(outcomeId, outcomeQty, opts.spillOverflowToGround, withQuality(undefined, quality));
      const outDef = LOOT[outcomeId];
      const color = FOOD_STAR_COLORS[outDef.star ?? 0];
      const hpRate = Number(((outDef.foodRegenHpPerSec ?? 0) * qualityMult(quality)).toFixed(1));
      const epRate = Number(((outDef.foodRegenEpPerSec ?? 0) * qualityMult(quality)).toFixed(1));
      const rateLbl = `+${hpRate} HP/s${epRate > 0 ? ` · +${epRate} EP/s` : ""}${outDef.grantsWellFed ? " · Well Fed" : ""}`;
      cookResultEl.innerHTML = `<img src="${outDef.icon}" alt=""><span style="color:${color}">${tierLabel}</span> <span>${rateLbl}</span>`;
      opts.showToast(
        spilled > 0
          ? `${tm.sp(`${outDef.star}★`)} ${tm.esc(outDef.name)} ${tm.sep} ${tm.cost("Dropped")}`
          : `${tm.sp(`${outDef.star}★`)} ${tm.hp(`+${hpRate} HP/s`)}${epRate > 0 ? ` ${tm.ep(`+${epRate} EP/s`)}` : ""}${outDef.grantsWellFed ? ` ${tm.sep} ${tm.sp("Well Fed")}` : ""}`,
        1.7,
        outDef.icon
      );
    }
    cookPos = 0;
    cookJitter = 0;
    cookCursorEl.style.left = "0%";
    opts.onBagAndHudChanged();
    inventory.refresh();
    if (!hasRawMeatInBag()) {
      closeCookingUI();
    } else {
      renderCookingUI();
    }
  }

  const crafting = createCraftingUI({
    host: cookPopEl.parentElement ?? viewport,
    bag: state.bag,
    onOverflowDrop: opts.spillOverflowToGround,
    onBagChanged: () => {
      opts.onBagAndHudChanged();
      if (inventory.isOpen()) inventory.refresh();
    },
    onLayout: () => {
      opts.syncHudOffset();
      opts.syncSmartUI();
    },
    toast: (text, sec, icon) => opts.showToast(text, sec, icon),
    getStationState: () => {
      const spot = state.activeCampFire ?? nearestCampfireDist().spot;
      return {
        campLit: Boolean(spot && spot.burnRemaining > 0),
        hasForge: Boolean(spot?.hasForge),
        isDev: state.mode === "dev",
      };
    },
    getQuiverRefillState: () => {
      const qDef = getEquippedQuiver(state);
      return {
        equipped: Boolean(qDef?.quiverCapacity),
        arrows: state.quiverArrows,
        capacity: qDef?.quiverCapacity ?? 0,
        arrowId: state.quiverArrowId,
      };
    },
    onApplyQuiverRefill: (addQty, quality) => {
      const qDef = getEquippedQuiver(state);
      if (!qDef?.quiverCapacity) return 0;
      if (state.quiverArrows > 0 && (state.quiverArrowId !== "ammo-arrow-0" || state.quiverQuality !== quality)) {
        state.bag.addOrSpill("ammo-arrow-0", addQty, opts.spillOverflowToGround, withQuality(undefined, quality));
        opts.showToast("Different arrow type or quality — crafted arrows go to Bag.", 2);
        return 0;
      }
      state.quiverQuality = quality;
      state.quiverArrowId = "ammo-arrow-0";
      const before = state.quiverArrows;
      state.quiverArrows = Math.min(qDef.quiverCapacity, state.quiverArrows + Math.max(0, Math.floor(addQty)));
      if (!LOOT[state.quiverArrowId]) state.quiverArrowId = "ammo-arrow-0";
      const excess = addQty - (state.quiverArrows - before);
      if (excess > 0) state.bag.addOrSpill("ammo-arrow-0", excess, opts.spillOverflowToGround, withQuality(undefined, quality));
      return state.quiverArrows - before;
    },
    getExtraGrace: () => Math.max(0, Math.floor(state.grace)),
    spendExtraGrace: amt => {
      const take = Math.min(Math.max(0, Math.floor(state.grace)), Math.max(0, Math.floor(amt)));
      state.grace = Math.max(0, state.grace - take);
      return take;
    },
  });

  function closeNonBusyPopups() {
    closeFireUI();
    opts.closeStash?.();
    if (!cookSizzling) closeCookingUI();
    if (crafting.isOpen() && !crafting.isBusy()) crafting.close();
  }

  function leaveCampForAction() {
    cancelEatingFood(state);
    state.atCamp = false;
    state.campTarget = null;
    state.activeCampFire = null;
    closeCookingUI();
    closeFireUI();
    opts.closeStash?.();
    if (crafting.isOpen() && !crafting.isBusy()) crafting.close();
  }

  function closeAllPopupsForce() {
    cancelEatingFood(state);
    state.atCamp = false;
    state.campTarget = null;
    state.activeCampFire = null;
    closeCookingUI();
    closeFireUI();
    opts.closeStash?.();
    crafting.close();
  }

  stashBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused) return;
    sfx.play("ui_click");
    closeCookingUI();
    closeFireUI();
    if (crafting.isOpen() && !crafting.isBusy()) crafting.close();
    opts.closeStatPopups();
    opts.hideMenuPop();
    opts.onToggleStash?.();
  };

  // Button wiring
  tradeBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused || cookSizzling || crafting.isBusy()) return;
    const nearTrader = distTo(state.hero, state.goblinTrader) < TRADER_INTERACT_DIST + 16;
    if (!nearTrader && state.mode !== "dev") return;
    const landscape = Boolean(campActionsEl.closest("main")?.classList.contains("landscape"));
    if (landscape && inventory.isOpen() && state.tradingWithGoblin) {
      sfx.play("ui_click");
      inventory.close();
      opts.onBagAndHudChanged();
      return;
    }
    closeCookingUI();
    closeFireUI();
    if (crafting.isOpen() && !crafting.isBusy()) crafting.close();
    opts.closeStatPopups();
    opts.hideMenuPop();
    const quip = sfx.playGoblinQuip();
    opts.showToast(STRINGS.camp.traderQuip(quip), 3.2, "./hud/goblin-trader.png");
    const near = nearestCampfireDist();
    const inCamp = Boolean(state.atCamp || (near.spot && near.dist < 110));
    state.tradingWithGoblin = true;
    inventory.setCanEquip(state.mode === "dev" || inCamp);
    inventory.setCanTrade(true);
    inventory.open();
    requestAnimationFrame(() => opts.syncSmartUI());
  };

  function openFireUI(chosenSpot?: FireSpot) {
    const spot = chosenSpot ?? nearestCampfireDist().spot;
    if (!spot || spot.burnRemaining > 0) return;
    cancelEatingFood(state);
    closeCookingUI();
    if (crafting.isOpen() && !crafting.isBusy()) crafting.close();
    opts.closeStatPopups();
    fireTargetSpot = spot;
    fireWoodChoice = 1;
    fireKindlingChoice = null;
    firePopOpen = true;
    firePopEl.hidden = false;
    opts.syncHudOffset();
    renderFireUI();
  }

  fireBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused || cookSizzling || crafting.isBusy()) return;
    sfx.play("ui_click");
    if (firePopOpen) {
      closeFireUI();
      return;
    }
    if (inventory.isOpen()) {
      inventory.close();
      opts.onBagAndHudChanged();
    }
    openFireUI();
  };

  fireCloseBtn.onclick = () => {
    sfx.play("ui_click");
    closeFireUI();
  };

  fireActBtn.onclick = () => {
    if (state.paused || state.hero.hp <= 0) return;
    const spot = fireTargetSpot;
    if (!spot || spot.burnRemaining > 0) {
      closeFireUI();
      return;
    }
    const woodHave = countWoodInBag();
    if (woodHave < fireWoodChoice) return;
    const kindlingMap = getKindlingCounts();
    let totalKindling = 0;
    for (const c of kindlingMap.values()) totalKindling += c;
    if (totalKindling < FIRE_KINDLING_REQ) return;

    state.bag.removeById("loot-firewood", fireWoodChoice);
    const burnOrder = Array.from(kindlingMap.keys()).sort((a, b) => {
      if (a === fireKindlingChoice) return -1;
      if (b === fireKindlingChoice) return 1;
      return (kindlingMap.get(a) ?? 0) - (kindlingMap.get(b) ?? 0) || a.localeCompare(b);
    });
    let remainingKindling = FIRE_KINDLING_REQ;
    for (const kId of burnOrder) {
      if (remainingKindling <= 0) break;
      remainingKindling -= state.bag.removeById(kId, remainingKindling);
    }

    lightCampfire(spot, fireWoodChoice);
    sfx.playFireLight();
    const fz = depth(spot.row);
    vfx.spawnBurst(spot.x, fz, new Color4(1, 0.72, 0.2, 1), 24, 16, new Color4(1, 0.35, 0.08, 1));
    opts.onBagAndHudChanged();
    inventory.refresh();
    closeFireUI();

    if (state.mode === "play" && !state.atCamp) {
      enterCampRest(true, spot);
    }
    opts.showToast(
      STRINGS.camp.litFire(fireWoodChoice, FIRE_KINDLING_REQ, formatBurnTime(spot.burnRemaining)),
      2.4,
      SPRITE_FIRE_ROARING
    );
  };

  equipBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused || cookSizzling || crafting.isBusy()) return;
    sfx.play("ui_click");
    const landscape = Boolean(campActionsEl.closest("main")?.classList.contains("landscape"));
    if (landscape && inventory.isOpen() && !state.tradingWithGoblin) {
      inventory.close();
      opts.onBagAndHudChanged();
      return;
    }
    closeFireUI();
    if (!cookSizzling) closeCookingUI();
    if (crafting.isOpen() && !crafting.isBusy()) crafting.close();
    opts.closeStatPopups();
    opts.hideMenuPop();
    const nearTrader = distTo(state.hero, state.goblinTrader) < TRADER_INTERACT_DIST;
    if (state.mode === "play" && !state.atCamp) enterCampRest(true);
    state.tradingWithGoblin = false;
    inventory.setCanEquip(true);
    inventory.setCanTrade(state.mode === "dev" || nearTrader);
    inventory.open();
    requestAnimationFrame(() => opts.syncSmartUI());
  };

  craftBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused || cookSizzling || crafting.isBusy()) return;
    sfx.play("ui_click");
    closeFireUI();
    if (!cookSizzling) closeCookingUI();
    opts.closeStatPopups();
    opts.hideMenuPop();
    if (inventory.isOpen()) {
      inventory.close();
      opts.onBagAndHudChanged();
    }
    if (crafting.isOpen()) {
      crafting.close();
    } else {
      cancelEatingFood(state);
      if (state.mode === "play" && !state.atCamp) enterCampRest(true);
      crafting.open();
    }
  };

  cookBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused || cookSizzling || crafting.isBusy()) return;
    const near = nearestCampfireDist();
    const fireSpot = state.activeCampFire ?? near.spot;
    if (!fireSpot || fireSpot.burnRemaining <= 0) {
      opts.showToast(STRINGS.camp.coldFireCook, 1.8, SPRITE_FIRE_COLD);
      return;
    }
    sfx.play("ui_click");
    closeFireUI();
    if (crafting.isOpen() && !crafting.isBusy()) crafting.close();
    opts.closeStatPopups();
    opts.hideMenuPop();
    if (inventory.isOpen()) {
      inventory.close();
      opts.onBagAndHudChanged();
    }
    if (cookOpen) {
      closeCookingUI();
    } else {
      cancelEatingFood(state);
      if (state.mode === "play" && !state.atCamp) {
        enterCampRest(true, fireSpot);
      }
      cookOpen = true;
      cookPopEl.hidden = false;
      opts.syncHudOffset();
      cookSizzling = false;
      cookPos = 0;
      cookCursorEl.style.left = "0%";
      cookResultEl.textContent = STRINGS.camp.cookPrompt;
      renderCookingUI();
    }
  };

  cookCloseBtn.onclick = () => {
    sfx.play("ui_click");
    closeCookingUI();
  };

  cookActBtn.onclick = () => {
    if (state.paused || state.hero.hp <= 0 || !cookSelectedId) return;
    if (!cookSizzling) {
      cookSizzling = true;
      cookPos = 0;
      const foodSpeedMult = LOOT[cookSelectedId]?.cookSpeedMult ?? 1;
      cookSpeed = (0.54 + Math.random() * 0.13) * foodSpeedMult;
      // Subtle dynamic per-attempt heat drift around this food's characteristic left/right sweet spot.
      cookJitter = (Math.random() * 2 - 1) * 0.032;
      syncCookGaugeZones(cookSelectedId);
      cookCursorEl.style.left = "0%";
      sfx.startCookSizzle();
      renderCookingUI();
    } else {
      resolveCookAttempt(cookPos);
    }
  };

  function tickCampAndCooking(dt: number, isRunOver: boolean, freezeFireBurn = false) {
    if (!state.paused && dt > 0) {
      if (state.mode === "play" && state.atCamp && state.activeCampFire && isCampContested(state.activeCampFire)) {
        leaveCampForAction();
      }
      const extinguished = freezeFireBurn ? [] : tickCampfires(dt);
      if (state.atCamp && state.activeCampFire && extinguished.includes(state.activeCampFire)) {
        closeCookingUI();
        if (firePopOpen) renderFireUI();
        opts.showToast(STRINGS.camp.burnedOut, 2.6, SPRITE_FIRE_COLD);
      }
    }
    if (!state.paused && state.hero.hp > 0 && !isRunOver) crafting.tick(dt);
    if (cookOpen && cookSizzling && !state.paused) {
      cookPos += dt * cookSpeed;
      if (cookPos >= 1) {
        resolveCookAttempt(1);
      } else {
        cookCursorEl.style.left = `${(cookPos * 100).toFixed(1)}%`;
      }
    }
  }

  function hasCampUiHold(invOpen: boolean): boolean {
    const near = nearestCampfireDist();
    return (
      cookOpen ||
      firePopOpen ||
      crafting.isOpen() ||
      state.tradingWithGoblin ||
      (invOpen && (isInsideCampZone(near.spot, state.hero.x, state.hero.z, 12) || near.dist < 130))
    );
  }

  function isCanMoveAtCamp(invOpen: boolean): boolean {
    return !invOpen && !cookOpen && !firePopOpen && !crafting.isOpen();
  }

  function isInColdCampMenu(campDist: number, invOpen: boolean): boolean {
    const near = nearestCampfireDist();
    const inZone = isInsideCampZone(near.spot, state.hero.x, state.hero.z, 12) || campDist < 130;
    return (
      inZone &&
      (cookOpen || firePopOpen || crafting.isOpen() || (invOpen && state.mode === "play"))
    );
  }

  function isAnyPopupBlockingSpacebar(): boolean {
    return cookOpen || firePopOpen || crafting.isOpen();
  }

  function handleEscapeKey(): boolean {
    if (opts.isStashOpen?.()) {
      opts.closeStash?.();
      return true;
    }
    if (firePopOpen) {
      closeFireUI();
      return true;
    }
    if (cookOpen) {
      closeCookingUI();
      return true;
    }
    if (crafting.isOpen()) {
      crafting.close();
      return true;
    }
    return false;
  }

  function handleCanvasTapDismiss(): boolean {
    if (opts.isStashOpen?.()) {
      opts.closeStash?.();
      return true;
    }
    if (firePopOpen) {
      closeFireUI();
      return true;
    }
    if (cookOpen) {
      if (!cookSizzling) closeCookingUI();
      return true;
    }
    if (crafting.isOpen()) {
      if (!crafting.isBusy()) crafting.close();
      return true;
    }
    return false;
  }

  let cachedChopPopEl: HTMLElement | null = null;
  let cachedMinePopEl: HTMLElement | null = null;
  let cachedPrayPopEl: HTMLElement | null = null;
  let cachedMmSetEl: HTMLElement | null = null;
  let cachedMmConfEl: HTMLElement | null = null;
  let cachedMenuPopEl: HTMLElement | null = null;

  function syncCampBar(
    campDist: number,
    nearestFireSpot: FireSpot | undefined,
    nearTrader: boolean,
    invOpen: boolean,
    hudChanged: (key: string, val: string | number | boolean) => boolean
  ) {
    const fireSpotForCamp = state.activeCampFire ?? nearestFireSpot;
    const campContested = state.mode === "play" && isCampContested(fireSpotForCamp);
    const campLit = Boolean(fireSpotForCamp && fireSpotForCamp.burnRemaining > 0);
    const inVisualCamp = isInsideCampZone(fireSpotForCamp, state.hero.x, state.hero.z, 0);
    const canCook = !campContested && campLit && hasRawMeatInBag();
    const canEquipNow = state.mode === "dev" || (!campContested && (state.atCamp || inVisualCamp || campDist < 126));
    inventory.setCanEquip(canEquipNow);
    inventory.setCanTrade(state.mode === "dev" || nearTrader);

    const chopPopEl = cachedChopPopEl ?? (cachedChopPopEl = document.getElementById("chop-pop"));
    const minePopEl = cachedMinePopEl ?? (cachedMinePopEl = document.getElementById("mine-pop"));
    const prayPopEl = cachedPrayPopEl ?? (cachedPrayPopEl = document.getElementById("pray-pop"));
    const mmSetEl = cachedMmSetEl ?? (cachedMmSetEl = document.getElementById("mm-settings-panel"));
    const mmConfEl = cachedMmConfEl ?? (cachedMmConfEl = document.getElementById("mm-confirm"));
    const menuPopEl = cachedMenuPopEl ?? (cachedMenuPopEl = document.getElementById("menu-pop"));
    const landscape = viewport.classList.contains("landscape");
    const stashOpen = Boolean(opts.isStashOpen?.());
    const nonCampBlocked =
      stashOpen ||
      Boolean(chopPopEl && !chopPopEl.hidden) ||
      Boolean(minePopEl && !minePopEl.hidden) ||
      Boolean(prayPopEl && !prayPopEl.hidden) ||
      Boolean(mmSetEl && !mmSetEl.hidden) ||
      Boolean(mmConfEl && !mmConfEl.hidden) ||
      (landscape && Boolean(menuPopEl && !menuPopEl.hidden));
    const craftOpen = (!landscape && crafting.isOpen()) || nonCampBlocked;
    const showWithBag = !invOpen || landscape;
    const panelBlock = !landscape && (firePopOpen || cookOpen);
    const lobby = viewport.classList.contains("in-main-menu");
    const landscapeLobbyHide = landscape && lobby;
    const campBase =
      !landscapeLobbyHide && state.hero.hp > 0 && showWithBag && !panelBlock && !craftOpen && !campContested
        ? inVisualCamp || state.atCamp
          ? !campLit
            ? "cold"
            : `lit:${canCook ? 1 : 0}`
          : "hide"
        : "hide";
    const showTradeBtn =
      !landscapeLobbyHide && state.hero.hp > 0 && showWithBag && !panelBlock && !craftOpen && nearTrader;
    const activeFlags = landscape
      ? `|a:${invOpen ? (state.tradingWithGoblin ? "T" : "E") : crafting.isOpen() ? "C" : firePopOpen ? "F" : cookOpen ? "K" : ""}`
      : "";
    const campState = `${campBase}|t:${showTradeBtn ? 1 : 0}|l:${lobby}|w:${landscape ? 1 : 0}${activeFlags}`;
    if (hudChanged("campUI", campState)) {
      tradeBtn.hidden = !showTradeBtn;
      // Trade opens Inventory with both Equip + Shop/Sell active, so Trade replaces Equip when Trader is present.
      // In landscape, Equip stays visible even when fire is cold or cookable food is ready so the 3-button camp row stays consistent.
      equipBtn.hidden =
        campBase === "hide" || showTradeBtn || (!landscape && (campBase === "cold" || canCook));
      craftBtn.hidden = campBase === "hide";
      stashBtn.hidden = landscape || campBase === "hide";

      if (campBase === "cold") {
        campActionsEl.hidden = false;
        cookBtn.hidden = true;
        fireBtn.hidden = false;
        fireBtnIcon.src = SPRITE_FIRE_ROARING;
        fireBtnLbl.textContent = "Light Fire";
      } else if (campBase.startsWith("lit:")) {
        campActionsEl.hidden = false;
        cookBtn.hidden = !canCook;
        fireBtn.hidden = true;
      } else {
        cookBtn.hidden = true;
        fireBtn.hidden = true;
        campActionsEl.hidden = !showTradeBtn;
      }
      equipBtn.classList.toggle("camp-active", landscape && invOpen && !state.tradingWithGoblin);
      tradeBtn.classList.toggle("camp-active", landscape && invOpen && state.tradingWithGoblin);
      craftBtn.classList.toggle("camp-active", landscape && crafting.isOpen());
      fireBtn.classList.toggle("camp-active", landscape && firePopOpen);
      cookBtn.classList.toggle("camp-active", landscape && cookOpen);
      opts.syncSmartUI();
    }

    const farOutsideCamp = !isInsideCampZone(fireSpotForCamp, state.hero.x, state.hero.z, 36) && campDist > 165;
    if (cookOpen && (!canCook || (campBase === "hide" && farOutsideCamp))) closeCookingUI();
    if (firePopOpen && farOutsideCamp) closeFireUI();
    if (stashOpen && !state.atCamp && farOutsideCamp) opts.closeStash?.();
    if (crafting.isOpen() && !state.atCamp && farOutsideCamp) crafting.close();
  }

  return {
    nearestCampfireDist,
    nearestLitCampfireDist,
    isInsideCampZone,
    findCampfireNear,
    isCampContested,
    openFireUI,
    enterCampRest,
    leaveCampForAction,
    closeNonBusyPopups,
    closeAllPopupsForce,
    tickCampAndCooking,
    hasCampUiHold,
    isCanMoveAtCamp,
    isInColdCampMenu,
    isAnyPopupBlockingSpacebar,
    handleEscapeKey,
    handleCanvasTapDismiss,
    syncCampBar,
    refreshCrafting: () => crafting.refresh(),
  };
}

export type CampSystem = ReturnType<typeof createCampSystem>;
