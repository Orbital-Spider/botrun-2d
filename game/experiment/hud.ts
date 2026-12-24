import { getQuality, qualityMult } from "./quality";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { sfx } from "./audio";
import type { BagInitEntry } from "./bag";
import { type CampSystem, FOOD_STAR_COLORS } from "./camp";
import { STRINGS, tm } from "./data/strings";
import {
  ARROW_DMG_BONUS,
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  ITEMS,
  LOOT,
  type LootDef,
  type WeaponAbility,
  getBowTiming,
  isBow,
} from "./equipment";
import { MAX_PROJECTILES, type ProjectileSystem } from "./projectile";
import { TRADER_INTERACT_DIST, type SpawnerSystem } from "./spawner";
import {
  BUFF_DEFS,
  type BuffId,
  FLASK_COST_TIERS,
  FLASK_POTENCY_TIERS,
  FOOD_EAT_DURATION_SEC,
  FOOD_REGEN_DURATION_SEC,
  type LootPickupMode,
  type RunState,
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
  applyBuff,
  cancelEatingFood,
  distTo,
  formatBuffCountdown,
  formatBuffDurLabel,
  formatExactBuffTime,
  getActiveBuff,
  getBestAvailableArrowId,
  getEatingProgress,
  getLiveHeroStats,
  getTotalArrowCount,
  goldShotCount,
  goldenPotionCost,
  goldenPotionRestore,
  handAbility,
  hasBuff,
  lanternBurnDurationPerLard,
  lanternLightRadius,
  recalcHeroCaps,
  spendStatPoint,
  startEatingFood,
} from "./state";
import {
  type ComputedStats,
  type CoreStatKey,
  effectiveCooldown,
  effectiveEpCost,
  getNextLevelExp,
} from "./stats";
import type { VfxSystem } from "./vfx";
import { createDevPerspPanel, getCamMode } from "./dev-persp";
import {
  MAP_MIN_ROW,
  camera,
  depth,
  getCreatureScaleInfo,
  getResolutionInfo,
  stepCreatureScale,
  stepDevZoom,
  toggleCreatureScaleScope,
} from "./world";

declare const __BOTRUN_DEV_SANDBOX__: boolean;
const FOG_MODES = ["Off", "Low", "Mid", "High"] as const;
const SOUND_ON_SVG = `<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
const SOUND_OFF_SVG = `<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;

const STAT_VFX_COLOR: Record<CoreStatKey, { hex: string; label: string; c4: Color4 }> = {
  power: { hex: "#ff594f", label: "PWR", c4: new Color4(1, 0.36, 0.3, 1) },
  speed: { hex: "#47a8ff", label: "SPD", c4: new Color4(0.32, 0.68, 1, 1) },
  energy: { hex: "#4ce664", label: "ENR", c4: new Color4(0.32, 0.92, 0.42, 1) },
  luck: { hex: "#ffd645", label: "LCK", c4: new Color4(1, 0.85, 0.28, 1) },
};

const BUFF_RENDER_ORDER: readonly BuffId[] = [
  "food_regen",
  "well_fed",
  "prayer_ward",
  "prayer_fortune",
  "prayer_zeal",
  "fish_fortune",
  "fish_carapace",
  "fish_quicksilver",
  "fish_nighteye",
  "fish_leviathan",
  "haste",
  "pwr",
  "invuln",
];

export interface HudInventoryAdapter {
  isOpen: () => boolean;
  toggle: () => void;
  close: () => void;
  refresh: () => void;
  getBagCapacity: () => number;
  setBagCapacity?: (cap: number) => void;
  setGold: (gold: number) => void;
  setCanEquip: (can: boolean) => void;
  setCanTrade: (can: boolean) => void;
  clearMarkedForSale?: () => void;
  setVitals: (v: { hp: number; maxHp: number; ep: number; maxEp: number; xp: number; xpNeed: number }) => void;
}

export function createHudSystem(state: RunState, vfx: VfxSystem) {
  const viewport = document.querySelector("main")!;
  const hudLowerEl = document.querySelector<HTMLElement>("#hud-lower");
  const pauseBtn = document.querySelector<HTMLButtonElement>("#pause-btn")!;
  const pauseLbl = pauseBtn.querySelector<HTMLElement>("[data-pause-lbl]")!;
  const autoRunBtn = document.querySelector<HTMLButtonElement>("#autorun-btn")!;
  const autoRunLbl = autoRunBtn.querySelector<HTMLElement>("[data-autorun-lbl]")!;
  const pauseBanner = document.querySelector<HTMLButtonElement>("#pause-banner")!;
  const menuBtn = document.querySelector<HTMLButtonElement>("#menu-btn")!;
  const menuPop = document.querySelector<HTMLElement>("#menu-pop")!;
  const modeBtn = document.querySelector<HTMLButtonElement>("#mode")!;
  const devSeedBtn = document.querySelector<HTMLButtonElement>("#dev-seed")!;
  const devBiomeBtn = document.querySelector<HTMLButtonElement>("#dev-biome")!;
  const devZoomRow = document.querySelector<HTMLElement>("#dev-zoom-row")!;
  const devZoomOutBtn = document.querySelector<HTMLButtonElement>("#dev-zoom-out")!;
  const devZoomLblBtn = document.querySelector<HTMLButtonElement>("#dev-zoom-lbl")!;
  const devZoomInBtn = document.querySelector<HTMLButtonElement>("#dev-zoom-in")!;
  const devCScaleRow = document.querySelector<HTMLElement>("#dev-cscale-row")!;
  const devCScaleDownBtn = document.querySelector<HTMLButtonElement>("#dev-cscale-down")!;
  const devCScaleLblBtn = document.querySelector<HTMLButtonElement>("#dev-cscale-lbl")!;
  const devCScaleUpBtn = document.querySelector<HTMLButtonElement>("#dev-cscale-up")!;
  const devCScaleSub = document.querySelector<HTMLElement>("#dev-cscale-sub")!;
  const devCScaleScopeBtn = document.querySelector<HTMLButtonElement>("#dev-cscale-scope")!;
  const devViewPinBtn = document.querySelector<HTMLButtonElement>("#dev-view-pin")!;
  const devViewHud = document.querySelector<HTMLElement>("#dev-view-hud")!;
  const dvhZoomOutBtn = document.querySelector<HTMLButtonElement>("#dvh-zoom-out")!;
  const dvhZoomLblBtn = document.querySelector<HTMLButtonElement>("#dvh-zoom-lbl")!;
  const dvhZoomInBtn = document.querySelector<HTMLButtonElement>("#dvh-zoom-in")!;
  const dvhCScaleDownBtn = document.querySelector<HTMLButtonElement>("#dvh-cscale-down")!;
  const dvhCScaleLblBtn = document.querySelector<HTMLButtonElement>("#dvh-cscale-lbl")!;
  const dvhCScaleUpBtn = document.querySelector<HTMLButtonElement>("#dvh-cscale-up")!;
  const dvhCScaleScopeBtn = document.querySelector<HTMLButtonElement>("#dvh-cscale-scope")!;
  const dvhCloseBtn = document.querySelector<HTMLButtonElement>("#dvh-close")!;
  const devGearBtn = document.querySelector<HTMLButtonElement>("#dev-gear")!;
  const devHordeBtn = document.querySelector<HTMLButtonElement>("#dev-horde")!;
  const devBulletsBtn = document.querySelector<HTMLButtonElement>("#dev-bullets")!;
  const tunerBtn = document.querySelector<HTMLButtonElement>("#dev-persp")!;
  const devPerspPanel = createDevPerspPanel(tunerBtn, document.querySelector<HTMLButtonElement>("#cam-mode")!, viewport);
  const lootPickupBtn = document.querySelector<HTMLButtonElement>("#loot-pickup-mode")!;
  const spSideBtn = document.querySelector<HTMLButtonElement>("#sp-side-mode")!;
  const fogBtn = document.querySelector<HTMLButtonElement>("#fog")!;
  const muteBtn = document.querySelector<HTMLButtonElement>("#mute")!;
  const muteTopBtn = document.querySelector<HTMLButtonElement>("#mute-top")!;
  const muteTopLbl = muteTopBtn.querySelector<HTMLElement>("[data-mute-lbl]")!;
  const muteTopGlyph = muteTopBtn.querySelector<HTMLElement>(".m-glyph")!;
  const fpsEl = document.querySelector<HTMLElement>("#fps-readout")!;

  const campActionsEl = document.querySelector<HTMLElement>("#camp-actions")!;
  const campRowBottomEl = campActionsEl.querySelector<HTMLElement>(".camp-row-bottom");
  const equipBtn = document.querySelector<HTMLButtonElement>("#equip-btn")!;
  const cookBtn = document.querySelector<HTMLButtonElement>("#cook-btn")!;
  const craftBtn = document.querySelector<HTMLButtonElement>("#craft-btn")!;
  const stashBtn = document.querySelector<HTMLButtonElement>("#stash-btn")!;
  const stashOverflow = document.querySelector<HTMLElement>("#camp-stash-overflow")!;
  const stashExtra = document.querySelector<HTMLElement>("#camp-stash-extra")!;
  const fireBtn = document.querySelector<HTMLButtonElement>("#fire-btn")!;
  const tradeBtn = document.querySelector<HTMLButtonElement>("#trade-btn")!;
  const menuMainBtn = document.querySelector<HTMLButtonElement>("#menu-main")!;
  const PARRY_RING_CIRC = 2 * Math.PI * 28; // r=28 => 175.93
  const parryQteBtn = document.querySelector<HTMLButtonElement>("#parry-qte-btn")!;
  const parryQteArcEl = parryQteBtn.querySelector<SVGCircleElement>("[data-pq-arc]")!;
  const charFrameEl = document.querySelector<HTMLElement>("#char-frame");
  const mmDockEl = document.querySelector<HTMLElement>("#main-menu .mm-dock");
  const firePopEl = document.querySelector<HTMLElement>("#fire-pop")!;
  const cookPopEl = document.querySelector<HTMLElement>("#cook-pop")!;

  const foodDrinkRowEl = document.querySelector<HTMLElement>("#food-drink-row")!;
  const foodBtn = document.querySelector<HTMLButtonElement>("#btn-food")!;
  const foodEatFillEl = foodBtn.querySelector<HTMLElement>("[data-food-eat-fill]")!;
  const foodIconEl = foodBtn.querySelector<HTMLImageElement>("[data-food-icon]")!;
  const foodEmptyEl = foodBtn.querySelector<HTMLElement>("[data-food-empty]")!;
  const foodStarEl = foodBtn.querySelector<HTMLElement>("[data-food-star]")!;
  const foodCntEl = foodBtn.querySelector<HTMLElement>("[data-food-cnt]")!;
  const drinkBtn = document.querySelector<HTMLButtonElement>("#btn-drink")!;
  const drinkIconEl = drinkBtn.querySelector<HTMLImageElement>("[data-drink-icon]")!;
  const drinkEmptyEl = drinkBtn.querySelector<HTMLElement>("[data-drink-empty]")!;
  const drinkCntEl = drinkBtn.querySelector<HTMLElement>("[data-drink-cnt]")!;

  const statusBarEl = document.querySelector<HTMLElement>("#status-bar")!;
  const buffInfoPop = document.querySelector<HTMLElement>("#buff-info-pop")!;
  const hudInfoPop = document.querySelector<HTMLElement>("#hud-info-pop")!;
  const crossroadsEl = document.querySelector<HTMLElement>("#crossroads-ui")!;
  const crossroadsBtns = {
    left: crossroadsEl.querySelector<HTMLButtonElement>('[data-xr-lane="left"]')!,
    main: crossroadsEl.querySelector<HTMLButtonElement>('[data-xr-lane="main"]')!,
    right: crossroadsEl.querySelector<HTMLButtonElement>('[data-xr-lane="right"]')!,
  };
  let crossroadPickCb: ((lane: "left" | "main" | "right") => void) | null = null;
  let rerollSeedCb: (() => void) | null = null;
  let devBiomeStepCb: (() => string) | null = null;
  let devResChangedCb: (() => void) | null = null;
  let devViewHudPinned = false;
  let botTuner: ReturnType<typeof import("./dev-bots/preview").createBotTuner> | undefined;
  const botButton = document.createElement("button");
  // Use Vite's flag directly so public builds omit the six preview atlases.
  if (typeof __BOTRUN_DEV_SANDBOX__ !== "undefined" && __BOTRUN_DEV_SANDBOX__) {
    botButton.id = "dev-bot-variants";
    botButton.type = "button";
    botButton.textContent = "Bot variants";
    botButton.hidden = state.mode !== "dev";
    modeBtn.after(botButton);
    botButton.onclick = async () => {
      botButton.disabled = true;
      try {
        const { createBotTuner } = await import("./dev-bots/preview");
        if (state.mode !== "dev") return;
        botTuner ??= createBotTuner(state, viewport, showToast, () => devResChangedCb?.());
        devViewHudPinned = false;
        syncDevScaleUI();
        hideMenuPop();
        botTuner.open();
      } catch {
        showToast("Couldn't load Bot variants. Try again.");
      } finally {
        botButton.disabled = false;
      }
    };
  }

  function syncDevScaleUI() {
    const res = getResolutionInfo();
    botTuner?.syncResolution(res);
    const cs = getCreatureScaleInfo();
    const ratioTxt = cs.scaleFactor === 1 ? "1×" : `${cs.scaleFactor.toFixed(2).replace(/\.?0+$/, "")}×`;
    const locked = getCamMode() !== "classic";
    devZoomLblBtn.textContent = locked ? "Zoom locked in 3D" : `Zoom: ${res.scale}px · ${res.artWidth}×${res.artHeight}`;
    devZoomOutBtn.disabled = locked || res.scale <= res.minDevScale;
    devZoomInBtn.disabled = locked || res.scale >= res.maxDevScale;
    devZoomLblBtn.disabled = dvhZoomLblBtn.disabled = locked;

    devCScaleLblBtn.textContent = `Creatures: ${cs.creatureTexelPx}px (${ratioTxt})`;
    devCScaleLblBtn.classList.toggle("active", cs.offsetPx !== 0);
    devCScaleDownBtn.disabled = cs.creatureTexelPx <= cs.minTexelPx;
    devCScaleUpBtn.disabled = cs.creatureTexelPx >= cs.maxTexelPx;

    const scopeShort = cs.scope === "all" ? "All" : "Mobs";
    devCScaleScopeBtn.textContent = `Scope: ${scopeShort}`;
    devCScaleScopeBtn.classList.toggle("active", cs.scope === "mobs");
    devViewPinBtn.textContent = devViewHudPinned ? "Unpin HUD" : "Pin Tuner";
    devViewPinBtn.classList.toggle("active", devViewHudPinned);

    dvhZoomLblBtn.textContent = `Z ${res.scale}px`;
    dvhZoomOutBtn.disabled = devZoomOutBtn.disabled;
    dvhZoomInBtn.disabled = devZoomInBtn.disabled;
    dvhCScaleLblBtn.textContent = `C ${cs.creatureTexelPx}px`;
    dvhCScaleDownBtn.disabled = devCScaleDownBtn.disabled;
    dvhCScaleUpBtn.disabled = devCScaleUpBtn.disabled;
    dvhCScaleScopeBtn.textContent = scopeShort;
    devViewHud.hidden = state.mode !== "dev" || !devViewHudPinned;
  }

  function applyDevZoomDelta(delta: -1 | 0 | 1) {
    sfx.play("ui_click", 0.75);
    const info = stepDevZoom(delta);
    devResChangedCb?.();
    syncDevScaleUI();
    showToast(`Zoom ${info.scale}px/art (${info.artWidth}×${info.artHeight})`, 1.4);
  }

  function applyDevCreatureScaleDelta(delta: -1 | 0 | 1) {
    sfx.play("ui_click", 0.75);
    const cs = stepCreatureScale(delta);
    devResChangedCb?.();
    syncDevScaleUI();
    const ratioTxt = cs.scaleFactor === 1 ? "1×" : `${cs.scaleFactor.toFixed(2).replace(/\.?0+$/, "")}×`;
    showToast(`Creatures ${cs.creatureTexelPx}px/texel (${ratioTxt} · ${cs.scope === "all" ? "All" : "Mobs"})`, 1.5);
  }

  function applyDevCreatureScopeToggle() {
    sfx.play("ui_click", 0.75);
    const cs = toggleCreatureScaleScope();
    syncDevScaleUI();
    showToast(`Scale Scope: ${cs.scope === "all" ? "All Actors" : "Mobs Only"}`, 1.4);
  }

  devZoomOutBtn.addEventListener("click", () => applyDevZoomDelta(-1));
  devZoomLblBtn.addEventListener("click", () => applyDevZoomDelta(0));
  devZoomInBtn.addEventListener("click", () => applyDevZoomDelta(1));
  devCScaleDownBtn.addEventListener("click", () => applyDevCreatureScaleDelta(-1));
  devCScaleLblBtn.addEventListener("click", () => applyDevCreatureScaleDelta(0));
  devCScaleUpBtn.addEventListener("click", () => applyDevCreatureScaleDelta(1));
  devCScaleScopeBtn.addEventListener("click", applyDevCreatureScopeToggle);
  devViewPinBtn.addEventListener("click", () => {
    sfx.play("ui_click", 0.75);
    devViewHudPinned = !devViewHudPinned;
    if (devViewHudPinned) menuPop.hidden = true;
    syncDevScaleUI();
  });

  devViewHud.addEventListener("pointerdown", e => e.stopPropagation());
  devViewHud.addEventListener("click", e => e.stopPropagation());
  dvhZoomOutBtn.addEventListener("click", () => applyDevZoomDelta(-1));
  dvhZoomLblBtn.addEventListener("click", () => applyDevZoomDelta(0));
  dvhZoomInBtn.addEventListener("click", () => applyDevZoomDelta(1));
  dvhCScaleDownBtn.addEventListener("click", () => applyDevCreatureScaleDelta(-1));
  dvhCScaleLblBtn.addEventListener("click", () => applyDevCreatureScaleDelta(0));
  dvhCScaleUpBtn.addEventListener("click", () => applyDevCreatureScaleDelta(1));
  dvhCScaleScopeBtn.addEventListener("click", applyDevCreatureScopeToggle);
  dvhCloseBtn.addEventListener("click", () => {
    sfx.play("ui_click", 0.75);
    devViewHudPinned = false;
    syncDevScaleUI();
  });

  const CROSSROAD_KIND_ICONS: Record<"main" | "safe" | "elite" | "mystery", string> = {
    main: "./hud/stat-c-move.png",
    safe: "./meadow/woodland/cf68a6a9-b59d-4559-a5da-219afad286e7.png",
    elite: "./hud/xr-skull.png",
    mystery: "./hud/stat-c-rare.png",
  };

  const locRevealEl = document.querySelector<HTMLElement>("#location-reveal")!;
  const locRevealTitleEl = document.querySelector<HTMLElement>("#location-reveal-title")!;
  let locRevealTimer = 0;

  function hideLocationReveal() {
    if (locRevealTimer) {
      window.clearTimeout(locRevealTimer);
      locRevealTimer = 0;
    }
    locRevealEl.classList.remove("active", "kind-main", "kind-safe", "kind-elite", "kind-mystery");
    locRevealEl.hidden = true;
  }

  function triggerLocationReveal(title: string, kind: "main" | "safe" | "elite" | "mystery") {
    hideLocationReveal();
    locRevealTitleEl.textContent = title.toUpperCase();
    locRevealEl.classList.add(`kind-${kind}`);
    locRevealEl.hidden = false;
    // Force reflow so rapid consecutive reveals restart the CSS keyframe cleanly.
    void locRevealEl.offsetWidth;
    locRevealEl.classList.add("active");
    locRevealTimer = window.setTimeout(() => {
      locRevealTimer = 0;
      locRevealEl.classList.remove("active");
      locRevealEl.hidden = true;
    }, 5450);
  }

  for (const lane of ["left", "main", "right"] as const) {
    crossroadsBtns[lane].addEventListener("click", e => {
      e.stopPropagation();
      if (state.hero.hp <= 0 || state.paused) return;
      sfx.play("ui_click", 0.8);
      crossroadPickCb?.(lane);
    });
  }
  devSeedBtn.addEventListener("click", () => {
    sfx.play("ui_click", 0.8);
    menuPop.hidden = true;
    rerollSeedCb?.();
  });
  devBiomeBtn.addEventListener("click", () => {
    sfx.play("ui_click", 0.8);
    const label = devBiomeStepCb?.();
    if (label) devBiomeBtn.textContent = label;
    menuPop.hidden = true;
  });

  function bindCrossroadPick(onPick: (lane: "left" | "main" | "right") => void) {
    crossroadPickCb = onPick;
  }

  function bindDevSeedReroll(onReroll: () => void) {
    rerollSeedCb = onReroll;
  }

  function bindDevBiomeStep(onStep: () => string) {
    devBiomeStepCb = onStep;
  }

  function bindDevResChanged(onChanged: () => void) {
    devResChangedCb = onChanged;
  }

  function syncCrossroadsUI(opts: {
    visible: boolean;
    selectedLane: "left" | "main" | "right";
    options?: readonly {
      lane: "left" | "main" | "right";
      kind: "main" | "safe" | "elite" | "mystery";
      label: string;
    }[];
  }) {
    const show = Boolean(
      opts.visible &&
        opts.options &&
        opts.options.length >= 2 &&
        state.hero.hp > 0 &&
        runOverEl.hidden &&
        !invRef?.isOpen() &&
        statsSheetEl.hidden &&
        spChoiceEl.hidden
    );
    if (!show || !opts.options) {
      if (hudChanged("xrVis", false)) crossroadsEl.hidden = true;
      return;
    }
    if (hudChanged("xrVis", true)) crossroadsEl.hidden = false;
    const sig = `${opts.selectedLane}|${opts.options.map(o => `${o.lane}:${o.kind}:${o.label}`).join("|")}`;
    if (!hudChanged("xrSig", sig)) return;

    const byLane = new Map(opts.options.map(o => [o.lane, o] as const));
    for (const lane of ["left", "main", "right"] as const) {
      const btn = crossroadsBtns[lane];
      const opt = byLane.get(lane);
      if (!opt) {
        btn.hidden = true;
        continue;
      }
      btn.hidden = false;
      const icoEl = btn.querySelector<HTMLImageElement>(".xr-ico")!;
      const dirEl = btn.querySelector<HTMLElement>(".xr-dir")!;
      const titleEl = btn.querySelector<HTMLElement>("b")!;
      const isSel = opt.lane === opts.selectedLane;
      btn.className = `xr-btn kind-${opt.kind}${isSel ? " sel" : ""}`;
      icoEl.src = CROSSROAD_KIND_ICONS[opt.kind];
      dirEl.textContent =
        opt.lane === "left"
          ? "◀ LEFT"
          : opt.lane === "right"
            ? "RIGHT ▶"
            : "▲ STRAIGHT";
      titleEl.textContent = opt.label;
    }
  }
  const goldPillEl = document.querySelector<HTMLElement>("#gold")!;
  const gracePillEl = document.querySelector<HTMLElement>(".grace-pill")!;
  const runDistEl = document.querySelector<HTMLElement>("#run-dist")!;

  const goldShotBtn = document.querySelector<HTMLButtonElement>("#btn-goldshot")!;
  const gsIconEl = goldShotBtn.querySelector<HTMLImageElement>("[data-gs-icon]")!;
  const gsCostEl = goldShotBtn.querySelector<HTMLElement>("[data-gs-cost]")!;
  const lanternBtn = document.querySelector<HTMLButtonElement>("#btn-lantern")!;
  const lanternIconEl = lanternBtn.querySelector<HTMLImageElement>("[data-lantern-icon]")!;
  const lanternCntEl = lanternBtn.querySelector<HTMLElement>("[data-lantern-cnt]")!;
  const potionBtn = document.querySelector<HTMLButtonElement>("#btn-potion")!;
  const potIconEl = potionBtn.querySelector<HTMLImageElement>("[data-pot-icon]")!;
  const potCostEl = potionBtn.querySelector<HTMLElement>("[data-pot-cost]")!;
  const potCdEl = potionBtn.querySelector<HTMLElement>("[data-pot-cd]")!;
  const w1Btn = document.querySelector<HTMLButtonElement>("#btn-w1")!;
  const w1IconEl = w1Btn.querySelector<HTMLImageElement>("[data-w1-icon]")!;
  const w1CdEl = w1Btn.querySelector<HTMLElement>("[data-w1-cd]")!;
  const w2Btn = document.querySelector<HTMLButtonElement>("#btn-w2")!;
  const w2IconEl = w2Btn.querySelector<HTMLImageElement>("[data-w2-icon]")!;
  const w2StarEl = w2Btn.querySelector<HTMLElement>("[data-w2-star]")!;
  const w2CntEl = w2Btn.querySelector<HTMLElement>("[data-w2-cnt]")!;
  const w2CdEl = w2Btn.querySelector<HTMLElement>("[data-w2-cd]")!;
  const rescueBtn = document.querySelector<HTMLButtonElement>("#btn-rescue")!;
  const rescueIconEl = rescueBtn.querySelector<HTMLImageElement>("[data-rescue-icon]")!;
  const rescueCdEl = rescueBtn.querySelector<HTMLElement>("[data-rescue-cd]")!;

  const unlockPopWrap = document.querySelector<HTMLElement>("#unlock-pop-wrap")!;
  const unlockPopEl = document.querySelector<HTMLElement>("#unlock-pop")!;
  const unlockIcoEl = document.querySelector<HTMLImageElement>("#unlock-ico")!;
  const unlockTitleEl = document.querySelector<HTMLElement>("#unlock-title")!;
  const unlockBodyEl = document.querySelector<HTMLElement>("#unlock-body")!;
  const unlockHintEl = document.querySelector<HTMLElement>("#unlock-hint")!;
  const unlockOkBtn = document.querySelector<HTMLButtonElement>("#unlock-ok")!;

  const w1BarEl = document.querySelector<HTMLElement>("#w1-bar")!;
  const w1BarFillEl = document.querySelector<HTMLElement>("#w1-bar i")!;
  const w1BarNameEl = document.querySelector<HTMLElement>("#w1-bar span")!;
  const w2BarEl = document.querySelector<HTMLElement>("#w2-bar")!;
  const w2BarFillEl = document.querySelector<HTMLElement>("#w2-bar i")!;
  const w2BarNameEl = document.querySelector<HTMLElement>("#w2-bar span")!;
  const graceCountEl = document.querySelector<HTMLElement>("#grace-count")!;
  const lvlBoxBtn = document.querySelector<HTMLButtonElement>("#lvl-box")!;
  const lvlNumEl = document.querySelector<HTMLElement>("#lvl-num")!;
  const lvlSpPlusEl = document.querySelector<HTMLElement>("#lvl-sp-plus")!;
  const spChoiceEl = document.querySelector<HTMLElement>("#sp-choice-ui")!;
  const spChoiceTitleEl = document.querySelector<HTMLElement>("#sp-choice-title")!;
  const spChoiceLeftEl = document.querySelector<HTMLElement>("#sp-choice-left")!;
  const spChoiceBtns = Array.from(spChoiceEl.querySelectorAll<HTMLButtonElement>("[data-sp-pick]"));
  const statsSheetEl = document.querySelector<HTMLElement>("#stats-sheet")!;
  const stCloseBtn = document.querySelector<HTMLButtonElement>("#st-close")!;
  const stEl = {
    lvl: document.querySelector<HTMLElement>("#st-lvl")!,
    expTxt: document.querySelector<HTMLElement>("#st-exp-txt")!,
    expFill: document.querySelector<HTMLElement>("#st-exp-fill")!,
    acc: document.querySelector<HTMLElement>("#st-acc")!,
    ccCh: document.querySelector<HTMLElement>("#st-cc-ch")!,
    atkEp: document.querySelector<HTMLElement>("#st-atk-ep")!,
    pwr: document.querySelector<HTMLElement>("#st-pwr")!,
    dmgAmp: document.querySelector<HTMLElement>("#st-dmg-amp")!,
    crit: document.querySelector<HTMLElement>("#st-crit")!,
    epMult: document.querySelector<HTMLElement>("#st-ep-mult")!,
    pierce: document.querySelector<HTMLElement>("#st-pierce")!,
    ccDur: document.querySelector<HTMLElement>("#st-cc-dur")!,
    efctCh: document.querySelector<HTMLElement>("#st-efct-ch")!,
    ccBrk: document.querySelector<HTMLElement>("#st-cc-brk")!,
    spd: document.querySelector<HTMLElement>("#st-spd")!,
    move: document.querySelector<HTMLElement>("#st-move")!,
    aspd: document.querySelector<HTMLElement>("#st-aspd")!,
    castSpd: document.querySelector<HTMLElement>("#st-cast-spd")!,
    blk: document.querySelector<HTMLElement>("#st-blk")!,
    ddg: document.querySelector<HTMLElement>("#st-ddg")!,
    enr: document.querySelector<HTMLElement>("#st-enr")!,
    maxhp: document.querySelector<HTMLElement>("#st-maxhp")!,
    hpreg: document.querySelector<HTMLElement>("#st-hpreg")!,
    maxep: document.querySelector<HTMLElement>("#st-maxep")!,
    epreg: document.querySelector<HTMLElement>("#st-epreg")!,
    efctDur: document.querySelector<HTMLElement>("#st-efct-dur")!,
    abilReg: document.querySelector<HTMLElement>("#st-abil-reg")!,
    lck: document.querySelector<HTMLElement>("#st-lck")!,
    drop: document.querySelector<HTMLElement>("#st-drop")!,
    rare: document.querySelector<HTMLElement>("#st-rare")!,
    lckCrit: document.querySelector<HTMLElement>("#st-lck-crit")!,
    lckDdg: document.querySelector<HTMLElement>("#st-lck-ddg")!,
    lckProc: document.querySelector<HTMLElement>("#st-lck-proc")!,
    baseAtk: document.querySelector<HTMLElement>("#st-base-atk")!,
    critDmg: document.querySelector<HTMLElement>("#st-crit-dmg")!,
    parry: document.querySelector<HTMLElement>("#st-parry")!,
    blkRed: document.querySelector<HTMLElement>("#st-blk-red")!,
  };

  const hpBarEl = document.querySelector<HTMLElement>("#hp-bar")!;
  const hpFill = document.querySelector<HTMLElement>("#hp-bar i")!;
  const hpText = document.querySelector<HTMLElement>("#hp-bar span")!;
  const epBarEl = document.querySelector<HTMLElement>("#ep-bar")!;
  const epFill = document.querySelector<HTMLElement>("#ep-bar i")!;
  const epText = document.querySelector<HTMLElement>("#ep-bar span")!;
  const xpBarEl = document.querySelector<HTMLElement>("#xp-bar")!;
  const xpFill = document.querySelector<HTMLElement>("#xp-bar i")!;
  const goldTextEl = document.querySelector<HTMLElement>("#gold b")!;
  const bagBtn = document.querySelector<HTMLButtonElement>("#bag")!;
  const bagCountEl = document.querySelector<HTMLElement>("#bag-count")!;
  const runOverEl = document.querySelector<HTMLElement>("#run-over")!;
  const runSummaryEl = runOverEl.querySelector<HTMLElement>("[data-summary]")!;
  const runStashNoteEl = runOverEl.querySelector<HTMLElement>("[data-stash-note]")!;
  const newBotBtn = document.querySelector<HTMLButtonElement>("#new-bot")!;
  const runOverMenuBtn = document.querySelector<HTMLButtonElement>("#run-over-menu")!;
  const output = document.querySelector("output")!;
  const toastIcoEl = output.querySelector<HTMLImageElement>(".toast-ico")!;
  const toastStripEl = output.querySelector<HTMLElement>(".loot-strip")!;
  const toastTxtEl = output.querySelector<HTMLElement>(".toast-txt")!;
  const gatherLayerEl = document.querySelector<HTMLElement>("#gather-layer")!;
  const GATHER_POP_CIRC = 125.66;
  const GATHER_POP_POOL_SIZE = 4;

  interface GatherPopEntry {
    chunkId: number;
    localNodeIdx: number;
    screenX: number;
    screenY: number;
    iconUrl: string;
    opacity: number;
    active: boolean;
    channeling: boolean;
    progress: number;
    colorHex: string;
    title: string;
  }

  let gatherTapCallback: ((chunkId: number, localNodeIdx: number) => void) | null = null;

  const gatherPopPool = Array.from({ length: GATHER_POP_POOL_SIZE }, () => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gather-pop";
    btn.hidden = true;
    btn.innerHTML = `
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle class="gp-track" cx="22" cy="22" r="20"></circle>
        <circle class="gp-fill" cx="22" cy="22" r="20"></circle>
      </svg>
      <img src="" alt="" draggable="false">
    `;
    const fillEl = btn.querySelector<SVGCircleElement>(".gp-fill")!;
    const imgEl = btn.querySelector<HTMLImageElement>("img")!;
    imgEl.draggable = false;

    const suppressNativeDragSelect = (e: Event) => {
      e.preventDefault();
    };
    btn.addEventListener("dragstart", suppressNativeDragSelect);
    btn.addEventListener("selectstart", suppressNativeDragSelect);
    btn.addEventListener("contextmenu", suppressNativeDragSelect);
    btn.addEventListener("mousedown", suppressNativeDragSelect);

    btn.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const cid = Number(btn.dataset.chunkId);
      const lidx = Number(btn.dataset.localIdx);
      if (!Number.isFinite(cid) || !Number.isFinite(lidx)) return;
      gatherTapCallback?.(cid, lidx);
    });

    gatherLayerEl.appendChild(btn);
    return {
      btn,
      fillEl,
      imgEl,
      chunkId: -1,
      localIdx: -1,
      tx: -9999,
      ty: -9999,
      op: "",
      col: "",
      title: "",
      icon: "",
      active: false,
      channeling: false,
      dash: "",
    };
  });

  function bindGatherPopTap(onTap: (chunkId: number, localNodeIdx: number) => void) {
    gatherTapCallback = onTap;
  }

  function syncGatherPops(entries: readonly GatherPopEntry[]) {
    for (let i = 0; i < gatherPopPool.length; i++) {
      const slot = gatherPopPool[i];
      const entry = entries[i];
      if (!entry) {
        if (!slot.btn.hidden) {
          slot.btn.hidden = true;
          if (slot.active || slot.channeling) {
            slot.btn.classList.remove("active", "channeling");
            slot.active = false;
            slot.channeling = false;
          }
          slot.tx = -9999;
          slot.ty = -9999;
        }
        continue;
      }
      if (slot.btn.hidden) slot.btn.hidden = false;
      if (slot.chunkId !== entry.chunkId) {
        slot.chunkId = entry.chunkId;
        slot.btn.dataset.chunkId = String(entry.chunkId);
      }
      if (slot.localIdx !== entry.localNodeIdx) {
        slot.localIdx = entry.localNodeIdx;
        slot.btn.dataset.localIdx = String(entry.localNodeIdx);
      }
      const rx = Math.round(entry.screenX);
      const ry = Math.round(entry.screenY);
      if (slot.tx !== rx || slot.ty !== ry || slot.active !== entry.active) {
        slot.tx = rx;
        slot.ty = ry;
        const scale = entry.active ? " scale(1.14)" : "";
        slot.btn.style.transform = `translate3d(${rx}px,${ry}px,0) translate(-50%,-50%)${scale}`;
      }
      // Quantize opacity to 0.04 steps so distance fade doesn't dirty DOM styles on sub-pixel movement
      const qOp = (Math.round(entry.opacity * 25) / 25).toFixed(2);
      if (slot.op !== qOp) {
        slot.op = qOp;
        slot.btn.style.opacity = qOp;
      }
      if (slot.title !== entry.title) {
        slot.title = entry.title;
        slot.btn.title = entry.title;
      }
      if (slot.col !== entry.colorHex) {
        slot.col = entry.colorHex;
        slot.btn.style.setProperty("--gp-col", entry.colorHex);
      }
      if (slot.active !== entry.active) {
        slot.active = entry.active;
        slot.btn.classList.toggle("active", entry.active);
      }
      if (slot.channeling !== entry.channeling) {
        slot.channeling = entry.channeling;
        slot.btn.classList.toggle("channeling", entry.channeling);
      }
      if (slot.icon !== entry.iconUrl) {
        slot.icon = entry.iconUrl;
        slot.imgEl.src = entry.iconUrl;
      }
      if (entry.channeling) {
        const p = Math.max(0, Math.min(1, entry.progress));
        const nextDash = (GATHER_POP_CIRC * (1 - p)).toFixed(1);
        if (slot.dash !== nextDash) {
          slot.dash = nextDash;
          slot.fillEl.style.strokeDashoffset = nextDash;
        }
      }
    }
  }

  let invRef: HudInventoryAdapter | null = null;
  let campRef: CampSystem | null = null;
  let spawnerRef: SpawnerSystem | null = null;
  let projectilesRef: ProjectileSystem | null = null;

  const LOOT_STORAGE_KEY = "botrun.lootPickup.v1";
  const LOOT_PICKUP_ORDER: readonly LootPickupMode[] = ["both", "swipe", "tap"];
  const LOOT_PICKUP_LABEL: Record<LootPickupMode, string> = {
    both: "Both",
    swipe: "Swipe",
    tap: "Tap",
  };
  try {
    const savedLoot = window.localStorage.getItem(LOOT_STORAGE_KEY) as LootPickupMode | null;
    if (savedLoot && LOOT_PICKUP_ORDER.includes(savedLoot)) state.lootPickupMode = savedLoot;
  } catch { /* ignore */ }
  lootPickupBtn.textContent = `Loot: ${LOOT_PICKUP_LABEL[state.lootPickupMode]}`;
  lootPickupBtn.onclick = () => {
    const idx = LOOT_PICKUP_ORDER.indexOf(state.lootPickupMode);
    const next = LOOT_PICKUP_ORDER[(idx + 1) % LOOT_PICKUP_ORDER.length];
    state.lootPickupMode = next;
    try { window.localStorage.setItem(LOOT_STORAGE_KEY, next); } catch { /* ignore */ }
    const lbl = LOOT_PICKUP_LABEL[next];
    lootPickupBtn.textContent = `Loot: ${lbl}`;
    sfx.play("ui_click");
    showToast(`Loot Pickup ${tm.sep} ${tm.sp(lbl)}`, 1.5);
  };

  const SP_SIDE_STORAGE_KEY = "botrun.spPickerSide";
  let spPickerSide: "right" | "left" = (() => {
    try {
      return window.localStorage.getItem(SP_SIDE_STORAGE_KEY) === "left" ? "left" : "right";
    } catch {
      return "right";
    }
  })();
  const applySpPickerSide = () => {
    spChoiceEl.classList.toggle("sp-left", spPickerSide === "left");
    spSideBtn.textContent = `SP Picker: ${spPickerSide === "left" ? "Left" : "Right"}`;
  };
  applySpPickerSide();
  spSideBtn.onclick = () => {
    spPickerSide = spPickerSide === "right" ? "left" : "right";
    try {
      window.localStorage.setItem(SP_SIDE_STORAGE_KEY, spPickerSide);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    applySpPickerSide();
    sfx.play("ui_click");
    showToast(`SP Picker ${tm.sep} ${tm.sp(spPickerSide === "left" ? "Left" : "Right")}`, 1.4);
  };

  const FOG_STORAGE_KEY = "botrun.fogMode.v1";
  let fogModeIdx = (() => {
    try {
      const raw = Number(window.localStorage.getItem(FOG_STORAGE_KEY));
      return Number.isInteger(raw) && raw >= 0 && raw < FOG_MODES.length ? raw : 2;
    } catch { return 2; }
  })();
  fogBtn.textContent = `Fog: ${FOG_MODES[fogModeIdx]}`;
  let onFogChangedCb: (() => void) | null = null;
  let onMuteChangedCb: (() => void) | null = null;
  let onModeChangedCb: (() => void) | null = null;
  let onStatSpentCb: (() => void) | null = null;
  let onReturnMainMenuCb: (() => void) | null = null;
  function stepFogMode(): string {
    fogModeIdx = (fogModeIdx + 1) % FOG_MODES.length;
    try { window.localStorage.setItem(FOG_STORAGE_KEY, String(fogModeIdx)); } catch { /* ignore */ }
    const lbl = `Fog: ${FOG_MODES[fogModeIdx]}`;
    fogBtn.textContent = lbl;
    sfx.play("ui_click");
    onFogChangedCb?.();
    return lbl;
  }
  fogBtn.onclick = () => {
    stepFogMode();
  };
  function getFogLabel(): string {
    return `Fog: ${FOG_MODES[fogModeIdx]}`;
  }
  function getFogScale(): number {
    return fogModeIdx === 0 ? 0 : fogModeIdx === 1 ? 0.55 : fogModeIdx === 2 ? 1.0 : 1.35;
  }

  menuBtn.onclick = e => {
    e.stopPropagation();
    sfx.play("ui_click");
    menuPop.hidden = !menuPop.hidden;
  };
  window.addEventListener("pointerdown", e => {
    if (!menuPop.hidden && !(e.target as HTMLElement)?.closest("#menu-pop, #menu-btn")) {
      menuPop.hidden = true;
    }
  });
  function hideMenuPop() {
    menuPop.hidden = true;
  }

  const MUTE_STORAGE_KEY = "botrun.muted.v1";
  let isMutedNow = false;
  function syncMuteButtons(muted: boolean) {
    isMutedNow = muted;
    muteBtn.textContent = muted ? "Audio: Off" : "Audio: On";
    muteTopBtn.classList.toggle("muted", muted);
    muteTopLbl.textContent = muted ? "MUTED" : "SOUND";
    muteTopGlyph.innerHTML = muted ? SOUND_OFF_SVG : SOUND_ON_SVG;
  }
  try {
    if (window.localStorage.getItem(MUTE_STORAGE_KEY) === "1") {
      sfx.setMuted(true);
      syncMuteButtons(true);
    }
  } catch { /* ignore */ }
  const toggleMuteAll = () => {
    const muted = sfx.toggleMute();
    try { window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0"); } catch { /* ignore */ }
    syncMuteButtons(muted);
    if (!muted) sfx.play("ui_click");
    onMuteChangedCb?.();
    return muted;
  };
  muteBtn.onclick = toggleMuteAll;
  muteTopBtn.onclick = toggleMuteAll;
  menuMainBtn.onclick = () => {
    menuPop.hidden = true;
    sfx.play("ui_click");
    onReturnMainMenuCb?.();
  };
  runOverMenuBtn.onclick = () => {
    sfx.play("ui_click");
    onReturnMainMenuCb?.();
  };

  const hudCache: Record<string, string | number | boolean> = {};
  function hudChanged(key: string, val: string | number | boolean): boolean {
    if (hudCache[key] === val) return false;
    hudCache[key] = val;
    return true;
  }

  // Editor translations move the controls independently of their fixed flex container.
  const lowerControls = hudLowerEl!.querySelectorAll<HTMLElement>(".act-btn,#btn-food,#btn-drink,#gold,.cast-wrap,.grace-pill,#char-frame");
  function syncHudOffset() {
    const frame = viewport.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const zoom = frame.width / viewport.clientWidth;
    const lower = hudLowerEl!.getBoundingClientRect();
    let top = lower.bottom;
    for (const control of lowerControls) {
      if (control.inert) continue;
      const rect = control.getBoundingClientRect();
      if (rect.height) top = Math.min(top, rect.top);
    }
    // Measure relative to the parent so the lobby exit animation can't move the final anchor.
    let height = (lower.bottom - top) / zoom;
    if (viewport.classList.contains("landscape")) height = 4;
    if (viewport.classList.contains("in-main-menu") && mmDockEl) {
      const dock = mmDockEl.getBoundingClientRect();
      if (dock.height) height = (frame.bottom - dock.top) / zoom;
    }
    viewport.style.setProperty("--hud-bottom", `${Math.ceil(height) + 8}px`);
    syncSmartUI();
  }

  function syncSmartUI() {
    const vpRect = viewport.getBoundingClientRect();
    if (vpRect.width <= 0 || vpRect.height <= 0) return;

    const inMenu = viewport.classList.contains("in-main-menu");
    const parsedVar = parseFloat(viewport.style.getPropertyValue("--hud-bottom"));
    const hudBottom =
      Number.isFinite(parsedVar) && parsedVar > 0
        ? parsedVar
        : (hudLowerEl && hudLowerEl.offsetHeight > 0 ? hudLowerEl.offsetHeight : 160) + 8;

    const landscape = viewport.classList.contains("landscape");
    if (campRowBottomEl) {
      // The Stash is never a child of #hud-lower: its visibility and size cannot move the HUD.
      const other = [equipBtn, cookBtn, craftBtn, fireBtn, tradeBtn].filter(btn => !btn.hidden);
      const showStash = !landscape && !campActionsEl.hidden && !stashBtn.hidden;
      campRowBottomEl.hidden = !other.length && !showStash;
      if (showStash) {
        const rowWidth = campRowBottomEl.clientWidth;
        const stashWidth = stashBtn.offsetWidth || 92;
        const required = other.reduce((sum, btn) => sum + btn.offsetWidth, stashWidth) + other.length * 5;
        const fits = other.length < 3 && required <= rowWidth;
        const anchor = inMenu ? mmDockEl : charFrameEl;
        const bottomRoom = anchor ? vpRect.bottom - anchor.getBoundingClientRect().bottom : 0;
        const stashHeight = stashBtn.offsetHeight || 56;
        const target = fits ? campRowBottomEl : !inMenu && bottomRoom >= stashHeight + 4 ? stashOverflow : stashExtra;
        if (target === stashOverflow) {
          stashOverflow.style.bottom = Math.max(2, Math.floor((bottomRoom - stashHeight) / 2)) + "px";
        }
        if (stashBtn.parentElement !== target) target.appendChild(stashBtn);
        if (!other.length && target !== campRowBottomEl) campRowBottomEl.hidden = true;
      } else if (stashBtn.parentElement !== campRowBottomEl) {
        campRowBottomEl.appendChild(stashBtn);
      }
    }

    if (landscape) {
      parryQteBtn.style.removeProperty("bottom");
    } else if (!parryQteBtn.hidden) {
      const campOffset = !campActionsEl.hidden && campActionsEl.offsetHeight > 0 ? campActionsEl.offsetHeight + 10 : 8;
      parryQteBtn.style.bottom = `${Math.round(hudBottom + campOffset)}px`;
    }

    if (output.hidden) return;
    if (landscape) {
      output.classList.remove("under-bag");
      output.style.removeProperty("left");
      output.style.removeProperty("bottom");
      return;
    }
    const zoom = vpRect.width / viewport.clientWidth;
    const invOpen = viewport.classList.contains("inv-open");
    output.classList.toggle("under-bag", invOpen);
    const outH = output.offsetHeight;
    if (invOpen) {
      // Away from the trader the sell bar is absent. Follow the scrolling bag instead.
      const sell = viewport.querySelector(".inv-sell-wrap")?.getBoundingClientRect();
      const bag = viewport.querySelector(".inv-bag-stage")?.getBoundingClientRect();
      const anchor = sell?.height ? sell : bag;
      if (anchor?.height) {
        const half = output.offsetWidth / 2 + 4;
        const center = (anchor.left + anchor.width / 2 - vpRect.left) / zoom;
        output.style.left = `${Math.max(half, Math.min(viewport.clientWidth - half, center))}px`;
        const below = (vpRect.bottom - anchor.bottom) / zoom - outH - 5;
        output.style.bottom = `${Math.max(4, Math.floor(below))}px`;
        return;
      }
    }

    output.style.left = "50%";
    let bottom = hudBottom;
    const half = output.offsetWidth * zoom / 2;
    const center = vpRect.left + vpRect.width / 2;
    for (const panel of [campActionsEl, parryQteBtn, spChoiceEl, statsSheetEl, firePopEl, cookPopEl,
      ...viewport.querySelectorAll<HTMLElement>("#craft-pop,#chop-pop,#mine-pop,#fish-tap-btn,#fish-reel-box,#pray-pop,#stash-pop")]) {
      if (!panel || panel.hidden) continue;
      const rect = panel.getBoundingClientRect();
      if (!rect.height || rect.right < center - half || rect.left > center + half) continue;
      bottom = Math.max(bottom, (vpRect.bottom - rect.top) / zoom + 6);
    }
    output.style.bottom = `${Math.min(viewport.clientHeight - outH - 6, Math.ceil(bottom))}px`;
  }

  let toastUntil = 0;
  let lootStripItems: { icon: string; count: number }[] = [];
  let lastSmartUiAt = 0;

  function showToast(text: string, duration = 2.4, iconUrl?: string) {
    const hasText = Boolean(text);
    const hasIcon = Boolean(iconUrl);
    if (!hasText && !hasIcon) return;
    lootStripItems = [];
    toastStripEl.hidden = true;
    toastStripEl.replaceChildren();
    if (text.includes('<span class="tm-')) toastTxtEl.innerHTML = text;
    else toastTxtEl.textContent = text;
    toastTxtEl.hidden = !hasText;
    if (iconUrl) {
      toastIcoEl.src = iconUrl;
      toastIcoEl.hidden = false;
    } else {
      toastIcoEl.hidden = true;
      toastIcoEl.removeAttribute("src");
    }
    output.classList.toggle("icon-only", !hasText && hasIcon);
    output.hidden = false;
    toastUntil = state.time + duration;
    syncSmartUI();
  }

  function showLootToast(iconUrl: string, duration = 1.4, qty = 1) {
    const addCount = Math.max(1, Math.floor(qty));
    if (!iconUrl) return;
    const extending =
      !output.hidden && output.classList.contains("icon-only") && lootStripItems.length > 0 && state.time < toastUntil;
    if (extending) {
      const existing = lootStripItems.find(it => it.icon === iconUrl);
      if (existing) {
        existing.count += addCount;
      } else {
        lootStripItems.push({ icon: iconUrl, count: addCount });
        if (lootStripItems.length > 5) lootStripItems.shift();
      }
    } else {
      lootStripItems = [{ icon: iconUrl, count: addCount }];
    }
    toastIcoEl.hidden = true;
    toastIcoEl.removeAttribute("src");
    toastTxtEl.hidden = true;
    toastTxtEl.textContent = "";
    toastStripEl.replaceChildren();
    for (const item of lootStripItems) {
      const chip = document.createElement("span");
      chip.className = "loot-chip";
      const img = document.createElement("img");
      img.src = item.icon;
      img.alt = "";
      img.draggable = false;
      chip.appendChild(img);
      if (item.count > 1) {
        const qty = document.createElement("small");
        qty.textContent = `×${item.count}`;
        chip.appendChild(qty);
      }
      toastStripEl.appendChild(chip);
    }
    toastStripEl.hidden = false;
    output.classList.add("icon-only");
    output.hidden = false;
    toastUntil = Math.max(toastUntil, state.time + duration);
    syncSmartUI();
  }

  function hideToastImmediate() {
    output.hidden = true;
    lootStripItems = [];
    toastUntil = 0;
  }

  function tickToast(nowMs: number) {
    if (toastUntil && state.time >= toastUntil) {
      hideToastImmediate();
    } else if (!output.hidden && nowMs - lastSmartUiAt >= 120) {
      lastSmartUiAt = nowMs;
      syncSmartUI();
    }
  }

  function syncAutoRunBtn() {
    autoRunBtn.disabled = false;
    autoRunBtn.title = "Toggle auto-run";
    const chill = state.autoRunPaused;
    autoRunBtn.classList.toggle("chill", chill);
    autoRunLbl.textContent = chill ? "CHILL" : "AUTO";
  }

  function setAutoRunPaused(next: boolean, silent = false) {
    if (state.autoRunPaused === next) {
      syncAutoRunBtn();
      return;
    }
    state.autoRunPaused = next;
    syncAutoRunBtn();
    if (!silent) {
      sfx.play("ui_click");
      showToast(next ? "Chill Mode · Auto-Run Paused" : "Auto-Run Resumed", 1.5);
    }
  }

  autoRunBtn.onclick = e => {
    e.stopPropagation();
    if (state.hero.hp <= 0 || isRunOver() || viewport.classList.contains("in-main-menu")) return;
    setAutoRunPaused(!state.autoRunPaused, false);
  };
  syncAutoRunBtn();

  function setPaused(next: boolean) {
    state.paused = next;
    pauseLbl.textContent = next ? "PLAY" : "PAUSE";
    pauseBtn.classList.toggle("paused", next);
    pauseBanner.hidden = !next;
    sfx.setPaused(next);
  }

  function closeUnlockPopup() {
    unlockPopWrap.hidden = true;
    if (state.unlockAutoPaused) {
      state.unlockAutoPaused = false;
      if (state.paused) setPaused(false);
    }
  }

  function openUnlockPopup(loot: LootDef) {
    if (state.mode === "dev") return;
    if (!state.paused && state.hero.hp > 0) {
      state.unlockAutoPaused = true;
      setPaused(true);
      pauseBanner.hidden = true;
    }
    unlockPopEl.classList.toggle("grace-mode", Boolean(loot.grantGrace));
    unlockPopEl.classList.toggle("lantern-mode", Boolean(loot.isLantern));
    unlockIcoEl.src = loot.icon;
    unlockIcoEl.alt = loot.name;
    unlockTitleEl.textContent = loot.tutorialTitle ?? loot.name.toUpperCase();
    if (loot.isLantern) {
      const burnSec = Math.round(lanternBurnDurationPerLard(state));
      const lardPerMin = (60 / Math.max(1, burnSec)).toFixed(1);
      const radiusPx = lanternLightRadius(state);
      const lardHave = state.bag.count("loot-lard");
      const totalSec = lardHave * burnSec;
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      const reserveTxt = lardHave > 0 ? `${lardHave} Lard (~${mins}m ${secs}s)` : "0 Lard in Bag";
      unlockBodyEl.textContent = `Tap in Inventory to turn ON or OFF (uses 1 Kindling to light) and burns 1 Lard every ${burnSec}s (${lardPerMin}/min) for a ${radiusPx}px warm light sphere.`;
      unlockHintEl.textContent = `Current fuel: ${reserveTxt} · Pauses Lard burn beside a lit campfire · Upgrade Radius & Fuel Efficiency at the Goblin Trader.`;
      unlockHintEl.hidden = false;
    } else {
      unlockBodyEl.textContent = loot.tutorialBody ?? loot.description;
      unlockHintEl.textContent = loot.tutorialHint ?? "";
      unlockHintEl.hidden = !loot.tutorialHint;
    }
    unlockPopWrap.hidden = false;
  }

  function maybeShowItemTutorial(itemId: string): boolean {
    if (isUnlockPopupOpen() || state.hero.hp <= 0) return false;
    if (itemId === "loot-lantern" && !state.seenTutorials.has("lantern")) {
      state.seenTutorials.add("lantern");
      if (state.mode === "dev") return false;
      openUnlockPopup(LOOT["loot-lantern"]);
      return true;
    }
    if (itemId === "loot-gold-shot" && !state.seenTutorials.has("goldShots")) {
      state.seenTutorials.add("goldShots");
      if (state.mode === "dev") return false;
      openUnlockPopup(LOOT["loot-gold-shot"]);
      return true;
    }
    return false;
  }

  function isUnlockPopupOpen(): boolean {
    return !unlockPopWrap.hidden;
  }

  unlockPopWrap.addEventListener("pointerdown", e => {
    e.stopPropagation();
    if (e.target === unlockPopWrap) {
      sfx.play("ui_click", 0.7);
      closeUnlockPopup();
    }
  });
  unlockOkBtn.onclick = () => {
    sfx.play("ui_click", 0.75);
    closeUnlockPopup();
  };

  pauseBtn.onclick = () => {
    sfx.play("ui_click");
    state.unlockAutoPaused = false;
    setPaused(!state.paused);
  };
  pauseBanner.onclick = () => {
    sfx.play("ui_click");
    if (!unlockPopWrap.hidden) {
      closeUnlockPopup();
      return;
    }
    state.unlockAutoPaused = false;
    setPaused(false);
  };

  function setGold(val: number) {
    const next = Math.max(0, Math.floor(val));
    state.gold = next;
    goldTextEl.textContent = String(next);
    invRef?.setGold(next);
  }

  function updateBagLabel() {
    if (!viewport.classList.contains("inv-open")) {
      const cap = invRef?.getBagCapacity() ?? state.bag.getCapacity();
      bagCountEl.textContent = `${state.bag.length} / ${cap}`;
    }
  }

  function pulseHudUnlock(el: HTMLElement | null) {
    if (!el) return;
    el.classList.remove("hud-unlock-pop");
    void el.offsetWidth;
    el.classList.add("hud-unlock-pop");
  }

  // Structured MMO/RPG Tooltip Renderer (shared by upper-left active Buffs & lower-HUD Skills/Features)
  type TipChipCls = "dmg" | "hp" | "ep" | "gold" | "grace" | "spd" | "cd" | "rng";
  interface RpgTooltipSpec {
    accent: string;
    icon: string;
    title: string;
    subtitle: string;
    badgeText: string;
    badgeCls?: "on" | "gold" | "lock" | "ep";
    chips: { text: string; cls?: TipChipCls }[];
    bodyHtml: string;
    footText?: string;
  }

  function renderRpgTipHtml(spec: RpgTooltipSpec): string {
    const chipsHtml = spec.chips.length
      ? `<div class="rt-metrics">${spec.chips
          .map(c => `<span class="rt-chip${c.cls ? ` ${c.cls}` : ""}">${tm.esc(c.text)}</span>`)
          .join("")}</div>`
      : "";
    const footHtml = spec.footText ? `<div class="rt-foot">${tm.esc(spec.footText)}</div>` : "";
    return (
      `<div class="rt-head">` +
      `<div class="rt-ico"><img src="${tm.esc(spec.icon)}" alt=""></div>` +
      `<div class="rt-title-col"><b class="rt-title">${tm.esc(spec.title)}</b><span class="rt-sub">${tm.esc(spec.subtitle)}</span></div>` +
      `<span class="rt-badge${spec.badgeCls ? ` ${spec.badgeCls}` : ""}">${tm.esc(spec.badgeText)}</span>` +
      `</div>` +
      chipsHtml +
      `<div class="rt-body">${spec.bodyHtml}</div>` +
      footHtml
    );
  }

  // Status chips & long-press info panel
  let lastStatusSig = "";
  let activeBuffInfoKey: string | null = null;
  let lastBuffPopSig = "";
  let suppressBuffPopDismissUntil = 0;

  type HudTipKey =
    | "goldshot"
    | "lantern"
    | "food"
    | "drink"
    | "potion"
    | "w1"
    | "w2"
    | "rescue"
    | "grace"
    | "gold"
    | "level";
  let activeHudTipKey: HudTipKey | null = null;
  let activeHudTipAnchorX: number | null = null;
  let lastHudTipSig = "";
  let suppressHudTipDismissUntil = 0;
  let suppressHudClickUntil = 0;

  function getBuffTooltipSpec(key: string): RpgTooltipSpec | null {
    const st = getLiveHeroStats(state);
    if (key === "gs" && state.goldShotsOn) {
      const qty = goldShotCount(state);
      return {
        accent: "#f0c446",
        icon: "./hud/gold-shot.png",
        title: "Gold Shots",
        subtitle: "ACTIVE TOGGLE · CONSUMABLE",
        badgeText: `×${qty} LEFT`,
        badgeCls: "on",
        chips: [
          { text: "2× All DMG", cls: "dmg" },
          { text: "1 Shot / Hit", cls: "gold" },
        ],
        bodyHtml: `Doubles all melee, arrow, and weapon-skill damage (<b class="tm-gold">-1 Gold Shot</b> per hit).`,
        footText: "Auto-disables when your Gold Shot stack runs empty",
      };
    }
    if (key === "camp" && state.atCamp) {
      const fireLit = Boolean(state.activeCampFire && state.activeCampFire.burnRemaining > 0);
      const mult = fireLit ? 1.45 : 1.25;
      return {
        accent: fireLit ? "#72df82" : "#96a892",
        icon: "./hud/buff-regen.png",
        title: "Camp Rest",
        subtitle: fireLit ? "WARM CAMPFIRE · SAFE ZONE" : "UNLIT CAMP · SAFE ZONE",
        badgeText: fireLit ? "WARM FIRE" : "RESTING",
        badgeCls: fireLit ? "on" : undefined,
        chips: [
          { text: `${(st.hpRegen * mult).toFixed(1)} HP/s (${mult}×)`, cls: "hp" },
          { text: `${(st.epRegen * mult).toFixed(1)} EP/s (${mult}×)`, cls: "ep" },
        ],
        bodyHtml: fireLit
          ? `Modest warmth boost (<b class="tm-hp">+45%</b> natural regen) & cooking unlocked. Eat <b>Food & Drink</b> for major recovery.`
          : `Resting safely (<b class="tm-hp">+25%</b> natural regen). Light the fire to cook or eat <b>Food & Drink</b> to heal.`,
        footText: "Equip gear, Craft, or walk out onto the road to resume",
      };
    }
    if (key === "pond" && state.atPond) {
      return {
        accent: "#7fd4d8",
        icon: "./equipment/icons/weapon-rod-0.png",
        title: "Resting by Pond",
        subtitle: "WATERSIDE PAUSE · AUTO-RUN HELD",
        badgeText: "FISHING",
        badgeCls: "on",
        chips: [{ text: "Auto-Run Paused", cls: "spd" }],
        bodyHtml: `Auto-running is paused along the shoreline so you can fish or explore the bank. Walk away from the pond to resume running.`,
      };
    }
    if (key === "chill" && state.autoRunPaused) {
      return {
        accent: "#7ad9a8",
        icon: "./hud/stat-c-move.png",
        title: "Chill Mode",
        subtitle: "MANUAL ROAM · AUTO-RUN PAUSED",
        badgeText: "CHILL",
        badgeCls: "on",
        chips: [{ text: "World Live", cls: "hp" }],
        bodyHtml: `Northbound auto-running is paused while combat, gathering, fishing & regen stay live. Tap anywhere to stroll, or tap <b>CHILL</b> to resume.`,
      };
    }
    if (key === "debuff_stun" && state.time < state.hero.stunUntil) {
      const rem = state.hero.stunUntil - state.time;
      return {
        accent: "#e8544a",
        icon: "./hud/ab-slam.png",
        title: "Stunned",
        subtitle: "CROWD CONTROL · DEBUFF",
        badgeText: formatExactBuffTime(rem),
        badgeCls: "lock",
        chips: [{ text: "Cannot Move or Attack", cls: "dmg" }],
        bodyHtml: `Dazed by a heavy strike, briefly unable to move or attack.`,
        footText: `PWR CC Break (-${Math.round(st.ccBreak * 100)}%) shortens incoming stuns`,
      };
    }
    if (key === "debuff_slow" && state.time < state.hero.slowUntil) {
      const rem = state.hero.slowUntil - state.time;
      const slowPct = Math.round((1 - state.hero.slowFactor) * 100);
      return {
        accent: "#6ec8ff",
        icon: "./equipment/icons/loot-slime-gel.png",
        title: "Chilled",
        subtitle: "SLOW DEBUFF",
        badgeText: formatExactBuffTime(rem),
        badgeCls: "lock",
        chips: [{ text: `-${slowPct}% Move & Atk Speed`, cls: "spd" }],
        bodyHtml: `Slowed by frost or venom, reducing Move &amp; Attack Speed by <b class="tm-spd">-${slowPct}%</b>.`,
        footText: `PWR CC Break (-${Math.round(st.ccBreak * 100)}%) shortens incoming slows`,
      };
    }
    if (key === "debuff_dot" && state.time < state.hero.dotUntil && state.hero.dotKind) {
      const rem = state.hero.dotUntil - state.time;
      const kind = state.hero.dotKind;
      const title = kind === "bleed" ? "Bleeding" : kind === "burn" ? "Burning" : "Poisoned";
      const icon =
        kind === "bleed"
          ? "./hud/ab-flurry.png"
          : kind === "burn"
            ? "./hud/ab-cleave.png"
            : "./equipment/icons/loot-shroom-cap.png";
      const accent = kind === "bleed" ? "#e84a4a" : kind === "burn" ? "#ff8838" : "#6ed85a";
      const dps = Math.round(state.hero.dotDps);
      return {
        accent,
        icon,
        title,
        subtitle: "DAMAGE OVER TIME · DEBUFF",
        badgeText: formatExactBuffTime(rem),
        badgeCls: "lock",
        chips: [{ text: `${dps} DMG/s`, cls: "dmg" }],
        bodyHtml: `Taking <b class="tm-pwr">${dps} DMG/s</b> while ${title.toLowerCase()}.`,
      };
    }
    if (key in BUFF_DEFS) {
      const id = key as BuffId;
      const b = getActiveBuff(state, id);
      if (!b) return null;
      const def = BUFF_DEFS[id];
      const timeText = formatExactBuffTime(b.until - state.time);
      if (id === "food_regen") {
        const hpRate = state.foodRegenHpRate;
        const epRate = state.foodRegenEpRate;
        const fmtRate = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
        const chips: { text: string; cls?: TipChipCls }[] = [];
        if (hpRate > 0) chips.push({ text: `+${fmtRate(hpRate)} HP/s`, cls: "hp" });
        if (epRate > 0) chips.push({ text: `+${fmtRate(epRate)} EP/s`, cls: "ep" });
        const parts: string[] = [];
        if (hpRate > 0) parts.push(`<b class="tm-hp">+${fmtRate(hpRate)} HP/s</b>`);
        if (epRate > 0) parts.push(`<b class="tm-ep">+${fmtRate(epRate)} EP/s</b>`);
        return {
          accent: "#6ee87a",
          icon: state.foodRegenIcon || def.icon,
          title: "Meal Regen",
          subtitle: "FOOD RECOVERY BUFF",
          badgeText: timeText,
          badgeCls: "on",
          chips,
          bodyHtml: `Rapidly recovering ${parts.join(" and ") || "vitals"} after finishing a meal.`,
          footText: `Active for ${FOOD_REGEN_DURATION_SEC}.0s after eating`,
        };
      }
      if (id === "well_fed") {
        const hpPct = Math.round(WELL_FED_MAX_HP_MULT * 100);
        return {
          accent: "#f2c84b",
          icon: def.icon,
          title: "Well Fed",
          subtitle: "3★ GOLDEN FEAST BUFF",
          badgeText: timeText,
          badgeCls: "gold",
          chips: [
            { text: `+${hpPct}% Max HP`, cls: "hp" },
            { text: `+${WELL_FED_HP_REGEN.toFixed(1)} HP/s`, cls: "hp" },
            { text: `+${WELL_FED_EP_REGEN.toFixed(1)} EP/s`, cls: "ep" },
          ],
          bodyHtml: `Hearty 3★ meal granting <b class="tm-hp">+${hpPct}% Max HP</b> and <b class="tm-hp">+${WELL_FED_HP_REGEN.toFixed(1)} HP/s</b> · <b class="tm-ep">+${WELL_FED_EP_REGEN.toFixed(1)} EP/s</b> passive regen.`,
          footText: "Granted by completing any 3★ cooked food",
        };
      }
      if (id === "prayer_ward") {
        const hpPct = Math.round(PRAYER_WARD_MAX_HP_MULT * 100);
        const blkPct = Math.round(PRAYER_WARD_BLOCK_BONUS * 100);
        return {
          accent: "#e5c267",
          icon: def.icon,
          title: def.title,
          subtitle: "ALTAR PRAYER BLESSING",
          badgeText: timeText,
          badgeCls: "gold",
          chips: [
            { text: `+${hpPct}% Max HP`, cls: "hp" },
            { text: `+${PRAYER_WARD_HP_REGEN.toFixed(1)} HP/s`, cls: "hp" },
            { text: `+${blkPct}% Block`, cls: "spd" },
          ],
          bodyHtml: `Sacred ward granting <b class="tm-hp">+${hpPct}% Max HP</b>, <b class="tm-hp">+${PRAYER_WARD_HP_REGEN.toFixed(1)} HP/s</b> steady recovery, and <b class="tm-spd">+${blkPct}% Block</b>.`,
          footText: "Granted by praying at a roadside Altar for 3.0s",
        };
      }
      if (id === "prayer_fortune") {
        const bonusPct = Math.round(PRAYER_FORTUNE_XP_GOLD_MULT * 100);
        return {
          accent: "#f5d35e",
          icon: def.icon,
          title: def.title,
          subtitle: "ALTAR PRAYER BLESSING",
          badgeText: timeText,
          badgeCls: "gold",
          chips: [
            { text: `+${PRAYER_FORTUNE_LUCK_BONUS} LCK`, cls: "gold" },
            { text: `+${bonusPct}% Gold & XP`, cls: "gold" },
          ],
          bodyHtml: `Pilgrim's grace granting <b class="tm-gold">+${PRAYER_FORTUNE_LUCK_BONUS} Luck</b> (Crit, Drop &amp; Rare Find) and <b class="tm-gold">+${bonusPct}% Gold &amp; XP</b>.`,
          footText: "Granted by praying at a roadside Altar for 3.0s",
        };
      }
      if (id === "prayer_zeal") {
        const spdPct = Math.round(PRAYER_ZEAL_SPD_MULT * 100);
        return {
          accent: "#ff9a52",
          icon: def.icon,
          title: def.title,
          subtitle: "ALTAR PRAYER BLESSING",
          badgeText: timeText,
          badgeCls: "gold",
          chips: [
            { text: `+${PRAYER_ZEAL_POWER_BONUS} PWR`, cls: "dmg" },
            { text: `+${PRAYER_ZEAL_ENERGY_BONUS} ENR`, cls: "ep" },
            { text: `+${spdPct}% Atk & Cast SPD`, cls: "spd" },
          ],
          bodyHtml: `Sacred vigor surging <b class="tm-pwr">+${PRAYER_ZEAL_POWER_BONUS} Power</b>, <b class="tm-ep">+${PRAYER_ZEAL_ENERGY_BONUS} Energy</b>, and <b class="tm-spd">+${spdPct}% Attack &amp; Cast Speed</b>.`,
          footText: "Granted by praying at a roadside Altar for 3.0s",
        };
      }
      if (id === "haste") {
        return {
          accent: "#5cb8ff",
          icon: def.icon,
          title: def.title,
          subtitle: "ENHANCEMENT BUFF",
          badgeText: timeText,
          badgeCls: "ep",
          chips: [
            { text: "+22 Move SPD", cls: "spd" },
            { text: "+32% Atk SPD", cls: "spd" },
          ],
          bodyHtml: `Accelerates running, melee swings, and bow draw cadence.`,
        };
      }
      if (id === "pwr") {
        return {
          accent: "#ff7868",
          icon: def.icon,
          title: def.title,
          subtitle: "COMBAT BUFF",
          badgeText: timeText,
          badgeCls: "gold",
          chips: [
            { text: "+5 PWR", cls: "dmg" },
            { text: "+Damage & Crit", cls: "dmg" },
          ],
          bodyHtml: `Surges <b class="tm-pwr">+5 Power</b>, boosting outgoing damage and critical strike chance.`,
        };
      }
      return {
        accent: "#ff8c8c",
        icon: def.icon,
        title: def.title,
        subtitle: "DIVINE PROTECTION",
        badgeText: timeText,
        badgeCls: "gold",
        chips: [{ text: "100% Damage Immunity", cls: "grace" }],
        bodyHtml: `Protected from all incoming hits following resurrection.`,
      };
    }
    return null;
  }

  function buildWeaponHandTooltip(hand: "w1" | "w2"): RpgTooltipSpec {
    const st = getLiveHeroStats(state);
    const ab = handAbility(state, hand);
    const eq = state.hero.equipped;
    const rawWepId = hand === "w1" ? eq.weapon1 : ab?.kind === "shot" ? eq.weapon1 : eq.weapon2;
    const wep = rawWepId ? ITEMS[rawWepId] : null;
    const gsMult = state.goldShotsOn ? 2 : 1;

    if (!ab) {
      const twoHandInW1 = hand === "w2" && Boolean(eq.weapon1 && ITEMS[eq.weapon1]?.twoHanded);
      const twoHandAoe = twoHandInW1 && Boolean(eq.weapon1 && ITEMS[eq.weapon1]?.basicAttackAoe);
      return {
        accent: twoHandAoe ? "#d8ac56" : "#7d705c",
        icon: hand === "w1" ? "./hud/ab-strike.png" : twoHandInW1 && eq.weapon1 ? (ITEMS[eq.weapon1]?.icon ?? "./hud/ab-cleave.png") : "./hud/ab-flurry.png",
        title: hand === "w1" ? "Main-Hand Skill (W1)" : twoHandInW1 ? "Two-Handed Grip (W2)" : "Off-Hand Skill (W2)",
        subtitle: hand === "w1" ? "UNARMED · NO WEAPON" : twoHandInW1 ? "OCCUPIED BY 2H WEAPON" : "EMPTY OFF-HAND",
        badgeText: twoHandInW1 ? "2H GRIP" : "EMPTY",
        badgeCls: twoHandAoe ? "gold" : undefined,
        chips:
          hand === "w1"
            ? [
                { text: `Fists ${st.minBasicAtkDmg * gsMult}–${st.maxBasicAtkDmg * gsMult} DMG`, cls: "dmg" },
                { text: "Single-Target", cls: "rng" },
              ]
            : twoHandAoe
              ? [{ text: "2H Basic Attacks: AoE Cleave", cls: "dmg" }]
              : [{ text: "Dual-Wield: +5% Crit", cls: "dmg" }],
        bodyHtml:
          hand === "w1"
            ? `Fighting bare-handed (single-target). Equip a <b>1H Weapon</b>, <b>2H Polearm</b>, or <b>2H Bow</b> at Camp to unlock a weapon skill.`
            : twoHandAoe
              ? `Both hands grip your <b>2H Weapon</b>, upgrading all regular melee attacks into <b class="tm-pwr">AoE Cleave</b> swings.`
              : `Equip a second <b>1H Weapon</b> at Camp for a 2nd active skill and <b class="tm-pwr">+5% Crit Chance</b>.`,
        footText: "Open Bag or tap Equip at Camp",
      };
    }

    if (ab.kind === "shot") {
      const totalArrows = getTotalArrowCount(state);
      const arrowId = getBestAvailableArrowId(state) ?? "ammo-arrow-0";
      const arrowDef = LOOT[arrowId];
      const arrowBonus = arrowDef?.arrowBonusDmg ?? ARROW_DMG_BONUS[arrowDef?.arrowStar ?? 0] ?? 2;
      const minD = (st.minBasicAtkDmg + arrowBonus) * gsMult;
      const maxD = (st.maxBasicAtkDmg + arrowBonus) * gsMult;
      const bt = getBowTiming(eq.weapon1);
      return {
        accent: "#d8ac56",
        icon: arrowDef?.icon ?? ab.icon,
        title: "Bow Shot",
        subtitle: `2H RANGED · ${wep ? `${wep.name} ${wep.star}★` : "BOW"}`,
        badgeText: totalArrows > 0 ? `×${totalArrows} ARROWS` : "NO ARROWS",
        badgeCls: totalArrows > 0 ? "on" : "lock",
        chips: [
          { text: `${minD}–${maxD} DMG`, cls: "dmg" },
          { text: `+${arrowBonus} Arrow (${arrowDef?.star ?? 0}★${arrowDef?.isMasterwork ? " MW" : ""})`, cls: "gold" },
          { text: `Single (${bt.range}px)`, cls: "rng" },
          { text: "0 EP", cls: "ep" },
        ],
        bodyHtml: `Fires your best arrow (<b class="tm-sp">${tm.esc(arrowDef?.name ?? "Arrow")}</b>). Auto-shoots in combat, or tap to fire at a target.`,
        footText: "Craft 0★–3★ & Masterwork arrows at Camp",
      };
    }

    const totalArrows = getTotalArrowCount(state);
    const arrowId = getBestAvailableArrowId(state) ?? "ammo-arrow-0";
    const arrowDef = LOOT[arrowId];
    const arrowBonus = ab.kind === "volley" ? (arrowDef?.arrowBonusDmg ?? ARROW_DMG_BONUS[arrowDef?.arrowStar ?? 0] ?? 2) : 0;
    const minSkill = Math.round((st.minBasicAtkDmg + arrowBonus) * ab.damageMult) * gsMult;
    const maxSkill = Math.round((st.maxBasicAtkDmg + arrowBonus) * ab.damageMult) * gsMult;
    const epCost = effectiveEpCost(ab.epCost, st);
    const cd = Math.max(0, (hand === "w1" ? state.w1ReadyAt : state.w2ReadyAt) - state.time);
    const needArrow = ab.kind === "volley" && totalArrows <= 0;
    const ready = cd <= 0.05 && state.ep >= epCost && !needArrow;
    const areaLabel =
      ab.kind === "volley"
        ? ab.aoeWidth
          ? `${ab.range}×${ab.aoeWidth * 2}px Line`
          : `${ab.range}px Pierce Line`
        : ab.aoeRadius
          ? `AoE ${ab.aoeRadius}px`
          : `Single (${ab.range}px)`;
    const accent =
      ab.kind === "slam"
        ? "#ff7a59"
        : ab.kind === "flurry"
          ? "#5fc2ff"
          : ab.kind === "volley"
            ? "#f0c850"
            : "#ff984a";

    const effCd = effectiveCooldown(ab.cooldown, st);
    const chips: { text: string; cls?: TipChipCls }[] = [
      { text: `${minSkill}–${maxSkill} DMG (${ab.damageMult}×)`, cls: "dmg" },
      { text: `${epCost} EP`, cls: "ep" },
      { text: `${effCd.toFixed(1)}s CD`, cls: "cd" },
      { text: areaLabel, cls: "rng" },
    ];
    if (ab.kind === "flurry") chips.push({ text: "+3s Haste", cls: "spd" });
    if (hand === "w1" && wep?.basicAttackAoe) chips.push({ text: "2H · AoE Basic Atk", cls: "dmg" });

    let bodyHtml = tm.esc(ab.description);
    if (ab.kind === "slam") {
      bodyHtml = `Heavy overhead smash dealing <b class="tm-pwr">${ab.damageMult}× damage</b> to all enemies within <b>${ab.aoeRadius}px</b>.`;
    } else if (ab.kind === "flurry") {
      bodyHtml = `Rapid precision strike for <b class="tm-pwr">${ab.damageMult}× damage</b>, granting <b class="tm-spd">3s Haste</b> (+Move & Atk Speed).`;
    } else if (ab.kind === "cleave") {
      bodyHtml = `Sweeping blade arc hitting all foes within <b>${ab.aoeRadius}px</b> for <b class="tm-pwr">${ab.damageMult}× damage</b>.`;
    } else if (ab.kind === "volley") {
      bodyHtml = `High-velocity shot dealing <b class="tm-pwr">${ab.damageMult}× damage</b> and <b>piercing every enemy</b> along a broad <b>${ab.range}×${(ab.aoeWidth ?? 14) * 2}px</b> line.`;
    }

    return {
      accent,
      icon: ab.icon,
      title: ab.name,
      subtitle: `${hand === "w1" ? "MAIN SKILL" : "OFF-HAND SKILL"}${wep ? ` · ${wep.name} ${wep.star}★` : ""}`,
      badgeText: cd > 0.05 ? `${cd.toFixed(1)}s CD` : needArrow ? "NO ARROWS" : ready ? "READY" : `NEED ${epCost} EP`,
      badgeCls: ready ? "on" : cd > 0.05 ? undefined : "ep",
      chips,
      bodyHtml,
      footText: `${hand === "w1" ? "Spacebar or tap · " : "Tap to cast · "}EP ×${st.epCostMult.toFixed(2)} · Abil Regen ×${st.abilityRegen.toFixed(2)}`,
    };
  }

  function getHudTooltipSpec(key: HudTipKey): RpgTooltipSpec {
    const st = getLiveHeroStats(state);
    if (key === "goldshot") {
      const qty = goldShotCount(state);
      const known = qty > 0 || state.seenTutorials.has("goldShots");
      return {
        accent: "#f0c446",
        icon: "./hud/gold-shot.png",
        title: "Gold Shots",
        subtitle: "COMBAT TOGGLE · CONSUMABLE",
        badgeText: !known ? "EMPTY" : state.goldShotsOn ? `ACTIVE (×${qty})` : `×${qty} IN BAG`,
        badgeCls: !known ? "lock" : state.goldShotsOn ? "on" : qty > 0 ? "gold" : undefined,
        chips: [
          { text: "2× All Attack DMG", cls: "dmg" },
          { text: "1 Shot / Hit", cls: "gold" },
          { text: "Melee & Bow", cls: "rng" },
        ],
        bodyHtml: `Empowers every basic hit, arrow, and weapon skill for <b class="tm-pwr">2× damage</b>, consuming <b class="tm-gold">1 Gold Shot</b> per hit.`,
        footText: qty > 0
          ? "Tap to toggle · Buy ×5 packs (20G) at Goblin Trader or find in loot"
          : "Buy ×5 packs (20G) from Goblin Trader or loot from Bandits & Chests",
      };
    }
    if (key === "lantern") {
      const owned = state.bag.has("loot-lantern");
      const lardQty = state.bag.count("loot-lard");
      const rad = Math.round(lanternLightRadius(state));
      const burnSec = Math.round(lanternBurnDurationPerLard(state));
      const lit = owned && state.lanternLit;
      return {
        accent: "#ffcf58",
        icon: "./equipment/icons/loot-lantern.png",
        title: "Improvised Lantern",
        subtitle: "NIGHT LIGHT · FUEL CONSUMABLE",
        badgeText: !owned ? "LOCKED" : lit ? "LIT" : lardQty > 0 ? "OFF" : "NO LARD",
        badgeCls: !owned ? "lock" : lit ? "gold" : undefined,
        chips: [
          { text: `${lardQty} Lard`, cls: "gold" },
          { text: `${rad}px Radius`, cls: "rng" },
          { text: `${burnSec}s / Lard`, cls: "cd" },
        ],
        bodyHtml: `Illuminates dark biomes &amp; nights, carving <b>3D fog</b> while burning <b>Lard</b>. Requires <b>1 Kindling</b> to light.`,
        footText: owned
          ? "Tap button to toggle Lantern ON/OFF · Upgrade radius & efficiency at Goblin Trader"
          : "Find or buy Improvised Lantern (60G in MISC) to unlock",
      };
    }
    if (key === "potion") {
      const unlocked = state.unlockedAbilities.goldenPotion;
      const restore = goldenPotionRestore(state);
      const cost = goldenPotionCost(state);
      const cd = Math.max(0, state.potionReadyAt - state.time);
      return {
        accent: "#58c8f5",
        icon: "./hud/golden-potion.png",
        title: "Golden Potion",
        subtitle: `EMERGENCY FLASK · TIER ${state.flaskPotencyLvl + 1}/${FLASK_POTENCY_TIERS.length}`,
        badgeText: !unlocked
          ? "LOCKED"
          : cd > 0.05
            ? `${cd.toFixed(1)}s CD`
            : state.gold >= cost
              ? "READY"
              : `NEED ${cost}G`,
        badgeCls: !unlocked ? "lock" : cd <= 0.05 && state.gold >= cost ? "gold" : undefined,
        chips: [
          { text: `+${restore.hp} HP`, cls: "hp" },
          { text: `+${restore.ep} EP`, cls: "ep" },
          { text: `${cost}G / Sip`, cls: "gold" },
          { text: "3.0s CD", cls: "cd" },
        ],
        bodyHtml: `Instant mid-run elixir restoring <b class="tm-hp">+${restore.hp} HP</b> and <b class="tm-ep">+${restore.ep} EP</b> anywhere, even in combat.`,
        footText: unlocked
          ? `Sip Cost Tier ${state.flaskCostLvl + 1}/${FLASK_COST_TIERS.length} · Upgrade at Goblin Trader`
          : "Locked · Find & use Golden Flask in Bag",
      };
    }
    if (key === "w1") return buildWeaponHandTooltip("w1");
    if (key === "w2") return buildWeaponHandTooltip("w2");
    if (key === "rescue") {
      const unlocked = state.unlockedAbilities.rescueStrike;
      return {
        accent: "#ff6e6e",
        icon: "./hud/rescue-strike.png",
        title: "Divine Rescue",
        subtitle: "DIVINE MIRACLE · ULTIMATE",
        badgeText: !unlocked ? "LOCKED" : state.grace >= 1 ? "READY" : "0 GRACE",
        badgeCls: !unlocked ? "lock" : state.grace >= 1 ? "gold" : "lock",
        chips: [
          { text: "Instant Screen Wipe", cls: "dmg" },
          { text: "1 Grace Cost", cls: "grace" },
          { text: "No Cooldown", cls: "cd" },
        ],
        bodyHtml: `Calls down holy lightning to <b class="tm-pwr">smite all on-screen enemies</b> instantly while preserving all loot drops.`,
        footText: unlocked
          ? `Unlimited casts · Available Grace: ${state.grace}`
          : "Locked · Find & use Divine Rescue Seal in Bag",
      };
    }
    if (key === "food") {
      const best = pickBestFoodForHud();
      const def = best ? LOOT[best.id] : null;
      const eatProg = getEatingProgress(state);
      const isEatingThis = Boolean(eatProg !== null && best && state.eating?.itemId === best.id);
      const eatSec = def?.eatDurationSec ?? FOOD_EAT_DURATION_SEC;
      const hpRate = def ? (def.foodRegenHpPerSec ?? (def.healHp ? Math.round(def.healHp / FOOD_REGEN_DURATION_SEC) : 0)) : 0;
      const epRate = def ? (def.foodRegenEpPerSec ?? (def.restoreEp ? Math.round(def.restoreEp / FOOD_REGEN_DURATION_SEC) : 0)) : 0;
      const chips: { text: string; cls?: TipChipCls }[] = def
        ? [
            { text: `${eatSec.toFixed(1)}s Eat`, cls: "cd" },
            ...(hpRate > 0 ? [{ text: `+${hpRate} HP/s (${FOOD_REGEN_DURATION_SEC}s)`, cls: "hp" as const }] : []),
            ...(epRate > 0 ? [{ text: `+${epRate} EP/s (${FOOD_REGEN_DURATION_SEC}s)`, cls: "ep" as const }] : []),
            ...(def.grantsWellFed
              ? [
                  {
                    text: `Well Fed (+${Math.round(WELL_FED_MAX_HP_MULT * 100)}% Max HP & Regen)`,
                    cls: "gold" as const,
                  },
                ]
              : []),
            { text: "Camp Only", cls: "rng" },
          ]
        : [
            { text: `${FOOD_EAT_DURATION_SEC}.0s Eat`, cls: "cd" },
            { text: "HP & EP Regen", cls: "hp" },
            { text: "Camp Only", cls: "rng" },
          ];
      const regenParts: string[] = [];
      if (hpRate > 0) regenParts.push(`<b class="tm-hp">+${hpRate} HP/s</b>`);
      if (epRate > 0) regenParts.push(`<b class="tm-ep">+${epRate} EP/s</b>`);
      const wellFedNote = def?.grantsWellFed
        ? ` Also grants <b class="tm-gold">Well Fed (+${Math.round(WELL_FED_MAX_HP_MULT * 100)}% Max HP &amp; Regen)</b>.`
        : "";
      return {
        accent: def?.grantsWellFed ? "#f2c84b" : "#6ad87a",
        icon: def?.icon ?? "./equipment/icons/food-roast-3.png",
        title: def ? def.name : "Camp Food Slot",
        subtitle: def
          ? def.star !== undefined
            ? `CAMP MEAL · ${def.star}★ COOKED`
            : "CAMP MEAL · RAW FOOD"
          : "CAMP MEAL · AUTO-SLOT",
        badgeText: isEatingThis ? "EATING…" : best ? `×${best.qty} IN BAG` : "EMPTY",
        badgeCls: isEatingThis ? "gold" : best ? "on" : undefined,
        chips,
        bodyHtml: def
          ? `Eat for <b>${eatSec.toFixed(1)}s</b> to gain ${regenParts.join(" and ") || "regen"} for <b>${FOOD_REGEN_DURATION_SEC}s</b>.${wellFedNote}`
          : `Auto-selects your best meal for missing HP/EP or 3★ <b>Well Fed</b>. Cook wildlife meat at a lit campfire.`,
        footText: isEatingThis
          ? "Tap again to cancel eating · Moving or damage cancels free"
          : "Tap at Camp to eat (works at full HP/EP for Well Fed)",
      };
    }
    if (key === "drink") {
      const best = state.bag.snapshot().bestDrink;
      const def = best ? LOOT[best.id] : null;
      return {
        accent: "#5cb8f2",
        icon: def?.icon ?? "./equipment/icons/loot-cow-milk.png",
        title: def ? def.name : "Camp Drink Slot",
        subtitle: "CAMP DRINK · AUTO-SLOT",
        badgeText: best ? `×${best.qty} IN BAG` : "EMPTY",
        badgeCls: best ? "ep" : undefined,
        chips: def
          ? [
              ...(def.restoreEp ? [{ text: `+${def.restoreEp} EP`, cls: "ep" as const }] : []),
              ...(def.speedBoostSec ? [{ text: `${formatBuffDurLabel(def.speedBoostSec)} Haste`, cls: "spd" as const }] : []),
              { text: "Camp Only", cls: "rng" as const },
            ]
          : [{ text: "Primary EP Recovery", cls: "ep" }, { text: "Camp Only", cls: "rng" }],
        bodyHtml: def
          ? `Auto-loads your highest-EP drink (<b class="tm-ep">+${def.restoreEp ?? 0} EP</b>) to refill weapon-skill energy at Camp.`
          : `Auto-loads drinks like <b>Fresh Milk</b> or <b>Slime Gel</b> to restore EP at Camp.`,
        footText: "Tap at Camp to drink 1 portion",
      };
    }
    if (key === "grace") {
      return {
        accent: "#ff7a7a",
        icon: "./hud/grace-feather.png",
        title: "Divine Grace",
        subtitle: "EXTRA LIVES & MIRACLE FUEL",
        badgeText: `${state.grace} HELD`,
        badgeCls: state.grace > 0 ? "gold" : "lock",
        chips: [
          { text: "1 Grace = 1 Extra Life", cls: "grace" },
          { text: "2.5s Revive Shield", cls: "cd" },
        ],
        bodyHtml: `At <b>0 HP</b>, automatically spends <b class="tm-grace">1 Grace</b> to resurrect your Bot. At <b>0 Grace</b>, death is permanent.`,
        footText: "Consume Grace Feathers in Bag · Also fuels Divine Rescue",
      };
    }
    if (key === "gold") {
      return {
        accent: "#f2c84b",
        icon: "./meadow/woodland/73ebaa4f-d3db-4452-b3fe-d9ce727fa243-0.png",
        title: "Gold Pouch",
        subtitle: "RUN CURRENCY",
        badgeText: `${state.gold}G`,
        badgeCls: "gold",
        chips: [
          { text: `Shots: ×${goldShotCount(state)} in Bag`, cls: "gold" },
          { text: `Flask: ${goldenPotionCost(state)}G/sip`, cls: "gold" },
        ],
        bodyHtml: `Used to buy gear, <b>Gold Shot packs</b>, Lantern & Flask upgrades from the <b>Goblin Trader</b>, and to sip the <b>Golden Potion</b>.`,
        footText: "Tag unwanted loot with Mark Sell in Bag for instant Trader sale",
      };
    }
    const xpNeed = getNextLevelExp(state.level);
    return {
      accent: "#e2be5a",
      icon: "./hud/stat-power.png",
      title: `Bot Level ${state.level}`,
      subtitle: `EXPERIENCE ${Math.floor(state.xp)} / ${xpNeed}`,
      badgeText: state.unspentSP > 0 ? `${state.unspentSP} SP READY` : "STATS",
      badgeCls: state.unspentSP > 0 ? "gold" : undefined,
      chips: [
        { text: `PWR ${st.power}`, cls: "dmg" },
        { text: `SPD ${st.speed}`, cls: "spd" },
        { text: `ENR ${st.energy}`, cls: "hp" },
        { text: `LCK ${st.luck}`, cls: "gold" },
      ],
      bodyHtml: `Each level awards <b class="tm-sp">+3 SP</b>, raising <b>Accuracy</b> (${Math.round(st.accuracy * 100)}%) &amp; <b>CC</b> (${Math.round(st.ccChance * 100)}%). Parry: <b class="tm-gold">${Math.round(st.parryChance * 100)}%</b>.`,
      footText: state.unspentSP > 0 ? "Tap badge to allocate Stat Points" : "Tap badge to inspect full expanded Stats Sheet",
    };
  }

  function closeBuffInfoPop() {
    activeBuffInfoKey = null;
    lastBuffPopSig = "";
    buffInfoPop.hidden = true;
  }

  function closeHudInfoPop() {
    activeHudTipKey = null;
    activeHudTipAnchorX = null;
    lastHudTipSig = "";
    hudInfoPop.hidden = true;
  }

  function renderBuffInfoPop() {
    if (!activeBuffInfoKey) return;
    if (viewport.classList.contains("inv-open")) {
      closeBuffInfoPop();
      return;
    }
    const spec = getBuffTooltipSpec(activeBuffInfoKey);
    if (!spec) {
      closeBuffInfoPop();
      return;
    }
    const html = renderRpgTipHtml(spec);
    if (html === lastBuffPopSig && !buffInfoPop.hidden) return;
    lastBuffPopSig = html;
    buffInfoPop.style.setProperty("--rt-accent", spec.accent);
    buffInfoPop.innerHTML = html;
    buffInfoPop.hidden = false;
  }

  function positionHudInfoPop() {
    if (hudInfoPop.hidden) return;
    const vpRect = viewport.getBoundingClientRect();
    const popW = hudInfoPop.offsetWidth || 256;
    const desiredX = activeHudTipAnchorX ?? vpRect.width / 2;
    const clampedX = Math.max(popW / 2 + 7, Math.min(vpRect.width - popW / 2 - 7, desiredX));
    hudInfoPop.style.left = `${Math.round(clampedX)}px`;
    if (viewport.classList.contains("landscape")) {
      const topAnchor = activeHudTipKey === "level" || activeHudTipKey === "food" || activeHudTipKey === "drink";
      hudInfoPop.style.top = topAnchor ? "64px" : "auto";
      hudInfoPop.style.bottom = topAnchor ? "auto" : "54px";
      return;
    }
    hudInfoPop.style.top = "";
    const hudBottom = hudLowerEl ? Math.max(140, Math.round(hudLowerEl.offsetHeight + 8)) : 176;
    hudInfoPop.style.bottom = `${hudBottom}px`;
  }

  function renderHudInfoPop() {
    if (!activeHudTipKey) return;
    if (viewport.classList.contains("inv-open")) {
      closeHudInfoPop();
      return;
    }
    const spec = getHudTooltipSpec(activeHudTipKey);
    const html = renderRpgTipHtml(spec);
    if (html !== lastHudTipSig || hudInfoPop.hidden) {
      lastHudTipSig = html;
      hudInfoPop.style.setProperty("--rt-accent", spec.accent);
      hudInfoPop.innerHTML = html;
      hudInfoPop.hidden = false;
      positionHudInfoPop();
    }
  }

  function openBuffInfoPop(key: string) {
    if (!getBuffTooltipSpec(key)) return;
    closeHudInfoPop();
    activeBuffInfoKey = key;
    lastBuffPopSig = "";
    suppressBuffPopDismissUntil = performance.now() + 260;
    renderBuffInfoPop();
    sfx.play("ui_click", 0.65);
  }

  function openHudInfoPop(key: HudTipKey, anchorEl: HTMLElement) {
    closeBuffInfoPop();
    const vpRect = viewport.getBoundingClientRect();
    const r = anchorEl.getBoundingClientRect();
    activeHudTipKey = key;
    activeHudTipAnchorX = r.left - vpRect.left + r.width / 2;
    lastHudTipSig = "";
    suppressHudTipDismissUntil = performance.now() + 320;
    suppressHudClickUntil = performance.now() + 650;
    renderHudInfoPop();
    sfx.play("ui_click", 0.65);
  }

  const HUD_TIP_TARGETS: readonly { key: HudTipKey; el: HTMLElement }[] = [
    { key: "goldshot", el: goldShotBtn },
    { key: "lantern", el: lanternBtn },
    { key: "food", el: foodBtn },
    { key: "drink", el: drinkBtn },
    { key: "potion", el: potionBtn },
    { key: "w1", el: w1Btn },
    { key: "w2", el: w2Btn },
    { key: "rescue", el: rescueBtn },
    { key: "grace", el: gracePillEl },
    { key: "gold", el: goldPillEl },
    { key: "level", el: lvlBoxBtn },
  ];

  function hitTestHudTipTarget(clientX: number, clientY: number): { key: HudTipKey; el: HTMLElement } | null {
    if (viewport.classList.contains("inv-open") || !runOverEl.hidden || !unlockPopWrap.hidden) return null;
    for (const entry of HUD_TIP_TARGETS) {
      if (entry.el.hidden || entry.el.inert || entry.el.offsetParent === null) continue;
      const r = entry.el.getBoundingClientRect();
      if (clientX >= r.left - 2 && clientX <= r.right + 2 && clientY >= r.top - 2 && clientY <= r.bottom + 2) {
        return entry;
      }
    }
    return null;
  }

  // Capture-phase long-press detector so even disabled/locked/on-cooldown HUD buttons open tooltips without falling through to canvas
  viewport.addEventListener(
    "pointerdown",
    e => {
      if ((e.target as Element).closest("#hud-editor")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!hudInfoPop.hidden && hudInfoPop.contains(e.target as Node)) return;
      const hit = hitTestHudTipTarget(e.clientX, e.clientY);
      if (!hit) return;

      // Prevent disabled HUD buttons from passing taps through onto the 3D ground behind the HUD
      if ((hit.el as HTMLButtonElement).disabled) {
        e.stopPropagation();
      }

      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      let fired = false;
      const timer = window.setTimeout(() => {
        fired = true;
        openHudInfoPop(hit.key, hit.el);
      }, 250);

      const cleanup = () => {
        window.clearTimeout(timer);
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onEnd, true);
        window.removeEventListener("pointercancel", onEnd, true);
      };
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (!fired && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 12) cleanup();
      };
      const onEnd = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (fired) {
          suppressHudClickUntil = performance.now() + 360;
          ev.preventDefault();
          ev.stopPropagation();
        }
        cleanup();
      };
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onEnd, true);
      window.addEventListener("pointercancel", onEnd, true);
    },
    true
  );

  viewport.addEventListener(
    "click",
    e => {
      if (performance.now() < suppressHudClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );

  statusBarEl.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const item = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-status-key]");
    const key = item?.dataset.statusKey;
    if (!key) return;
    e.stopPropagation();
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const timer = window.setTimeout(() => {
      openBuffInfoPop(key);
    }, 250);
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) cleanup();
    };
    const onEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  });

  buffInfoPop.addEventListener("pointerdown", e => {
    e.stopPropagation();
    closeBuffInfoPop();
  });
  hudInfoPop.addEventListener("pointerdown", e => {
    e.stopPropagation();
    closeHudInfoPop();
  });
  window.addEventListener("pointerdown", () => {
    const now = performance.now();
    if (activeBuffInfoKey && now >= suppressBuffPopDismissUntil) {
      closeBuffInfoPop();
    }
    if (activeHudTipKey && now >= suppressHudTipDismissUntil) {
      closeHudInfoPop();
    }
  });

  function renderStatusChips() {
    const chips: { key: string; icon: string; pct: number; gold?: boolean; debuff?: boolean; timeLabel?: string }[] = [];
    if (state.goldShotsOn) chips.push({ key: "gs", icon: "./hud/gold-shot.png", pct: 100, gold: true });
    for (const id of BUFF_RENDER_ORDER) {
      const b = getActiveBuff(state, id);
      if (!b) continue;
      const def = BUFF_DEFS[id];
      const rem = b.until - state.time;
      const icon = id === "food_regen" && state.foodRegenIcon ? state.foodRegenIcon : def.icon;
      chips.push({
        key: id,
        icon,
        pct: Math.min(100, (rem / Math.max(0.1, b.maxDur)) * 100),
        gold: def.gold || id === "well_fed",
        timeLabel: formatBuffCountdown(rem),
      });
    }
    if (state.atCamp) chips.push({ key: "camp", icon: "./hud/buff-regen.png", pct: 100 });
    if (state.atPond) chips.push({ key: "pond", icon: "./equipment/icons/weapon-rod-0.png", pct: 100 });
    if (state.autoRunPaused) chips.push({ key: "chill", icon: "./hud/stat-c-move.png", pct: 100 });

    const hero = state.hero;
    if (hero.hp > 0) {
      if (state.time < hero.stunUntil) {
        const rem = hero.stunUntil - state.time;
        chips.push({
          key: "debuff_stun",
          icon: "./hud/ab-slam.png",
          pct: Math.min(100, (rem / 2.2) * 100),
          debuff: true,
          timeLabel: formatBuffCountdown(rem),
        });
      }
      if (state.time < hero.slowUntil) {
        const rem = hero.slowUntil - state.time;
        chips.push({
          key: "debuff_slow",
          icon: "./equipment/icons/loot-slime-gel.png",
          pct: Math.min(100, (rem / 3.5) * 100),
          debuff: true,
          timeLabel: formatBuffCountdown(rem),
        });
      }
      if (state.time < hero.dotUntil && hero.dotKind) {
        const rem = hero.dotUntil - state.time;
        const dotIcon =
          hero.dotKind === "bleed"
            ? "./hud/ab-flurry.png"
            : hero.dotKind === "burn"
              ? "./hud/ab-cleave.png"
              : "./equipment/icons/loot-shroom-cap.png";
        chips.push({
          key: "debuff_dot",
          icon: dotIcon,
          pct: Math.min(100, (rem / 5.0) * 100),
          debuff: true,
          timeLabel: formatBuffCountdown(rem),
        });
      }
    }

    const sig = chips
      .map(c => `${c.key}:${c.icon}:${c.debuff ? "d" : c.gold ? "g" : ""}:${Math.round(c.pct / 5)}:${c.timeLabel ?? ""}`)
      .join("|");
    if (sig !== lastStatusSig) {
      lastStatusSig = sig;
      statusBarEl.innerHTML = chips
        .map(
          c =>
            `<div class="status-item" data-status-key="${c.key}"><div class="status-chip${c.debuff ? " debuff" : c.gold ? " gold" : ""}"><img src="${c.icon}" alt=""><i><b style="width:${c.pct}%"></b></i></div>${c.timeLabel ? `<span class="status-time">${c.timeLabel}</span>` : ""}</div>`
        )
        .join("");
    }
    renderBuffInfoPop();
  }

  // Stat allocation popup & Stats Sheet
  let spChoiceClosing = false;
  let spCloseTimer = 0;

  function spawnStatChoiceBurst(btn: HTMLElement, stat: CoreStatKey) {
    const meta = STAT_VFX_COLOR[stat];
    const rect = btn.getBoundingClientRect();
    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height / 2);
    const frag = document.createDocumentFragment();

    const ring = document.createElement("div");
    ring.className = "sp-burst-ring";
    ring.style.left = `${cx}px`;
    ring.style.top = `${cy}px`;
    ring.style.setProperty("--c", meta.hex);
    frag.appendChild(ring);

    const pop = document.createElement("div");
    pop.className = "sp-burst-pop";
    pop.textContent = `+1 ${meta.label}!`;
    pop.style.left = `${cx}px`;
    pop.style.top = `${cy - 10}px`;
    pop.style.setProperty("--c", meta.hex);
    frag.appendChild(pop);

    const count = 10;
    const spawned: HTMLElement[] = [ring, pop];
    for (let i = 0; i < count; i++) {
      const dot = document.createElement("div");
      dot.className = "sp-burst-dot";
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 34 + Math.random() * 44;
      const sz = i % 2 === 0 ? 6 : 4;
      dot.style.width = `${sz}px`;
      dot.style.height = `${sz}px`;
      dot.style.left = `${cx}px`;
      dot.style.top = `${cy}px`;
      dot.style.setProperty("--c", i % 3 === 0 ? "#fff9d6" : meta.hex);
      dot.style.setProperty("--dx", `${Math.round(Math.cos(ang) * dist)}px`);
      dot.style.setProperty("--dy", `${Math.round(Math.sin(ang) * dist)}px`);
      frag.appendChild(dot);
      spawned.push(dot);
    }
    document.body.appendChild(frag);
    window.setTimeout(() => {
      for (let i = 0; i < spawned.length; i++) spawned[i].remove();
    }, 660);
  }

  function syncSpChoiceValues(_fromLevelUp = false) {
    const st = getLiveHeroStats(state);
    spChoiceTitleEl.textContent = `LEVEL ${state.level}`;
    spChoiceLeftEl.textContent = `${state.unspentSP} SP`;
    for (const btn of spChoiceBtns) {
      const k = btn.dataset.spPick as CoreStatKey;
      const valEl = btn.querySelector<HTMLElement>(`[data-sp-val="${k}"]`);
      if (valEl) valEl.textContent = String(st[k]);
      btn.classList.remove("picked");
    }
  }

  function openSpChoiceUI(fromLevelUp = false) {
    if (state.unspentSP <= 0 || state.hero.hp <= 0 || !runOverEl.hidden) return;
    if (spCloseTimer) {
      window.clearTimeout(spCloseTimer);
      spCloseTimer = 0;
    }
    spChoiceClosing = false;
    closeStatsSheet(false);
    const wasHidden = spChoiceEl.hidden;
    syncSpChoiceValues(fromLevelUp);
    spChoiceEl.classList.remove("closing");
    spChoiceEl.hidden = false;
    if (wasHidden) sfx.playStatUiOpen();
    syncSmartUI();
  }

  function closeSpChoiceUI(playSfx = false) {
    if (spCloseTimer) {
      window.clearTimeout(spCloseTimer);
      spCloseTimer = 0;
    }
    spChoiceClosing = false;
    const wasOpen = !spChoiceEl.hidden;
    spChoiceEl.hidden = true;
    spChoiceEl.classList.remove("closing");
    if (wasOpen && playSfx) sfx.playStatUiClose();
    if (wasOpen) syncSmartUI();
  }

  function renderStatsSheet(st: ComputedStats) {
    const xpNeed = st.nextLvlExp;
    const pct = Math.max(0, Math.min(100, (state.xp / xpNeed) * 100));
    stEl.lvl.textContent = String(st.level);
    stEl.expTxt.textContent = `EXP ${Math.floor(state.xp)} / ${xpNeed}`;
    stEl.expFill.style.width = `${pct.toFixed(1)}%`;
    stEl.acc.textContent = `${(st.accuracy * 100).toFixed(1)}%`;
    stEl.ccCh.textContent = `${Math.round(st.ccChance * 100)}%`;
    stEl.atkEp.textContent = `${effectiveEpCost(st.attackEpCost, st)} EP`;

    stEl.pwr.textContent = String(st.power);
    stEl.dmgAmp.textContent = `×${st.damageAmp.toFixed(2)}`;
    stEl.crit.textContent = `${Math.round(st.critChance * 100)}%`;
    stEl.epMult.textContent = `×${st.epCostMult.toFixed(2)}`;
    stEl.pierce.textContent = `+${st.pierceCount}`;
    stEl.ccDur.textContent = `${st.ccDuration.toFixed(2)}s`;
    stEl.efctCh.textContent = `${Math.round(st.efctChance * 100)}%`;
    stEl.ccBrk.textContent = `-${Math.round(st.ccBreak * 100)}%`;

    stEl.spd.textContent = String(st.speed);
    stEl.move.textContent = `${Math.round(st.moveSpeed)}`;
    stEl.aspd.textContent = `${st.attackSpeed.toFixed(2)}/s`;
    stEl.castSpd.textContent = `×${st.castSpeed.toFixed(2)}`;
    stEl.blk.textContent = `${Math.round(st.blockChance * 100)}%`;
    stEl.ddg.textContent = `${Math.round(st.dodgeChance * 100)}%`;

    stEl.enr.textContent = String(st.energy);
    stEl.maxhp.textContent = String(st.maxHp);
    stEl.hpreg.textContent = `${st.hpRegen.toFixed(1)}/s`;
    stEl.maxep.textContent = String(st.maxEp);
    stEl.epreg.textContent = `${st.epRegen.toFixed(1)}/s`;
    stEl.efctDur.textContent = `${st.efctDuration.toFixed(1)}s`;
    stEl.abilReg.textContent = `×${st.abilityRegen.toFixed(2)}`;

    stEl.lck.textContent = String(st.luck);
    stEl.drop.textContent = `×${st.dropRateMult.toFixed(2)}`;
    stEl.rare.textContent = `×${st.rareFindMult.toFixed(2)}`;
    stEl.lckCrit.textContent = `+${(st.luck * 0.8).toFixed(1)}%`;
    stEl.lckDdg.textContent = `+${(st.luck * 0.5).toFixed(1)}%`;
    stEl.lckProc.textContent = `+${(st.luck * 0.6).toFixed(1)}%`;

    stEl.baseAtk.textContent = `${st.minBasicAtkDmg}–${st.maxBasicAtkDmg}`;
    stEl.critDmg.textContent = `×${st.critDmgMult.toFixed(2)}`;
    stEl.parry.textContent = st.parryChance > 0 ? `${(st.parryChance * 100).toFixed(1)}%` : "0%";
    stEl.blkRed.textContent = `${Math.round(st.blockDmgRdct * 100)}%`;
  }

  function openStatsSheet() {
    if (state.hero.hp <= 0 || !runOverEl.hidden) return;
    closeSpChoiceUI(false);
    renderStatsSheet(getLiveHeroStats(state));
    const wasHidden = statsSheetEl.hidden;
    statsSheetEl.hidden = false;
    if (wasHidden) sfx.playStatUiOpen();
    syncSmartUI();
  }

  function closeStatsSheet(playSfx = false) {
    const wasOpen = !statsSheetEl.hidden;
    statsSheetEl.hidden = true;
    if (wasOpen && playSfx) sfx.playStatUiClose();
    if (wasOpen) syncSmartUI();
  }

  function closeStatPopups() {
    closeSpChoiceUI(false);
    closeStatsSheet(false);
  }

  for (const btn of spChoiceBtns) {
    btn.addEventListener("pointerdown", e => e.stopPropagation());
    btn.onclick = e => {
      e.stopPropagation();
      if (spChoiceClosing || state.unspentSP <= 0) return;
      const stat = btn.dataset.spPick as CoreStatKey;
      if (!spendStatPoint(state, stat)) return;
      updateRunHud();
      onStatSpentCb?.();
      sfx.playStatChoose(stat);
      spawnStatChoiceBurst(btn, stat);
      vfx.spawnBurst(state.hero.x, state.hero.z, STAT_VFX_COLOR[stat].c4, 18, 16, new Color4(1, 0.98, 0.86, 1));
      if (invRef?.isOpen()) invRef.refresh();
      if (state.unspentSP > 0) {
        btn.classList.remove("picked");
        void btn.offsetWidth;
        btn.classList.add("picked");
        syncSpChoiceValues(false);
      } else {
        spChoiceClosing = true;
        btn.classList.add("picked");
        spChoiceEl.classList.add("closing");
        spCloseTimer = window.setTimeout(() => {
          spCloseTimer = 0;
          closeSpChoiceUI(false);
        }, 230);
      }
    };
  }
  spChoiceEl.addEventListener("pointerdown", e => e.stopPropagation());
  statsSheetEl.addEventListener("pointerdown", e => e.stopPropagation());
  stCloseBtn.onclick = e => {
    e.stopPropagation();
    closeStatsSheet(true);
  };

  parryQteBtn.addEventListener("pointerdown", e => e.stopPropagation());
  parryQteBtn.onclick = e => {
    e.stopPropagation();
    if (state.paused || state.hero.hp <= 0 || !state.parryQte || state.time >= state.parryQte.until) return;
    state.onTriggerParryCounter?.();
  };
  window.addEventListener("keydown", e => {
    if (e.code !== "KeyC" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (state.paused || state.hero.hp <= 0 || isRunOver()) return;
    if (!state.parryQte || state.time >= state.parryQte.until) return;
    e.preventDefault();
    state.onTriggerParryCounter?.();
  });

  // Food & Drink quick action slots (hidden outside Camp in Play mode; usable at Camp or anytime in Dev)
  function canEatOrDrinkAtCamp(): boolean {
    if (state.mode === "dev" || state.atCamp) return true;
    if (!campRef) return false;
    const near = campRef.nearestCampfireDist();
    return Boolean(near.spot && near.dist < 110);
  }

  function pickBestFoodForHud(): { uid: number; id: string; qty: number } | null {
    if (state.eating) {
      const eatingId = state.eating.itemId;
      const byUid = state.eating.slotUid !== undefined ? state.bag.findByUid(state.eating.slotUid) : undefined;
      if (byUid && byUid.id === eatingId && byUid.qty > 0) {
        return { uid: byUid.uid, id: byUid.id, qty: byUid.qty };
      }
      for (const slot of state.bag.slots) {
        if (slot.id === eatingId && slot.qty > 0) {
          return { uid: slot.uid, id: slot.id, qty: slot.qty };
        }
      }
    }

    const missHp = Math.max(0, state.hero.maxHp - state.hero.hp);
    const missEp = Math.max(0, state.maxEp - state.ep);
    const hpFrac = state.hero.maxHp > 0 ? missHp / state.hero.maxHp : 0;
    const epFrac = state.maxEp > 0 ? missEp / state.maxEp : 0;
    const nearFull = hpFrac < 0.12 && epFrac < 0.15;
    const hasWellFed = hasBuff(state, "well_fed");

    let best: { uid: number; id: string; qty: number } | null = null;
    let bestScore = -1;
    for (const slot of state.bag.slots) {
      if (slot.qty <= 0) continue;
      const def = LOOT[slot.id];
      if (!def?.isFood) continue;
      const hpTotal =
        def.foodRegenHpPerSec !== undefined
          ? def.foodRegenHpPerSec * FOOD_REGEN_DURATION_SEC
          : (def.healHp ?? 0);
      const epTotal =
        def.foodRegenEpPerSec !== undefined
          ? def.foodRegenEpPerSec * FOOD_REGEN_DURATION_SEC
          : (def.restoreEp ?? 0);
      const star = def.star ?? -1;
      let score: number;
      if (nearFull) {
        score =
          (def.grantsWellFed ? (hasWellFed ? 2500 : 10000) : 0) +
          (star + 1) * 120 +
          hpTotal +
          epTotal * 1.15 +
          (def.cookable ? 0 : 30);
      } else {
        const hpWeight = hpFrac > 0.05 ? 1 + hpFrac * 2.5 : 0.2;
        const epWeight = epFrac > 0.05 ? 1.2 + epFrac * 3.0 : 0.25;
        const usefulHp = Math.min(hpTotal, Math.max(missHp * 1.15, hpTotal * 0.25));
        const usefulEp = Math.min(epTotal, Math.max(missEp * 1.15, epTotal * 0.25));
        score =
          usefulHp * hpWeight +
          usefulEp * epWeight +
          (def.grantsWellFed && !hasWellFed ? 45 : 0) +
          (star + 1) * 6 +
          (def.cookable ? 0 : 8);
      }
      if (score > bestScore) {
        bestScore = score;
        best = { uid: slot.uid, id: slot.id, qty: slot.qty };
      }
    }
    return best;
  }

  function updateFoodHudSlot(atCamp = canEatOrDrinkAtCamp()) {
    const landscape = viewport.classList.contains("landscape");
    const best = atCamp ? pickBestFoodForHud() : null;
    foodBtn.hidden = !atCamp || (landscape && !best);
    foodDrinkRowEl.hidden = !atCamp || (landscape && foodBtn.hidden && drinkBtn.hidden);
    const eatProg = getEatingProgress(state);
    if (!atCamp) {
      foodBtn.classList.remove("eating");
      foodEatFillEl.hidden = true;
      return;
    }
    if (!best) {
      foodBtn.classList.add("empty");
      foodBtn.classList.remove("eating");
      foodBtn.disabled = true;
      foodEatFillEl.hidden = true;
      foodIconEl.hidden = true;
      foodEmptyEl.hidden = false;
      foodStarEl.hidden = true;
      foodCntEl.hidden = true;
      foodBtn.title = "Food Slot (empty — hunt wildlife and cook at camp)";
      return;
    }
    const def = LOOT[best.id];
    foodBtn.classList.remove("empty");
    foodBtn.disabled = state.hero.hp <= 0;
    const isEating = eatProg !== null;
    foodBtn.classList.toggle("eating", isEating);
    foodEatFillEl.hidden = !isEating;
    if (isEating) {
      foodEatFillEl.style.height = `${Math.round(Math.max(0, Math.min(1, eatProg)) * 100)}%`;
    }
    foodEmptyEl.hidden = true;
    foodIconEl.hidden = false;
    if (foodIconEl.getAttribute("src") !== def.icon) foodIconEl.src = def.icon;
    if (def.star !== undefined) {
      foodStarEl.hidden = false;
      foodStarEl.style.color = FOOD_STAR_COLORS[def.star];
      foodStarEl.textContent = `${def.star}★`;
    } else {
      foodStarEl.hidden = true;
    }
    foodCntEl.hidden = false;
    foodCntEl.textContent = `×${best.qty}`;
    foodBtn.title = isEating ? `Eating ${def.name}… (tap to cancel)` : `Eat ${def.name} (${def.description})`;
  }

  function updateDrinkHudSlot(atCamp = canEatOrDrinkAtCamp()) {
    const landscape = viewport.classList.contains("landscape");
    const best = atCamp ? state.bag.snapshot().bestDrink : null;
    drinkBtn.hidden = !atCamp || (landscape && !best);
    foodDrinkRowEl.hidden = !atCamp || (landscape && foodBtn.hidden && drinkBtn.hidden);
    if (!atCamp) return;
    if (!best) {
      drinkBtn.classList.add("empty");
      drinkBtn.disabled = true;
      drinkIconEl.hidden = true;
      drinkEmptyEl.hidden = false;
      drinkCntEl.hidden = true;
      drinkBtn.title = "Drink Slot (empty — loot Fresh Milk from Cows or Slime Gel)";
      return;
    }
    const def = LOOT[best.id];
    drinkBtn.classList.remove("empty");
    drinkBtn.disabled = state.hero.hp <= 0;
    drinkEmptyEl.hidden = true;
    drinkIconEl.hidden = false;
    if (drinkIconEl.getAttribute("src") !== def.icon) drinkIconEl.src = def.icon;
    drinkCntEl.hidden = false;
    drinkCntEl.textContent = `×${best.qty}`;
    drinkBtn.title = `Drink ${def.name} (${def.description})`;
  }

  foodBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused) return;
    if (state.eating) {
      if (cancelEatingFood(state)) {
        sfx.play("ui_click", 0.55);
        showToast("Stopped Eating", 1.2);
        updateRunHud();
      }
      return;
    }
    if (!canEatOrDrinkAtCamp()) {
      sfx.play("ui_click", 0.55);
      showToast(STRINGS.camp.eatAtCamp, 1.8);
      return;
    }
    const near = campRef?.nearestCampfireDist();
    if (state.mode === "play" && !state.atCamp && near?.spot && near.dist < 110) {
      campRef?.enterCampRest(true, near.spot);
    }
    const best = pickBestFoodForHud();
    if (!best) return;
    if (!startEatingFood(state, best.id, best.uid)) return;
    const def = LOOT[best.id];
    const eatSec = def?.eatDurationSec ?? FOOD_EAT_DURATION_SEC;
    showToast(`Eating ${tm.esc(def.name)} ${tm.sep} ${tm.sp(`${eatSec.toFixed(1)}s`)}`, 1.5, def.icon);
    updateRunHud();
  };

  drinkBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused) return;
    if (!canEatOrDrinkAtCamp()) {
      sfx.play("ui_click", 0.55);
      showToast(STRINGS.camp.eatAtCamp, 1.8);
      return;
    }
    const best = state.bag.snapshot().bestDrink;
    if (!best) return;
    const drinkGrade = qualityMult(getQuality(state.bag.findByUid(best.uid)?.meta));
    if (state.bag.removeByUid(best.uid, 1) <= 0) return;
    const def = LOOT[best.id];
    const prevEp = state.ep;
    if (def.restoreEp) state.ep = Math.min(state.maxEp, state.ep + def.restoreEp * drinkGrade);
    if (def.speedBoostSec) applyBuff(state, "haste", def.speedBoostSec);
    const gainedEp = Math.round(state.ep - prevEp);
    sfx.play("golden_potion", 0.85);
    vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(0.32, 0.82, 1, 1), 18, 14, new Color4(0.85, 0.98, 1, 1));
    vfx.spawnFloatingText(state.hero.x, 42, state.hero.z, `+${gainedEp} EP`, "gold");
    const drinkParts: string[] = [];
    if (def.restoreEp) drinkParts.push(tm.ep(`+${gainedEp} EP`));
    if (def.speedBoostSec) drinkParts.push(tm.spd(`${formatBuffDurLabel(def.speedBoostSec)} Haste`));
    showToast(drinkParts.join(` ${tm.sep} `) || tm.esc(def.name), 1.5, def.icon);
    updateBagLabel();
    updateRunHud();
    invRef?.refresh();
  };

  function applyMeterDividers(el: HTMLElement, count: number) {
    const n = Math.max(1, Math.min(10, count));
    const imgs: string[] = [];
    const pos: string[] = [];
    for (let i = 1; i <= n; i++) {
      imgs.push("linear-gradient(#0b1c08b0,#0b1c08b0)");
      pos.push(`${((i / (n + 1)) * 100).toFixed(4)}% 0`);
    }
    el.style.setProperty("--div-img", imgs.join(","));
    el.style.setProperty("--div-pos", pos.join(","));
  }

  function updateRunHud() {
    const { hero, time } = state;
    const landscape = viewport.classList.contains("landscape");
    const distInt = Math.floor(state.distanceMeters);
    const distLabel = landscape ? `${state.currentBiomeLabel}\n${distInt}m` : `${distInt}m · ${state.currentBiomeLabel}`;
    if (hudChanged("dist", distLabel)) runDistEl.textContent = distLabel;
    if (state.mode === "dev") {
      const seedHex = `#${(state.runSeed >>> 0).toString(16).toUpperCase().padStart(6, "0").slice(-6)}`;
      const seedLabel = `Seed: ${seedHex} · Ch.${state.currentChunkIndex} · ${state.currentBranchId}`;
      if (hudChanged("devSeedLbl", seedLabel)) devSeedBtn.textContent = seedLabel;
    }
    if (hudChanged("lvl", state.level)) lvlNumEl.textContent = String(state.level);
    if (hudChanged("grace", state.grace)) {
      graceCountEl.textContent = String(state.grace);
      gracePillEl.classList.toggle("no-grace", state.grace <= 0);
    }

    const hpCeil = Math.ceil(hero.hp);
    const hpPct = Math.round(Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100)) * 2) / 2;
    if (hudChanged("hpPct", hpPct)) hpFill.style.width = `${hpPct}%`;
    if (hudChanged("hpTxt", `${hpCeil}/${hero.maxHp}`)) hpText.textContent = `${hpCeil} / ${hero.maxHp}`;
    const hpDivs = Math.max(2, Math.min(10, 2 + Math.floor(((hero.maxHp - 300) / 2700) * 8)));
    if (hudChanged("hpDivs", hpDivs)) applyMeterDividers(hpBarEl, hpDivs);

    const epFloor = Math.floor(state.ep);
    const epPct = Math.round(Math.max(0, Math.min(100, (state.ep / state.maxEp) * 100)) * 2) / 2;
    if (hudChanged("epPct", epPct)) epFill.style.width = `${epPct}%`;
    if (hudChanged("epTxt", `${epFloor}/${state.maxEp}`)) epText.textContent = `${epFloor} / ${state.maxEp}`;
    const epDivs = Math.max(1, Math.min(9, 1 + Math.floor(((state.maxEp - 50) / 450) * 8)));
    if (hudChanged("epDivs", epDivs)) applyMeterDividers(epBarEl, epDivs);

    const xpNeed = getNextLevelExp(state.level);
    const xpPct = Math.round(Math.max(0, Math.min(100, (state.xp / xpNeed) * 100)) * 2) / 2;
    if (hudChanged("xpPct", xpPct)) {
      xpFill.style.width = `${xpPct}%`;
      xpBarEl.style.setProperty("--xp-pct", `${xpPct}%`);
    }

    const st = getLiveHeroStats(state);
    const spVisualState =
      state.unspentSP <= 0
        ? "none"
        : time < state.spPulseUntil
          ? `pulse:${state.unspentSP}`
          : `settled:${state.unspentSP}`;
    if (hudChanged("lvlSpState", spVisualState)) {
      const hasSp = state.unspentSP > 0;
      const isPulse = spVisualState.startsWith("pulse:");
      const isSettled = spVisualState.startsWith("settled:");
      lvlBoxBtn.classList.toggle("sp-pulse", isPulse);
      lvlBoxBtn.classList.toggle("sp-settled", isSettled);
      lvlSpPlusEl.hidden = !isPulse;
      if (isPulse) {
        lvlSpPlusEl.textContent = state.unspentSP > 1 ? `+${state.unspentSP}` : "+";
        lvlSpPlusEl.classList.toggle("multi", state.unspentSP > 1);
      }
      lvlBoxBtn.title = hasSp ? `Spend ${state.unspentSP} Stat Point${state.unspentSP > 1 ? "s" : ""}` : "View Bot Stats";
    }

    if (!statsSheetEl.hidden) {
      const sheetSig = `${state.level}|${Math.floor(state.xp)}/${xpNeed}|${st.power}:${st.speed}:${st.energy}:${st.luck}|${st.maxHp}:${st.maxEp}|${st.hpRegen.toFixed(1)}:${st.epRegen.toFixed(1)}|${st.moveSpeed.toFixed(1)}:${st.attackSpeed.toFixed(2)}:${st.castSpeed.toFixed(2)}:${st.parryChance.toFixed(3)}:${st.abilityRegen.toFixed(2)}`;
      if (hudChanged("statsSheetSig", sheetSig)) {
        renderStatsSheet(st);
      }
    }

    if (invRef) {
      const invSig = `${hpCeil}/${hero.maxHp}|${epFloor}/${state.maxEp}|${state.xp}/${xpNeed}|${st.power}:${st.speed}:${st.energy}:${st.luck}:${state.unspentSP}`;
      if (hudChanged("invVitals", invSig)) {
        invRef.setVitals({ hp: hero.hp, maxHp: hero.maxHp, ep: state.ep, maxEp: state.maxEp, xp: state.xp, xpNeed });
      }
    }

    const curGold = state.gold;
    const alive = hero.hp > 0;

    const gsQty = goldShotCount(state);
    const gsKnown = gsQty > 0 || state.seenTutorials.has("goldShots");
    if (hudChanged("gsKnown", gsKnown)) {
      goldShotBtn.classList.toggle("empty", !gsKnown);
      gsIconEl.hidden = !gsKnown;
      gsCostEl.hidden = !gsKnown;
      if (!gsKnown) {
        goldShotBtn.title = "Empty Slot — Buy Gold Shot packs (×5 for 20G) at Goblin Trader or craft at Camp";
      }
    }
    if (hudChanged("gsEmptyQty", gsQty <= 0)) {
      goldShotBtn.classList.toggle("no-qty", gsQty <= 0);
    }
    if (gsKnown) {
      if (hudChanged("gsQty", gsQty)) {
        gsCostEl.textContent = `×${gsQty}`;
        goldShotBtn.title = `Gold Shots: 2× attack damage (1 shot per hit · ×${gsQty} in Bag)`;
      }
    }
    const gsActive = gsKnown && state.goldShotsOn;
    if (goldShotBtn.classList.contains("active") !== gsActive) {
      goldShotBtn.classList.toggle("active", gsActive);
    }
    const gsDis = !gsKnown || !alive || (!state.goldShotsOn && gsQty <= 0);
    if (goldShotBtn.disabled !== gsDis) goldShotBtn.disabled = gsDis;

    const hasLantern = state.bag.has("loot-lantern");
    const lardQty = state.bag.count("loot-lard");
    const lanternActive = hasLantern && state.lanternLit;
    if (hudChanged("lanternOwned", hasLantern)) {
      lanternBtn.classList.toggle("empty", !hasLantern);
      lanternIconEl.hidden = !hasLantern;
      lanternCntEl.hidden = !hasLantern;
      if (!hasLantern) {
        lanternBtn.title = "Empty Slot — Find or buy Improvised Lantern to light the dark";
      }
    }
    if (hasLantern) {
      const cntTxt = lanternActive ? "ON" : `×${lardQty}`;
      if (hudChanged("lanternCnt", cntTxt)) {
        lanternCntEl.textContent = cntTxt;
        lanternBtn.title = lanternActive
          ? `Lantern ON (${lardQty} Lard) · Tap to turn off`
          : `Lantern OFF (${lardQty} Lard) · Tap to light (1 Kindling)`;
      }
    }
    if (lanternBtn.classList.contains("active") !== lanternActive) {
      lanternBtn.classList.toggle("active", lanternActive);
    }
    const lanternDis = !hasLantern || !alive;
    if (lanternBtn.disabled !== lanternDis) lanternBtn.disabled = lanternDis;

    const potUnl = state.unlockedAbilities.goldenPotion;
    const potCost = goldenPotionCost(state);
    const potRestore = goldenPotionRestore(state);
    const potCd = Math.max(0, state.potionReadyAt - time);
    const potCdHidden = potCd <= 0.05;
    const potCdText = potCdHidden ? "" : `${Math.ceil(potCd)}`;
    if (hudChanged("potUnl", potUnl)) {
      potionBtn.classList.toggle("empty", !potUnl);
      potIconEl.hidden = !potUnl;
      potCostEl.hidden = !potUnl;
      if (!potUnl) {
        potionBtn.title = "Empty Slot — Find & use the Golden Flask in your Bag to unlock";
        potCdEl.hidden = true;
      }
    }
    if (potUnl) {
      if (hudChanged("potCost", potCost)) potCostEl.textContent = `${potCost}G`;
      if (hudChanged("potTip", `${potRestore.hp}:${potRestore.ep}:${potCost}`)) {
        potionBtn.title = `Golden Potion: +${potRestore.hp} HP · +${potRestore.ep} EP (${potCost}G)`;
      }
      if (hudChanged("potCdH", `${potUnl}:${potCdHidden}`)) potCdEl.hidden = potCdHidden;
      if (!potCdHidden && hudChanged("potCdT", potCdText)) potCdEl.textContent = potCdText;
    }
    const potDis = !potUnl || !alive || !potCdHidden || curGold < potCost || (hero.hp >= hero.maxHp && state.ep >= state.maxEp);
    if (potionBtn.disabled !== potDis) potionBtn.disabled = potDis;

    const ab1 = handAbility(state, "w1");
    const ab2 = handAbility(state, "w2");
    const bagSnap = state.bag.snapshot();
    const hudArrows = isBow(hero.equipped.weapon1) ? getTotalArrowCount(state) : 0;
    const hudArrowId = getBestAvailableArrowId(state) ?? "ammo-arrow-0";

    const cd1 = Math.max(0, state.w1ReadyAt - time);
    const cd1Hidden = cd1 <= 0.05;
    const cd1Text = cd1Hidden ? "" : cd1.toFixed(1);
    const w1Id = ab1?.name ?? "";
    if (hudChanged("w1Id", w1Id)) {
      if (ab1) {
        w1Btn.classList.remove("empty");
        w1IconEl.hidden = false;
        if (w1IconEl.getAttribute("src") !== ab1.icon) w1IconEl.src = ab1.icon;
        w1Btn.title = `${ab1.name} (${effectiveEpCost(ab1.epCost, st)} EP)`;
      } else {
        w1Btn.classList.add("empty");
        w1Btn.classList.remove("ready");
        w1IconEl.hidden = true;
        w1CdEl.hidden = true;
        w1Btn.disabled = true;
        w1Btn.title = "Equip a main-hand weapon for a special skill";
      }
    }
    if (ab1) {
      const ab1Cost = effectiveEpCost(ab1.epCost, st);
      if (hudChanged("w1CdH", `${w1Id}:${cd1Hidden}`)) w1CdEl.hidden = cd1Hidden;
      if (!cd1Hidden && hudChanged("w1CdT", cd1Text)) w1CdEl.textContent = cd1Text;
      const w1Dis = !alive || !cd1Hidden || state.ep < ab1Cost || (ab1.kind === "volley" && hudArrows <= 0);
      if (w1Btn.disabled !== w1Dis) w1Btn.disabled = w1Dis;
      if (w1Btn.classList.contains("ready") !== !w1Dis) w1Btn.classList.toggle("ready", !w1Dis);
    } else if (!w1Btn.disabled) {
      w1Btn.disabled = true;
      w1Btn.classList.remove("ready");
    }

    const cd2 = Math.max(0, state.w2ReadyAt - time);
    const cd2Hidden = cd2 <= 0.05;
    const cd2Text = cd2Hidden ? "" : cd2.toFixed(1);
    const w2Icon = ab2?.kind === "shot" ? LOOT[hudArrowId].icon : (ab2?.icon ?? "");
    const w2Id = `${ab2?.name ?? ""}:${w2Icon}`;
    const w2Cnt = ab2?.kind === "shot" ? `×${hudArrows}` : "";
    if (hudChanged("w2Cnt", w2Cnt)) {
      w2CntEl.hidden = !w2Cnt;
      w2CntEl.textContent = w2Cnt;
    }
    const w2Star: 0 | 1 | 2 | 3 | null =
      ab2?.kind === "shot" && hudArrows > 0 ? (LOOT[hudArrowId]?.star ?? 0) : null;
    if (hudChanged("w2Star", w2Star ?? -1)) {
      if (w2Star !== null) {
        w2StarEl.hidden = false;
        w2StarEl.style.color = FOOD_STAR_COLORS[w2Star];
        w2StarEl.textContent = `${w2Star}★`;
      } else {
        w2StarEl.hidden = true;
      }
    }
    if (hudChanged("w2Id", w2Id)) {
      if (ab2) {
        w2Btn.classList.remove("empty");
        w2IconEl.hidden = false;
        if (w2IconEl.getAttribute("src") !== w2Icon) w2IconEl.src = w2Icon;
        w2Btn.title =
          ab2.kind === "shot"
            ? "Shot · fire an arrow at the chosen or nearest foe"
            : `${ab2.name} (${effectiveEpCost(ab2.epCost, st)} EP)`;
      } else {
        w2Btn.classList.add("empty");
        w2Btn.classList.remove("ready");
        w2IconEl.hidden = true;
        w2CdEl.hidden = true;
        w2Btn.disabled = true;
        const main2H = hero.equipped.weapon1 && ITEMS[hero.equipped.weapon1]?.twoHanded;
        w2Btn.title = main2H
          ? "Two-handed weapon equipped (regular melee attacks cleave in AoE)"
          : "Equip a second 1H weapon to dual-wield a 2nd special";
      }
    }
    if (ab2) {
      const ab2Cost = effectiveEpCost(ab2.epCost, st);
      if (hudChanged("w2CdH", `${w2Id}:${cd2Hidden}`)) w2CdEl.hidden = cd2Hidden;
      if (!cd2Hidden && hudChanged("w2CdT", cd2Text)) w2CdEl.textContent = cd2Text;
      const w2Dis = !alive || !cd2Hidden || state.ep < ab2Cost || (ab2.kind === "shot" && hudArrows <= 0);
      if (w2Btn.disabled !== w2Dis) w2Btn.disabled = w2Dis;
      if (w2Btn.classList.contains("ready") !== !w2Dis) w2Btn.classList.toggle("ready", !w2Dis);
    } else if (!w2Btn.disabled) {
      w2Btn.disabled = true;
      w2Btn.classList.remove("ready");
    }

    const syncAbilityBar = (
      hand: "w1" | "w2",
      barEl: HTMLElement,
      fillEl: HTMLElement,
      nameEl: HTMLElement,
      ab: WeaponAbility | null,
      cd: number
    ) => {
      if (!ab) {
        if (hudChanged(`${hand}BarMode`, "empty")) {
          barEl.className = "ab-bar empty";
        }
        if (hudChanged(`${hand}BarW`, 0)) fillEl.style.width = "0%";
        if (hudChanged(`${hand}BarN`, "")) nameEl.textContent = "";
        return;
      }
      if (hudChanged(`${hand}BarN`, ab.name)) nameEl.textContent = ab.name;
      const shot = state.bowShot;
      const isCasting = Boolean(
        shot &&
          shot.phase !== "recover" &&
          alive &&
          ((hand === "w1" && shot.special === "w1") ||
            (hand === "w2" && (shot.special === "w2" || (!shot.special && ab.kind === "shot"))))
      );
      let mode: "casting" | "cd" | "ready" | "low-ep";
      let pct: number;
      if (isCasting && shot) {
        mode = "casting";
        pct = Math.round(Math.max(0, Math.min(100, ((time - shot.start) / Math.max(0.05, shot.total)) * 100)));
      } else if (cd > 0.05) {
        mode = "cd";
        const effCd = effectiveCooldown(ab.cooldown, st);
        pct = Math.round(Math.max(0, Math.min(100, (cd / Math.max(0.1, effCd)) * 100)));
      } else {
        const cost = effectiveEpCost(ab.epCost, st);
        const needArrow = (ab.kind === "shot" || ab.kind === "volley") && hudArrows <= 0;
        const ready = alive && !needArrow && state.ep >= cost;
        mode = ready ? "ready" : "low-ep";
        pct = needArrow
          ? 0
          : ready
            ? 100
            : Math.round(Math.max(0, Math.min(100, (state.ep / Math.max(1, cost)) * 100)));
      }
      if (hudChanged(`${hand}BarMode`, mode)) {
        barEl.className = `ab-bar ${mode}`;
      }
      if (hudChanged(`${hand}BarW`, pct)) fillEl.style.width = `${pct}%`;
    };

    syncAbilityBar("w1", w1BarEl, w1BarFillEl, w1BarNameEl, ab1, cd1);
    syncAbilityBar("w2", w2BarEl, w2BarFillEl, w2BarNameEl, ab2, cd2);

    const resUnl = state.unlockedAbilities.rescueStrike;
    if (hudChanged("resUnl", resUnl)) {
      rescueBtn.classList.toggle("empty", !resUnl);
      rescueIconEl.hidden = !resUnl;
      rescueCdEl.hidden = true;
      rescueBtn.title = resUnl
        ? "Divine Rescue: spend 1 Grace to smite all enemies on screen (no limit)"
        : "Empty Slot — Find & use the Divine Rescue Seal in your Bag to unlock";
      if (!resUnl) {
        rescueBtn.classList.remove("ready");
        rescueBtn.disabled = true;
      }
    }
    const rescueDis = !resUnl || !alive || state.grace < 1;
    if (rescueBtn.disabled !== rescueDis) rescueBtn.disabled = rescueDis;
    if (rescueBtn.classList.contains("ready") !== !rescueDis) rescueBtn.classList.toggle("ready", !rescueDis);

    const atCampFood = canEatOrDrinkAtCamp();
    const eatProg = getEatingProgress(state);
    const eatPctKey = eatProg !== null ? Math.round(eatProg * 100) : -1;
    const hpBucket = Math.floor((hero.hp / Math.max(1, hero.maxHp)) * 10);
    const epBucket = Math.floor((state.ep / Math.max(1, state.maxEp)) * 10);
    const wellFedOn = hasBuff(state, "well_fed");
    const eatingKey = state.eating ? `${state.eating.itemId}:${eatPctKey}` : "";
    if (hudChanged("foodSlot", `${landscape}:${bagSnap.version}:${alive}:${atCampFood}:${hpBucket}:${epBucket}:${wellFedOn}:${eatingKey}`)) {
      updateFoodHudSlot(atCampFood);
    }
    if (hudChanged("drinkSlot", `${landscape}:${bagSnap.version}:${alive}:${atCampFood}`)) {
      updateDrinkHudSlot(atCampFood);
    }

    const pq = state.parryQte;
    const pqTargetAlive = !pq?.target || (pq.target.hp > 0 && !pq.target.friendly);
    if (pq && !pqTargetAlive) state.parryQte = null;
    const pqActive = Boolean(pq && pqTargetAlive && time < pq.until && alive && !state.paused);
    const pqFrac =
      pqActive && pq
        ? Math.max(0, Math.min(1, (pq.until - time) / Math.max(0.05, pq.duration)))
        : 0;
    const pqDash = (PARRY_RING_CIRC * (1 - pqFrac)).toFixed(1);
    if (hudChanged("pqShow", pqActive)) {
      parryQteBtn.hidden = !pqActive;
      syncSmartUI();
    }
    if (pqActive && hudChanged("pqDash", pqDash)) {
      parryQteArcEl.style.strokeDashoffset = pqDash;
    }

    renderStatusChips();
    renderHudInfoPop();
  }

  function toggleLantern(fromBag = false): { ok: boolean; message: string } {
    const icon = LOOT["loot-lantern"]?.icon ?? "./equipment/icons/loot-lantern.png";
    if (state.hero.hp <= 0 || state.paused) {
      return { ok: false, message: "Cannot toggle Lantern right now." };
    }
    if (!state.bag.has("loot-lantern")) {
      return { ok: false, message: "No Lantern in Bag." };
    }
    if (state.lanternLit) {
      state.lanternLit = false;
      sfx.play("ui_click", 0.7);
      updateRunHud();
      invRef?.refresh();
      showToast("Lantern OFF", 1.5, icon);
      return { ok: true, message: "Lantern turned OFF (Lard saved)" };
    }
    if (!state.bag.has("loot-lard")) {
      sfx.play("ui_click", 0.45);
      showToast("Lantern needs Lard fuel", 1.8, "./equipment/icons/loot-lard.png");
      return { ok: false, message: "Lantern needs Lard fuel to light" };
    }
    const kindlingOrder = [
      "loot-wood-scraps",
      "loot-dry-grass",
      "loot-scraps",
      "loot-scraps-2",
      "loot-scraps-3",
    ] as const;
    const kindlingId = kindlingOrder.find(id => state.bag.has(id));
    if (!kindlingId) {
      sfx.play("ui_click", 0.45);
      showToast("Lantern needs 1 Kindling to light", 1.9, icon);
      return { ok: false, message: "Needs 1 Kindling (Dry Grass / Scraps) to light" };
    }
    state.bag.removeById(kindlingId, 1);
    state.lanternLit = true;
    state.lanternWarnedNight = false;
    sfx.playFireLight();
    updateBagLabel();
    updateRunHud();
    invRef?.refresh();
    showToast(fromBag ? "Lantern ON · Tap in Bag to turn off" : "Lantern ON", 1.8, icon);
    return { ok: true, message: "Lantern ON (burning Lard)" };
  }

  lanternBtn.onclick = e => {
    e.stopPropagation();
    toggleLantern(false);
  };

  function handleInventoryConsume(lootId: string, slotUid?: number): string | { consumed: boolean; message: string } {
    const loot = LOOT[lootId];
    if (!loot) return "Used item.";
    const gradeMult = qualityMult(getQuality((slotUid !== undefined ? state.bag.findByUid(slotUid) : state.bag.slots.find(s => s.id === lootId))?.meta));
    if (loot.unlockAbility) {
      const key = loot.unlockAbility;
      if (state.unlockedAbilities[key]) {
        sfx.play("ui_click", 0.55);
        showToast(`Unlocked ${tm.sep} Sell ${tm.gold(`+${loot.sellPrice}G`)}`, 1.8, loot.icon);
        return { consumed: false, message: `Already unlocked (Sell +${loot.sellPrice}G)` };
      }
      state.unlockedAbilities[key] = true;
      sfx.play("combine_upgrade");
      updateRunHud();
      const targetBtn = key === "goldShots" ? goldShotBtn : key === "goldenPotion" ? potionBtn : rescueBtn;
      pulseHudUnlock(targetBtn);
      openUnlockPopup(loot);
      const label = loot.tutorialTitle ?? loot.name;
      showToast(`Unlocked ${tm.sp(label)}`, 1.8, loot.icon);
      return { consumed: true, message: `Unlocked ${label}` };
    }
    if (loot.isGoldShot) {
      if (state.hero.hp <= 0 || state.paused) {
        return { consumed: false, message: "Cannot toggle Gold Shots right now." };
      }
      const qty = goldShotCount(state);
      if (!state.goldShotsOn && qty <= 0) {
        showToast(STRINGS.combat.needGoldShots(), 1.4, "./hud/gold-shot.png");
        return { consumed: false, message: "No Gold Shots in Bag" };
      }
      state.goldShotsOn = !state.goldShotsOn;
      sfx.play(state.goldShotsOn ? "goldshot_charge" : "ui_click");
      if (state.goldShotsOn) vfx.spawnGoldShotChargeVfx(state.hero.x, state.hero.z);
      updateRunHud();
      showToast(
        state.goldShotsOn ? STRINGS.combat.goldShotsOn(qty) : STRINGS.combat.goldShotsOff,
        1.4,
        "./hud/gold-shot.png"
      );
      return { consumed: false, message: state.goldShotsOn ? "Gold Shots ON (2× DMG)" : "Gold Shots OFF" };
    }
    if (loot.isLantern) {
      const res = toggleLantern(true);
      return { consumed: false, message: res.message };
    }
    if (loot.grantGrace) {
      state.grace += loot.grantGrace;
      sfx.play("grace_revive", 0.65);
      updateRunHud();
      pulseHudUnlock(graceCountEl.parentElement);
      if (!state.seenTutorials.has("grace")) {
        state.seenTutorials.add("grace");
        openUnlockPopup(loot);
      }
      showToast(`${tm.grace(`+${loot.grantGrace} Grace`)} ${tm.sep} ${state.grace} Total`, 1.7, loot.icon);
      return { consumed: true, message: `+${loot.grantGrace} Grace (${state.grace})` };
    }
    if (loot.instantFishBuffSec && loot.fishBuffId) {
      if (state.hero.hp <= 0 || state.paused) {
        return { consumed: false, message: "Cannot use right now." };
      }
      applyBuff(state, loot.fishBuffId, loot.instantFishBuffSec * gradeMult);
      recalcHeroCaps(state, true);
      if (loot.healHp) {
        state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + loot.healHp * gradeMult);
      }
      if (loot.restoreEp) {
        state.ep = Math.min(state.maxEp, state.ep + loot.restoreEp * gradeMult);
        state.hero.ep = state.ep;
      }
      sfx.playEatFinish();
      vfx.spawnBurst(
        state.hero.x,
        state.hero.z,
        new Color4(0.76, 0.56, 1.0, 1),
        18,
        14,
        new Color4(1.0, 0.9, 0.45, 1)
      );
      const bTitle = BUFF_DEFS[loot.fishBuffId]?.title ?? loot.name;
      const mins = Math.round(loot.instantFishBuffSec / 60);
      const bonusTxt = loot.healHp ? `+${loot.healHp} HP` : loot.restoreEp ? `+${loot.restoreEp} EP` : "";
      updateRunHud();
      showToast(
        `${tm.gold(bTitle)} ${tm.sep} ${tm.sp(`${mins}m`)}${bonusTxt ? ` ${tm.sep} ${bonusTxt}` : ""}`,
        2.3,
        loot.icon
      );
      return { consumed: true, message: `${bTitle} (${mins}m)${bonusTxt ? ` · ${bonusTxt}` : ""}` };
    }
    if ((loot.isFood || loot.isDrink) && !canEatOrDrinkAtCamp()) {
      sfx.play("ui_click", 0.55);
      showToast(STRINGS.camp.eatAtCamp, 1.5, loot.icon);
      return { consumed: false, message: STRINGS.camp.eatAtCamp };
    }
    if (loot.isFood) {
      if (state.hero.hp <= 0 || state.paused) {
        return { consumed: false, message: "Cannot eat right now." };
      }
      if (state.eating && state.eating.itemId === lootId) {
        cancelEatingFood(state);
        sfx.play("ui_click", 0.55);
        showToast("Stopped Eating", 1.2);
        updateRunHud();
        return { consumed: false, message: "Stopped eating." };
      }
      const near = campRef?.nearestCampfireDist();
      if (state.mode === "play" && !state.atCamp && near?.spot && near.dist < 110) {
        campRef?.enterCampRest(true, near.spot);
      }
      if (!startEatingFood(state, lootId, slotUid)) {
        return { consumed: false, message: "Cannot eat right now." };
      }
      const eatSec = loot.eatDurationSec ?? FOOD_EAT_DURATION_SEC;
      showToast(`Eating ${tm.esc(loot.name)} ${tm.sep} ${tm.sp(`${eatSec.toFixed(1)}s`)}`, 1.5, loot.icon);
      updateRunHud();
      return { consumed: false, message: `Eating ${loot.name} (${eatSec.toFixed(1)}s)...` };
    }
    const plainMsgs: string[] = [];
    const richMsgs: string[] = [];
    if (loot.healHp && state.hero.hp > 0) {
      const before = state.hero.hp;
      state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + loot.healHp * gradeMult);
      const gained = Math.round(state.hero.hp - before);
      plainMsgs.push(`+${gained} HP`);
      richMsgs.push(tm.hp(`+${gained} HP`));
    }
    if (loot.restoreEp) {
      const before = state.ep;
      state.ep = Math.min(state.maxEp, state.ep + loot.restoreEp * gradeMult);
      const gained = Math.round(state.ep - before);
      plainMsgs.push(`+${gained} EP`);
      richMsgs.push(tm.ep(`+${gained} EP`));
    }
    if (loot.speedBoostSec) {
      applyBuff(state, "haste", loot.speedBoostSec);
      const lbl = `${formatBuffDurLabel(loot.speedBoostSec)} Haste`;
      plainMsgs.push(lbl);
      richMsgs.push(tm.spd(lbl));
    }
    if (loot.powerBoostSec) {
      applyBuff(state, "pwr", loot.powerBoostSec);
      const lbl = `+5 PWR (${formatBuffDurLabel(loot.powerBoostSec)})`;
      plainMsgs.push(lbl);
      richMsgs.push(tm.pwr(lbl));
    }
    sfx.play("golden_potion", 0.85);
    updateRunHud();
    showToast(richMsgs.join(` ${tm.sep} `) || tm.esc(loot.name), 1.7, loot.icon);
    return plainMsgs.join(" · ") || loot.description;
  }

  function showPermadeathModal(stashCount = 0) {
    runSummaryEl.textContent = STRINGS.run.runSummary(
      Math.floor(state.distanceMeters),
      state.stretch,
      state.level,
      state.kills
    );
    if (stashCount > 0) {
      runStashNoteEl.textContent = `Cross-Bot Heirloom Stash preserved (${stashCount}/2)`;
      runStashNoteEl.hidden = false;
    } else {
      runStashNoteEl.hidden = true;
    }
    runOverEl.hidden = false;
  }

  function hidePermadeathModal() {
    runOverEl.hidden = true;
  }

  function isRunOver(): boolean {
    return !runOverEl.hidden;
  }

  function onNewBotClick(fn: () => void) {
    newBotBtn.onclick = fn;
  }

  function toggleBagWithContext() {
    if (!invRef || !campRef) return;
    const wasOpen = invRef.isOpen();
    const near = campRef.nearestCampfireDist();
    const inCamp = Boolean(state.atCamp || (near.spot && near.dist < 110));
    const nearTrader = distTo(state.hero, state.goblinTrader) < TRADER_INTERACT_DIST;
    if (!wasOpen && state.mode === "play" && inCamp && !state.atCamp && near.spot) {
      campRef.enterCampRest(true, near.spot);
    }
    invRef.setCanEquip(state.mode === "dev" || inCamp);
    invRef.setCanTrade(state.mode === "dev" || nearTrader);
    if (!wasOpen) state.tradingWithGoblin = false;
    invRef.toggle();
    requestAnimationFrame(() => syncSmartUI());
  }

  const maxWorldZ = depth(MAP_MIN_ROW) - 36;
  const STRESS_PATTERNS: readonly ("spiral" | "ring" | "volley")[] = ["spiral", "ring", "volley"];
  let hordeStressTier: 0 | 60 | 150 = 0;
  let hordeMobRefillTimer = 0;
  let hordeBulletWaveTimer = 0;
  let hordeWaveStep = 0;

  function syncDevHordeButton() {
    devHordeBtn.textContent =
      hordeStressTier === 0
        ? "Horde Test: Off"
        : hordeStressTier === 60
          ? "Horde: 60 Mobs + Wave"
          : "Horde: 150 Mobs + 600P";
    devHordeBtn.classList.toggle("active", hordeStressTier > 0);
  }

  function clearHordeStress() {
    hordeStressTier = 0;
    hordeMobRefillTimer = 0;
    hordeBulletWaveTimer = 0;
    hordeWaveStep = 0;
    syncDevHordeButton();
    spawnerRef?.clearStressMobs();
    projectilesRef?.clear();
  }

  function isHordeStressActive(): boolean {
    return hordeStressTier > 0;
  }

  function stressEnemyOriginZ(aheadOffset: number): number {
    return state.hero.z + aheadOffset;
  }

  function cycleHordeStress() {
    const next: 0 | 60 | 150 = hordeStressTier === 0 ? 60 : hordeStressTier === 60 ? 150 : 0;
    if (next === 0) {
      clearHordeStress();
      menuPop.hidden = true;
      sfx.play("ui_click");
      showToast(`Horde Test ${tm.sep} Off`, 1.4);
      return;
    }

    hordeStressTier = next;
    hordeMobRefillTimer = 0;
    hordeBulletWaveTimer = 0;
    hordeWaveStep = 0;
    syncDevHordeButton();

    const { hero } = state;
    const enemyZ = stressEnemyOriginZ(190);
    if (next === 60) {
      spawnerRef?.spawnHordeStressWave(60);
      projectilesRef?.spawnStressBulletWave(hero.x, hero.z, "ring", 140, "hero");
      projectilesRef?.spawnStressBulletWave(hero.x, enemyZ, "volley", 80, "enemy", 2);
      showToast(`Horde Stress ${tm.sep} ${tm.pwr("60 Mobs")} + Wave`, 1.9);
    } else {
      spawnerRef?.spawnHordeStressWave(150);
      projectilesRef?.spawnStressBulletWave(hero.x, hero.z, "spiral", 320, "hero");
      projectilesRef?.spawnStressBulletWave(hero.x, enemyZ, "ring", 150, "enemy", 1);
      projectilesRef?.spawnStressBulletWave(hero.x, enemyZ, "volley", 110, "enemy", 2);
      showToast(`Horde Stress ${tm.sep} ${tm.pwr("150 Mobs")} + ${tm.sp("600P")}`, 2.1);
    }
    menuPop.hidden = true;
    sfx.play("bow_shot");
  }

  function fireDevBulletWave() {
    if (!projectilesRef) return;
    const { hero } = state;
    const enemyZ = stressEnemyOriginZ(180);
    projectilesRef.spawnStressBulletWave(hero.x, hero.z, "spiral", 340, "hero");
    projectilesRef.spawnStressBulletWave(hero.x, enemyZ, "ring", 130, "enemy", 1);
    projectilesRef.spawnStressBulletWave(hero.x, enemyZ, "volley", 130, "enemy", 2);
    menuPop.hidden = true;
    sfx.play("bow_shot");
    showToast(`Bullet Wave ${tm.sep} ${tm.sp(`${projectilesRef.getActiveCount()}P`)}`, 1.6);
  }

  function tickHordeStress(dt: number) {
    if (hordeStressTier === 0 || state.mode !== "dev" || !spawnerRef || !projectilesRef) return;
    if (state.hero.hp <= 0 || isRunOver()) return;

    hordeMobRefillTimer += dt;
    hordeBulletWaveTimer += dt;

    const { hero } = state;
    const enemyZ = stressEnemyOriginZ(190);

    if (hordeStressTier === 60) {
      if (hordeMobRefillTimer >= 1.1) {
        hordeMobRefillTimer %= 1.1;
        spawnerRef.spawnHordeStressWave(60);
      }
      if (hordeBulletWaveTimer >= 1.6) {
        hordeBulletWaveTimer %= 1.6;
        const patA = STRESS_PATTERNS[hordeWaveStep % 3];
        const patB = STRESS_PATTERNS[(hordeWaveStep + 1) % 3];
        hordeWaveStep++;
        projectilesRef.spawnStressBulletWave(hero.x, hero.z, patA, 110, "hero");
        projectilesRef.spawnStressBulletWave(hero.x, enemyZ, patB, 70, "enemy", 2);
      }
      return;
    }

    if (hordeMobRefillTimer >= 0.9) {
      hordeMobRefillTimer %= 0.9;
      spawnerRef.spawnHordeStressWave(150);
    }
    if (hordeBulletWaveTimer >= 0.75) {
      hordeBulletWaveTimer %= 0.75;
      const deficit = Math.max(0, MAX_PROJECTILES - projectilesRef.getActiveCount());
      const patA = STRESS_PATTERNS[hordeWaveStep % 3];
      const patB = STRESS_PATTERNS[(hordeWaveStep + 1) % 3];
      const enemyDmg = (hordeWaveStep & 1) === 0 ? 1 : 2;
      hordeWaveStep++;
      if (deficit >= 40) {
        const heroCount = Math.max(1, Math.round(deficit * 0.56));
        const enemyCount = Math.max(0, deficit - heroCount);
        projectilesRef.spawnStressBulletWave(hero.x, hero.z, patA, heroCount, "hero");
        if (enemyCount > 0) {
          projectilesRef.spawnStressBulletWave(hero.x, enemyZ, patB, enemyCount, "enemy", enemyDmg);
        }
      } else {
        const team: "hero" | "enemy" = (hordeWaveStep & 1) === 0 ? "hero" : "enemy";
        projectilesRef.spawnStressBulletWave(
          hero.x,
          team === "hero" ? hero.z : enemyZ,
          patA,
          90,
          team,
          team === "enemy" ? enemyDmg : undefined
        );
      }
    }
  }

  let onDevModeEnterCb: (() => void) | null = null;

  function setMode(next: "play" | "dev") {
    state.mode = next;
    modeBtn.textContent = next === "play" ? "Mode: Play" : "Mode: Dev";
    const isDev = next === "dev";
    botButton.hidden = !isDev;
    if (!isDev) botTuner?.close();
    devSeedBtn.hidden = !isDev;
    devBiomeBtn.hidden = !isDev;
    devZoomRow.hidden = !isDev;
    devCScaleRow.hidden = !isDev;
    devCScaleSub.hidden = !isDev;
    devGearBtn.hidden = !isDev;
    devHordeBtn.hidden = !isDev;
    devBulletsBtn.hidden = !isDev;
    syncDevScaleUI();
    state.devTarget = null;
    state.steerTarget = null;
    if (isDev) {
      closeUnlockPopup();
      campRef?.leaveCampForAction();
      onDevModeEnterCb?.();
    } else {
      clearHordeStress();
    }
    menuPop.hidden = true;
    sfx.play("ui_click");
    showToast(next === "play" ? STRINGS.run.playMode : STRINGS.run.devMode);
    onModeChangedCb?.();
  }

  function loadDevTestGear() {
    const { hero, bag } = state;
    hero.equipped.head = "cloth-head-3";
    hero.equipped.shoulders = "cloth-shoulders-3";
    hero.equipped.chest = "cloth-chest-3";
    hero.equipped.gloves = "cloth-hands-3";
    hero.equipped.pants = "cloth-pants-3";
    hero.equipped.boots = "cloth-boots-3";
    hero.equipped.weapon1 = "weapon-sword-1";
    hero.equipped.weapon2 = "weapon-shank-1";
    hero.equipped.back = "back-cape-2";
    hero.equipped.wings = "wings-seraph-2";
    state.quiverArrows = 0;
    state.quiverArrowId = "ammo-arrow-0";
    state.quiverQuality = 1;
    if (!hero.equippedEnchants) hero.equippedEnchants = {};
    else {
      for (const k of Object.keys(hero.equippedEnchants) as (keyof typeof hero.equippedEnchants)[]) {
        delete hero.equippedEnchants[k];
      }
    }
    invRef?.clearMarkedForSale?.();

    const entries: BagInitEntry[] = [];
    Object.assign(hero.equippedEnchants, { weapon1: 1, weapon2: 2, chest: 2, back: 3 });
    for (const k of Object.keys(hero.equippedQualities ?? {}) as (keyof NonNullable<typeof hero.equippedQualities>)[]) delete hero.equippedQualities![k];
    Object.assign((hero.equippedQualities ??= {}), { head: 2, chest: 3, weapon1: 4, back: 4 });
    entries.push({id:"weapon-sword-1",meta:{quality:4}}, {id:"weapon-sword-1",meta:{quality:3}}, {id:"weapon-sword-1",meta:{quality:2}});
    // Spawn 1 unenchanted copy of EVERY gear item (type & star level).
    for (const id of Object.keys(ITEMS)) {
      entries.push(id);
    }
    // Spawn EVERY loot/consumable/material/arrow/upcoming item in LOOT (including max-stack Chaos Gems).
    for (const loot of Object.values(LOOT)) {
      let qty = 5;
      if (loot.id === "loot-firewood") qty = 303;
      else if (loot.id === "loot-feather") qty = 1200;
      else if (loot.id === "loot-dry-grass") qty = 25;
      else if (loot.id === "loot-bronze") qty = 40;
      else if (loot.isCraftMat || loot.isKindling) qty = 102;
      else if (loot.arrowStar !== undefined) qty = 20;
      else if (loot.isBait) qty = 25;
      else if (loot.isFish) qty = 3;
      else if (loot.isGoldShot) qty = 25;
      else if (loot.isLanternFuel) qty = 15;
      else if (loot.isLantern) qty = 1;
      else if (loot.isEnchantMat) qty = 999;
      else if (loot.grantGrace) qty = 20;
      else if (loot.unlockAbility) qty = 1;
      entries.push({ id: loot.id, qty });
    }
    // Spawn every chest, fishing crate & loot bag container tier.
    for (const chestId of Object.keys(CHESTS)) {
      entries.push({ id: chestId, qty: CHESTS[chestId].kind === "crate" ? 3 : 1 });
    }

    // Ensure bag capacity comfortably holds all gear + every item + headroom to open chests.
    const needCap = Math.max(DEFAULT_BAG_CAPACITY, entries.length + 32);
    if (invRef?.setBagCapacity) invRef.setBagCapacity(needCap);
    else bag.setCapacity(needCap);
    bag.reset(entries);
    setGold(Math.max(state.gold, 250));
    state.grace = Math.max(state.grace, 3);
    state.unspentSP = Math.max(state.unspentSP, 3);
    state.spPulseUntil = state.time + 15;
    state.unlockedAbilities.goldenPotion = true;
    state.unlockedAbilities.rescueStrike = true;
    recalcHeroCaps(state, false);
    hero.hp = hero.maxHp;
    state.ep = state.maxEp;
    updateBagLabel();
    updateRunHud();
    invRef?.refresh();
    menuPop.hidden = true;
    sfx.play("equip_gear");
    void hero.sheet!.compose(hero.equipped, 0, hero.equippedEnchants);
    showToast(`All Test Gear + 999 Chaos Gems ${tm.sep} ${tm.gold("250G")}`, 1.8);
  }

  {
    const initDev = state.mode === "dev";
    modeBtn.textContent = initDev ? "Mode: Dev" : "Mode: Play";
    devSeedBtn.hidden = !initDev;
    devBiomeBtn.hidden = !initDev;
    devZoomRow.hidden = !initDev;
    devCScaleRow.hidden = !initDev;
    devCScaleSub.hidden = !initDev;
    devGearBtn.hidden = !initDev;
    devHordeBtn.hidden = !initDev;
    devBulletsBtn.hidden = !initDev;
    syncDevScaleUI();
  }

  modeBtn.onclick = () => setMode(state.mode === "play" ? "dev" : "play");
  devGearBtn.onclick = loadDevTestGear;
  devHordeBtn.onclick = cycleHordeStress;
  devBulletsBtn.onclick = fireDevBulletWave;
  tunerBtn.onclick = () => {
    hideMenuPop();
    devPerspPanel.toggle();
  };

  function bindInteractiveSystems(refs: {
    inventory: HudInventoryAdapter;
    camp: CampSystem;
    spawner: SpawnerSystem;
    projectiles: ProjectileSystem;
    onEnterDevMode?: () => void;
  }) {
    invRef = refs.inventory;
    campRef = refs.camp;
    onDevModeEnterCb = refs.onEnterDevMode ?? null;
    spawnerRef = refs.spawner;
    projectilesRef = refs.projectiles;

    bagBtn.onclick = () => {
      sfx.play("ui_click");
      menuPop.hidden = true;
      campRef?.closeNonBusyPopups();
      closeStatPopups();
      toggleBagWithContext();
    };

    lvlBoxBtn.onclick = e => {
      e.stopPropagation();
      if (state.hero.hp <= 0 || !runOverEl.hidden) return;
      menuPop.hidden = true;
      campRef?.closeNonBusyPopups();
      if (invRef?.isOpen()) {
        invRef.close();
        updateBagLabel();
      }
      if (state.unspentSP > 0) {
        if (!spChoiceEl.hidden) closeSpChoiceUI(true);
        else openSpChoiceUI(false);
      } else {
        if (!statsSheetEl.hidden) closeStatsSheet(true);
        else openStatsSheet();
      }
    };
  }

  let lastFpsUpdate = 0;
  function updateFpsReadout(nowMs: number, curFps: number, visibleMobs = 0, activeProjectiles = 0) {
    if (nowMs - lastFpsUpdate >= 450) {
      lastFpsUpdate = nowMs;
      const showHorde =
        state.mode === "dev" && (hordeStressTier > 0 || visibleMobs > 24 || activeProjectiles > 16);
      const label = showHorde ? `${curFps} FPS · ${visibleMobs}M · ${activeProjectiles}P` : `${curFps} FPS`;
      if (hudChanged("fps", label)) fpsEl.textContent = label;
    }
  }

  function handleEscapeKey(): boolean {
    if (!hudInfoPop.hidden) {
      closeHudInfoPop();
      return true;
    }
    if (!buffInfoPop.hidden) {
      closeBuffInfoPop();
      return true;
    }
    if (!unlockPopWrap.hidden) {
      closeUnlockPopup();
      return true;
    }
    if (!spChoiceEl.hidden) {
      closeSpChoiceUI(true);
      return true;
    }
    if (!statsSheetEl.hidden) {
      closeStatsSheet(true);
      return true;
    }
    return false;
  }

  function handleCanvasTapDismiss(): boolean {
    if (!statsSheetEl.hidden) {
      closeStatsSheet(true);
      return true;
    }
    return false;
  }

  return {
    hudChanged,
    getFogScale,
    getFogLabel,
    stepFogMode,
    toggleMute: toggleMuteAll,
    isMuted: () => isMutedNow,
    setMode,
    bindSettingsMirror(cbs: { onFog?: () => void; onMute?: () => void; onMode?: () => void; onStatSpent?: () => void }) {
      onFogChangedCb = cbs.onFog ?? null;
      onMuteChangedCb = cbs.onMute ?? null;
      onModeChangedCb = cbs.onMode ?? null;
      onStatSpentCb = cbs.onStatSpent ?? null;
    },
    onReturnToMainMenuClick(fn: () => void) {
      onReturnMainMenuCb = fn;
    },
    hideMenuPop,
    syncHudOffset,
    syncSmartUI,
    showToast,
    showLootToast,
    hideToastImmediate,
    tickToast,
    setPaused,
    setAutoRunPaused,
    syncAutoRunBtn,
    setGold,
    updateBagLabel,
    updateRunHud,
    closeUnlockPopup,
    isUnlockPopupOpen,
    maybeShowItemTutorial,
    openSpChoiceUI,
    closeSpChoiceUI,
    closeStatsSheet,
    closeStatPopups,
    handleInventoryConsume,
    showPermadeathModal,
    hidePermadeathModal,
    isRunOver,
    onNewBotClick,
    toggleBagWithContext,
    bindInteractiveSystems,
    tickHordeStress,
    clearHordeStress,
    isHordeStressActive,
    updateFpsReadout,
    handleEscapeKey,
    handleCanvasTapDismiss,
    bindGatherPopTap,
    syncGatherPops,
    bindCrossroadPick,
    bindDevSeedReroll,
    bindDevBiomeStep,
    bindDevResChanged,
    syncDevScaleUI,
    syncCrossroadsUI,
    triggerLocationReveal,
    hideLocationReveal,
  };
}

export type HudSystem = ReturnType<typeof createHudSystem>;
