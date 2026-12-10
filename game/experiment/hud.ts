import { Color4 } from "@babylonjs/core/Maths/math.color";
import { sfx } from "./audio";
import { type CampSystem, FOOD_STAR_COLORS } from "./camp";
import { STRINGS } from "./data/strings";
import { LOOT, type LootDef, isBow } from "./equipment";
import { TRADER_INTERACT_DIST } from "./spawner";
import {
  BUFF_DEFS,
  type BuffId,
  type RunState,
  applyBuff,
  distTo,
  formatBuffCountdown,
  formatBuffDurLabel,
  formatExactBuffTime,
  getActiveBuff,
  getLiveHeroStats,
  goldShotCost,
  goldenPotionCost,
  handAbility,
  recalcHeroCaps,
  spendStatPoint,
} from "./state";
import {
  type ComputedStats,
  type CoreStatKey,
  effectiveEpCost,
  getNextLevelExp,
} from "./stats";
import type { VfxSystem } from "./vfx";
import { camera } from "./world";

const FOG_MODES = ["Off", "Low", "Mid", "High"] as const;
const SOUND_ON_SVG = `<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
const SOUND_OFF_SVG = `<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;

const STAT_VFX_COLOR: Record<CoreStatKey, { hex: string; label: string; c4: Color4 }> = {
  power: { hex: "#ff594f", label: "PWR", c4: new Color4(1, 0.36, 0.3, 1) },
  speed: { hex: "#47a8ff", label: "SPD", c4: new Color4(0.32, 0.68, 1, 1) },
  energy: { hex: "#4ce664", label: "ENR", c4: new Color4(0.32, 0.92, 0.42, 1) },
  luck: { hex: "#ffd645", label: "LCK", c4: new Color4(1, 0.85, 0.28, 1) },
};

const BUFF_RENDER_ORDER: readonly BuffId[] = ["haste", "pwr", "invuln"];

export interface HudInventoryAdapter {
  isOpen: () => boolean;
  toggle: () => void;
  close: () => void;
  refresh: () => void;
  getBagCapacity: () => number;
  setGold: (gold: number) => void;
  setCanEquip: (can: boolean) => void;
  setCanTrade: (can: boolean) => void;
  setVitals: (v: { hp: number; maxHp: number; ep: number; maxEp: number; xp: number; xpNeed: number }) => void;
}

export function createHudSystem(state: RunState, vfx: VfxSystem) {
  const viewport = document.querySelector("main")!;
  const hudLowerEl = document.querySelector<HTMLElement>("#hud-lower");
  const pauseBtn = document.querySelector<HTMLButtonElement>("#pause-btn")!;
  const pauseLbl = pauseBtn.querySelector<HTMLElement>("[data-pause-lbl]")!;
  const pauseBanner = document.querySelector<HTMLButtonElement>("#pause-banner")!;
  const menuBtn = document.querySelector<HTMLButtonElement>("#menu-btn")!;
  const menuPop = document.querySelector<HTMLElement>("#menu-pop")!;
  const modeBtn = document.querySelector<HTMLButtonElement>("#mode")!;
  const devGearBtn = document.querySelector<HTMLButtonElement>("#dev-gear")!;
  const fogBtn = document.querySelector<HTMLButtonElement>("#fog")!;
  const muteBtn = document.querySelector<HTMLButtonElement>("#mute")!;
  const muteTopBtn = document.querySelector<HTMLButtonElement>("#mute-top")!;
  const muteTopLbl = muteTopBtn.querySelector<HTMLElement>("[data-mute-lbl]")!;
  const muteTopGlyph = muteTopBtn.querySelector<HTMLElement>(".m-glyph")!;
  const fpsEl = document.querySelector<HTMLElement>("#fps-readout")!;

  const campActionsEl = document.querySelector<HTMLElement>("#camp-actions")!;
  const campBtn = document.querySelector<HTMLButtonElement>("#camp-btn")!;
  const cookBtn = document.querySelector<HTMLButtonElement>("#cook-btn")!;
  const craftBtn = document.querySelector<HTMLButtonElement>("#craft-btn")!;
  const fireBtn = document.querySelector<HTMLButtonElement>("#fire-btn")!;
  const tradeBtn = document.querySelector<HTMLButtonElement>("#trade-btn")!;
  const firePopEl = document.querySelector<HTMLElement>("#fire-pop")!;
  const cookPopEl = document.querySelector<HTMLElement>("#cook-pop")!;

  const foodBtn = document.querySelector<HTMLButtonElement>("#btn-food")!;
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
  const runDistEl = document.querySelector<HTMLElement>("#run-dist")!;

  const goldShotBtn = document.querySelector<HTMLButtonElement>("#btn-goldshot")!;
  const gsIconEl = goldShotBtn.querySelector<HTMLImageElement>("[data-gs-icon]")!;
  const gsCostEl = goldShotBtn.querySelector<HTMLElement>("[data-gs-cost]")!;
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

  const castFill = document.querySelector<HTMLElement>("#cast-bar i")!;
  const castText = document.querySelector<HTMLElement>("#cast-bar span")!;
  const castNameEl = document.querySelector<HTMLElement>("#cast-name")!;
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
    atkEp: document.querySelector<HTMLElement>("#st-atk-ep")!,
    pwr: document.querySelector<HTMLElement>("#st-pwr")!,
    dmgAmp: document.querySelector<HTMLElement>("#st-dmg-amp")!,
    crit: document.querySelector<HTMLElement>("#st-crit")!,
    epMult: document.querySelector<HTMLElement>("#st-ep-mult")!,
    spd: document.querySelector<HTMLElement>("#st-spd")!,
    move: document.querySelector<HTMLElement>("#st-move")!,
    aspd: document.querySelector<HTMLElement>("#st-aspd")!,
    blk: document.querySelector<HTMLElement>("#st-blk")!,
    ddg: document.querySelector<HTMLElement>("#st-ddg")!,
    enr: document.querySelector<HTMLElement>("#st-enr")!,
    maxhp: document.querySelector<HTMLElement>("#st-maxhp")!,
    hpreg: document.querySelector<HTMLElement>("#st-hpreg")!,
    maxep: document.querySelector<HTMLElement>("#st-maxep")!,
    epreg: document.querySelector<HTMLElement>("#st-epreg")!,
    lck: document.querySelector<HTMLElement>("#st-lck")!,
    drop: document.querySelector<HTMLElement>("#st-drop")!,
    rare: document.querySelector<HTMLElement>("#st-rare")!,
    lckCrit: document.querySelector<HTMLElement>("#st-lck-crit")!,
    lckDdg: document.querySelector<HTMLElement>("#st-lck-ddg")!,
    baseAtk: document.querySelector<HTMLElement>("#st-base-atk")!,
    critDmg: document.querySelector<HTMLElement>("#st-crit-dmg")!,
    blkRed: document.querySelector<HTMLElement>("#st-blk-red")!,
  };

  const hpBarEl = document.querySelector<HTMLElement>("#hp-bar")!;
  const hpFill = document.querySelector<HTMLElement>("#hp-bar i")!;
  const hpText = document.querySelector<HTMLElement>("#hp-bar span")!;
  const epBarEl = document.querySelector<HTMLElement>("#ep-bar")!;
  const epFill = document.querySelector<HTMLElement>("#ep-bar i")!;
  const epText = document.querySelector<HTMLElement>("#ep-bar span")!;
  const xpFill = document.querySelector<HTMLElement>("#xp-bar i")!;
  const goldTextEl = document.querySelector<HTMLElement>("#gold b")!;
  const bagBtn = document.querySelector<HTMLButtonElement>("#bag")!;
  const bagCountEl = document.querySelector<HTMLElement>("#bag-count")!;
  const runOverEl = document.querySelector<HTMLElement>("#run-over")!;
  const runSummaryEl = runOverEl.querySelector<HTMLElement>("[data-summary]")!;
  const newBotBtn = document.querySelector<HTMLButtonElement>("#new-bot")!;
  const output = document.querySelector("output")!;
  const toastIcoEl = output.querySelector<HTMLImageElement>(".toast-ico")!;
  const toastStripEl = output.querySelector<HTMLElement>(".loot-strip")!;
  const toastTxtEl = output.querySelector<HTMLElement>(".toast-txt")!;

  let invRef: HudInventoryAdapter | null = null;
  let campRef: CampSystem | null = null;

  let fogModeIdx = 2;
  fogBtn.onclick = () => {
    fogModeIdx = (fogModeIdx + 1) % FOG_MODES.length;
    fogBtn.textContent = `Fog: ${FOG_MODES[fogModeIdx]}`;
    sfx.play("ui_click");
  };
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

  function syncMuteButtons(muted: boolean) {
    muteBtn.textContent = muted ? "Audio: Off" : "Audio: On";
    muteTopBtn.classList.toggle("muted", muted);
    muteTopLbl.textContent = muted ? "MUTED" : "SOUND";
    muteTopGlyph.innerHTML = muted ? SOUND_OFF_SVG : SOUND_ON_SVG;
  }
  const toggleMuteAll = () => {
    const muted = sfx.toggleMute();
    syncMuteButtons(muted);
    if (!muted) sfx.play("ui_click");
  };
  muteBtn.onclick = toggleMuteAll;
  muteTopBtn.onclick = toggleMuteAll;

  const hudCache: Record<string, string | number | boolean> = {};
  function hudChanged(key: string, val: string | number | boolean): boolean {
    if (hudCache[key] === val) return false;
    hudCache[key] = val;
    return true;
  }

  function syncHudOffset() {
    if (hudLowerEl && hudLowerEl.offsetHeight > 0) {
      viewport.style.setProperty("--hud-bottom", `${hudLowerEl.offsetHeight + 8}px`);
    }
    syncSmartUI();
  }

  function syncSmartUI() {
    const vpRect = viewport.getBoundingClientRect();
    if (vpRect.width <= 0 || vpRect.height <= 0) return;

    const hudBottom = (hudLowerEl && hudLowerEl.offsetHeight > 0 ? hudLowerEl.offsetHeight : 160) + 8;

    if (!campActionsEl.hidden) {
      const visibleBtns = [campBtn, cookBtn, craftBtn, fireBtn, tradeBtn].filter(b => !b.hidden);
      if (visibleBtns.length >= 2) {
        if (campActionsEl.classList.contains("compact")) {
          campActionsEl.classList.remove("compact");
        }
        const wrapped = campActionsEl.offsetHeight > 66 || campActionsEl.scrollWidth > vpRect.width - 14;
        if (wrapped) campActionsEl.classList.add("compact");
      } else if (campActionsEl.classList.contains("compact")) {
        campActionsEl.classList.remove("compact");
      }
    }

    if (output.hidden) return;
    const outW = output.offsetWidth || 120;
    const outH = output.offsetHeight || 42;
    const invOpen = viewport.classList.contains("inv-open");

    if (invOpen) {
      const leftStack = viewport.querySelector<HTMLElement>(".inv-left-stack");
      const shopDrawer = viewport.querySelector<HTMLElement>(".shop-drawer:not([hidden])");
      const stackRect = leftStack?.getBoundingClientRect();
      if (stackRect && stackRect.height > 0) {
        const freeAbove = stackRect.top - vpRect.top;
        const freeRight = vpRect.right - stackRect.right;
        const shopCoversRight = Boolean(shopDrawer && shopDrawer.getBoundingClientRect().height > 20);
        if (freeAbove >= outH + 14) {
          const centerX = Math.max(
            outW / 2 + 8,
            Math.min(vpRect.width - outW / 2 - 8, stackRect.left - vpRect.left + stackRect.width / 2)
          );
          output.style.left = `${Math.round(centerX)}px`;
          output.style.bottom = `${Math.round(vpRect.bottom - stackRect.top + 8)}px`;
          return;
        }
        if (!shopCoversRight && freeRight >= outW + 12) {
          const rightCenter = stackRect.right - vpRect.left + freeRight / 2;
          output.style.left = `${Math.round(Math.min(vpRect.width - outW / 2 - 6, rightCenter))}px`;
          output.style.bottom = `${Math.round(hudBottom + 16)}px`;
          return;
        }
      }
      output.style.left = `${Math.round(Math.max(outW / 2 + 8, (vpRect.width - 54) / 2))}px`;
      output.style.bottom = `${Math.round(Math.max(hudBottom + 12, vpRect.height - outH - 12))}px`;
      return;
    }

    let highestBottom = hudBottom;
    const craftPopEl = document.getElementById("craft-pop");
    for (const panel of [campActionsEl, firePopEl, cookPopEl, craftPopEl, spChoiceEl, statsSheetEl]) {
      if (!panel) continue;
      if (!panel.hidden && panel.offsetHeight > 0) {
        const pr = panel.getBoundingClientRect();
        const topFromBottom = vpRect.bottom - pr.top;
        if (topFromBottom > highestBottom) highestBottom = topFromBottom;
      }
    }
    let desiredBottom = highestBottom + 10;

    if (camera.orthoTop && camera.orthoTop > 0) {
      const dy = (state.hero.z - state.lastCamZ) * Math.SQRT1_2 + 24 * Math.SQRT1_2;
      const heroScreenY = (0.5 - dy / (2 * camera.orthoTop)) * vpRect.height;
      const outBotY = vpRect.height - desiredBottom;
      const outTopY = outBotY - outH;
      if (outTopY < heroScreenY + 24 && outBotY > heroScreenY - 38) {
        const lifted = Math.round(vpRect.height - (heroScreenY - 46));
        desiredBottom = Math.min(Math.round(vpRect.height - outH - 58), Math.max(desiredBottom, lifted));
      }
    }

    output.style.left = "50%";
    output.style.bottom = `${Math.round(Math.max(hudBottom + 6, Math.min(vpRect.height - outH - 52, desiredBottom)))}px`;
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
    toastTxtEl.textContent = text;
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

  function showLootToast(iconUrl: string, duration = 1.4) {
    if (!iconUrl) return;
    const extending =
      !output.hidden && output.classList.contains("icon-only") && lootStripItems.length > 0 && state.time < toastUntil;
    if (extending) {
      const existing = lootStripItems.find(it => it.icon === iconUrl);
      if (existing) {
        existing.count++;
      } else {
        lootStripItems.push({ icon: iconUrl, count: 1 });
        if (lootStripItems.length > 5) lootStripItems.shift();
      }
    } else {
      lootStripItems = [{ icon: iconUrl, count: 1 }];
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
    const isMoving =
      state.hero.hp > 0 &&
      !state.atCamp &&
      !state.tradingWithGoblin &&
      (state.hero.action === "move" || state.mode === "play");
    if (!state.paused && isMoving) {
      state.unlockAutoPaused = true;
      setPaused(true);
      pauseBanner.hidden = true;
    }
    unlockPopEl.classList.toggle("grace-mode", Boolean(loot.grantGrace));
    unlockIcoEl.src = loot.icon;
    unlockIcoEl.alt = loot.name;
    unlockTitleEl.textContent = loot.tutorialTitle ?? loot.name.toUpperCase();
    unlockBodyEl.textContent = loot.tutorialBody ?? loot.description;
    unlockHintEl.textContent = loot.tutorialHint ?? "";
    unlockHintEl.hidden = !loot.tutorialHint;
    unlockPopWrap.hidden = false;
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

  // Status chips & long-press info panel
  let lastStatusSig = "";
  let activeBuffInfoKey: string | null = null;
  let lastBuffPopSig = "";
  let suppressBuffPopDismissUntil = 0;

  function getBuffInfo(key: string): { title: string; icon: string; timeText: string; desc: string } | null {
    if (key === "gs" && state.goldShotsOn) {
      return {
        title: "Gold Shots",
        icon: "./hud/gold-shot.png",
        timeText: "ACTIVE",
        desc: `2× attack damage (${goldShotCost(state)}G per hit).`,
      };
    }
    if (key === "camp" && state.atCamp) {
      return {
        title: "Camp Rest",
        icon: "./hud/buff-regen.png",
        timeText: "CAMP",
        desc: "Rapid HP recovery (+25% Max HP/s) by the fire.",
      };
    }
    if (key in BUFF_DEFS) {
      const id = key as BuffId;
      const b = getActiveBuff(state, id);
      if (!b) return null;
      const def = BUFF_DEFS[id];
      return {
        title: def.title,
        icon: def.icon,
        timeText: formatExactBuffTime(b.until - state.time),
        desc: def.desc,
      };
    }
    return null;
  }

  function closeBuffInfoPop() {
    activeBuffInfoKey = null;
    lastBuffPopSig = "";
    buffInfoPop.hidden = true;
  }

  function renderBuffInfoPop() {
    if (!activeBuffInfoKey) return;
    if (viewport.classList.contains("inv-open")) {
      closeBuffInfoPop();
      return;
    }
    const info = getBuffInfo(activeBuffInfoKey);
    if (!info) {
      closeBuffInfoPop();
      return;
    }
    const sig = `${activeBuffInfoKey}:${info.timeText}:${info.desc}`;
    if (sig === lastBuffPopSig && !buffInfoPop.hidden) return;
    lastBuffPopSig = sig;
    buffInfoPop.innerHTML = `<div class="buff-pop-head"><img src="${info.icon}" alt=""><b>${info.title}</b><span class="buff-pop-time">${info.timeText}</span></div><div class="buff-pop-desc">${info.desc}</div>`;
    buffInfoPop.hidden = false;
  }

  function openBuffInfoPop(key: string) {
    if (!getBuffInfo(key)) return;
    activeBuffInfoKey = key;
    lastBuffPopSig = "";
    suppressBuffPopDismissUntil = performance.now() + 260;
    renderBuffInfoPop();
    sfx.play("ui_click", 0.65);
  }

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
    }, 260);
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
  window.addEventListener("pointerdown", () => {
    if (activeBuffInfoKey && performance.now() >= suppressBuffPopDismissUntil) {
      closeBuffInfoPop();
    }
  });

  function renderStatusChips() {
    const chips: { key: string; icon: string; pct: number; gold?: boolean; timeLabel?: string }[] = [];
    if (state.goldShotsOn) chips.push({ key: "gs", icon: "./hud/gold-shot.png", pct: 100, gold: true });
    for (const id of BUFF_RENDER_ORDER) {
      const b = getActiveBuff(state, id);
      if (!b) continue;
      const def = BUFF_DEFS[id];
      const rem = b.until - state.time;
      chips.push({
        key: id,
        icon: def.icon,
        pct: Math.min(100, (rem / Math.max(0.1, b.maxDur)) * 100),
        gold: def.gold,
        timeLabel: formatBuffCountdown(rem),
      });
    }
    if (state.atCamp) chips.push({ key: "camp", icon: "./hud/buff-regen.png", pct: 100 });

    const sig = chips.map(c => `${c.key}:${Math.round(c.pct / 5)}:${c.timeLabel ?? ""}`).join("|");
    if (sig !== lastStatusSig) {
      lastStatusSig = sig;
      statusBarEl.innerHTML = chips
        .map(
          c =>
            `<div class="status-item" data-status-key="${c.key}"><div class="status-chip${c.gold ? " gold" : ""}"><img src="${c.icon}" alt=""><i><b style="width:${c.pct}%"></b></i></div>${c.timeLabel ? `<span class="status-time">${c.timeLabel}</span>` : ""}</div>`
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
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const ring = document.createElement("div");
    ring.className = "sp-burst-ring";
    ring.style.left = `${cx}px`;
    ring.style.top = `${cy}px`;
    ring.style.setProperty("--c", meta.hex);
    document.body.appendChild(ring);
    window.setTimeout(() => ring.remove(), 480);

    const ring2 = document.createElement("div");
    ring2.className = "sp-burst-ring";
    ring2.style.left = `${cx}px`;
    ring2.style.top = `${cy}px`;
    ring2.style.animationDelay = "70ms";
    ring2.style.setProperty("--c", "#fff0a6");
    document.body.appendChild(ring2);
    window.setTimeout(() => ring2.remove(), 560);

    const pop = document.createElement("div");
    pop.className = "sp-burst-pop";
    pop.textContent = `+1 ${meta.label}!`;
    pop.style.left = `${cx}px`;
    pop.style.top = `${cy - 10}px`;
    pop.style.setProperty("--c", meta.hex);
    document.body.appendChild(pop);
    window.setTimeout(() => pop.remove(), 760);

    const count = 22;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement("div");
      dot.className = "sp-burst-dot";
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 36 + Math.random() * 52;
      const sz = i % 3 === 0 ? 7 : i % 2 === 0 ? 5 : 4;
      dot.style.width = `${sz}px`;
      dot.style.height = `${sz}px`;
      dot.style.left = `${cx}px`;
      dot.style.top = `${cy}px`;
      dot.style.setProperty("--c", i % 3 === 0 ? "#fff9d6" : meta.hex);
      dot.style.setProperty("--dx", `${Math.round(Math.cos(ang) * dist)}px`);
      dot.style.setProperty("--dy", `${Math.round(Math.sin(ang) * dist)}px`);
      document.body.appendChild(dot);
      window.setTimeout(() => dot.remove(), 580);
    }
  }

  function syncSpChoiceValues(fromLevelUp = false) {
    const st = getLiveHeroStats(state);
    spChoiceTitleEl.textContent = fromLevelUp ? `LEVEL ${state.level}` : "CHOOSE STAT";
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
    stEl.atkEp.textContent = `${effectiveEpCost(st.attackEpCost, st)} EP`;

    stEl.pwr.textContent = String(st.power);
    stEl.dmgAmp.textContent = `×${st.damageAmp.toFixed(2)}`;
    stEl.crit.textContent = `${Math.round(st.critChance * 100)}%`;
    stEl.epMult.textContent = `×${st.epCostMult.toFixed(2)}`;

    stEl.spd.textContent = String(st.speed);
    stEl.move.textContent = `${Math.round(st.moveSpeed)}`;
    stEl.aspd.textContent = `${st.attackSpeed.toFixed(2)}/s`;
    stEl.blk.textContent = `${Math.round(st.blockChance * 100)}%`;
    stEl.ddg.textContent = `${Math.round(st.dodgeChance * 100)}%`;

    stEl.enr.textContent = String(st.energy);
    stEl.maxhp.textContent = String(st.maxHp);
    stEl.hpreg.textContent = `${st.hpRegen.toFixed(1)}/s`;
    stEl.maxep.textContent = String(st.maxEp);
    stEl.epreg.textContent = `${st.epRegen.toFixed(1)}/s`;

    stEl.lck.textContent = String(st.luck);
    stEl.drop.textContent = `×${st.dropRateMult.toFixed(2)}`;
    stEl.rare.textContent = `×${st.rareFindMult.toFixed(2)}`;
    stEl.lckCrit.textContent = `+${(st.luck * 0.8).toFixed(1)}%`;
    stEl.lckDdg.textContent = `+${(st.luck * 0.5).toFixed(1)}%`;

    stEl.baseAtk.textContent = `${st.minBasicAtkDmg}–${st.maxBasicAtkDmg}`;
    stEl.critDmg.textContent = `×${st.critDmgMult.toFixed(2)}`;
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

  // Food & Drink quick action slots (visible while running, usable at Camp only)
  function canEatOrDrinkAtCamp(): boolean {
    if (state.atCamp) return true;
    if (!campRef) return false;
    const near = campRef.nearestCampfireDist();
    return Boolean(near.spot && near.dist < 110);
  }

  function updateFoodHudSlot(atCamp = canEatOrDrinkAtCamp()) {
    const best = state.bag.snapshot().bestFood;
    if (!best) {
      foodBtn.classList.add("empty");
      foodBtn.disabled = true;
      foodIconEl.hidden = true;
      foodEmptyEl.hidden = false;
      foodStarEl.hidden = true;
      foodCntEl.hidden = true;
      foodBtn.title = "Food Slot (empty — hunt pigs/wolves and cook at camp)";
      return;
    }
    const def = LOOT[best.id];
    foodBtn.classList.remove("empty");
    foodBtn.disabled = state.hero.hp <= 0 || !atCamp;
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
    foodBtn.title = atCamp
      ? `Eat ${def.name} (${def.description})`
      : `Eat at Camp — ${def.name} (${def.description})`;
  }

  function updateDrinkHudSlot(atCamp = canEatOrDrinkAtCamp()) {
    const best = state.bag.snapshot().bestDrink;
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
    drinkBtn.disabled = state.hero.hp <= 0 || !atCamp;
    drinkEmptyEl.hidden = true;
    drinkIconEl.hidden = false;
    if (drinkIconEl.getAttribute("src") !== def.icon) drinkIconEl.src = def.icon;
    drinkCntEl.hidden = false;
    drinkCntEl.textContent = `×${best.qty}`;
    drinkBtn.title = atCamp
      ? `Drink ${def.name} (${def.description})`
      : `Drink at Camp — ${def.name} (${def.description})`;
  }

  foodBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused) return;
    if (!canEatOrDrinkAtCamp()) {
      sfx.play("ui_click", 0.55);
      showToast(STRINGS.camp.eatAtCamp, 1.8);
      return;
    }
    const best = state.bag.snapshot().bestFood;
    if (!best) return;
    if (state.bag.removeByUid(best.uid, 1) <= 0) return;
    const def = LOOT[best.id];
    const prevHp = state.hero.hp;
    if (def.healHp) state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + def.healHp);
    if (def.restoreEp) state.ep = Math.min(state.maxEp, state.ep + def.restoreEp);
    const healed = Math.round(state.hero.hp - prevHp);
    sfx.play("golden_potion", 0.85);
    vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(0.45, 1, 0.55, 1), 18, 14, new Color4(1, 0.94, 0.65, 1));
    vfx.spawnFloatingText(state.hero.x, 42, state.hero.z, `+${healed} HP`, "heal");
    showToast(`Ate ${def.name}${def.star ? ` (${def.star}★)` : ""} · ${def.description}`, 1.8, def.icon);
    updateBagLabel();
    updateRunHud();
    invRef?.refresh();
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
    if (state.bag.removeByUid(best.uid, 1) <= 0) return;
    const def = LOOT[best.id];
    const prevEp = state.ep;
    if (def.restoreEp) state.ep = Math.min(state.maxEp, state.ep + def.restoreEp);
    if (def.speedBoostSec) applyBuff(state, "haste", def.speedBoostSec);
    const gainedEp = Math.round(state.ep - prevEp);
    sfx.play("golden_potion", 0.85);
    vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(0.32, 0.82, 1, 1), 18, 14, new Color4(0.85, 0.98, 1, 1));
    vfx.spawnFloatingText(state.hero.x, 42, state.hero.z, `+${gainedEp} EP`, "gold");
    showToast(`Drank ${def.name} · ${def.description}`, 1.8, def.icon);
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
    const distInt = Math.floor(state.distanceMeters);
    if (hudChanged("dist", `${distInt}:${state.stretch}`)) runDistEl.textContent = `${distInt}m · St.${state.stretch}`;
    if (hudChanged("lvl", state.level)) lvlNumEl.textContent = String(state.level);
    if (hudChanged("grace", state.grace)) graceCountEl.textContent = String(state.grace);

    const hpCeil = Math.ceil(hero.hp);
    const hpPct = Math.round(Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100)) * 2) / 2;
    if (hudChanged("hpPct", hpPct)) hpFill.style.width = `${hpPct}%`;
    if (hudChanged("hpTxt", `${hpCeil}/${hero.maxHp}`)) hpText.textContent = `${hpCeil} / ${hero.maxHp}`;
    const hpDivs = Math.max(2, Math.min(10, 2 + Math.floor(((hero.maxHp - 100) / 900) * 8)));
    if (hudChanged("hpDivs", hpDivs)) applyMeterDividers(hpBarEl, hpDivs);

    const epFloor = Math.floor(state.ep);
    const epPct = Math.round(Math.max(0, Math.min(100, (state.ep / state.maxEp) * 100)) * 2) / 2;
    if (hudChanged("epPct", epPct)) epFill.style.width = `${epPct}%`;
    if (hudChanged("epTxt", `${epFloor}/${state.maxEp}`)) epText.textContent = `${epFloor} / ${state.maxEp}`;
    const epDivs = Math.max(1, Math.min(9, 1 + Math.floor(((state.maxEp - 50) / 450) * 8)));
    if (hudChanged("epDivs", epDivs)) applyMeterDividers(epBarEl, epDivs);

    const xpNeed = getNextLevelExp(state.level);
    const xpPct = Math.round(Math.max(0, Math.min(100, (state.xp / xpNeed) * 100)) * 2) / 2;
    if (hudChanged("xpPct", xpPct)) xpFill.style.width = `${xpPct}%`;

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
      const sheetSig = `${state.level}|${Math.floor(state.xp)}/${xpNeed}|${st.power}:${st.speed}:${st.energy}:${st.luck}|${st.maxHp}:${st.maxEp}|${st.moveSpeed.toFixed(1)}:${st.attackSpeed.toFixed(2)}`;
      if (hudChanged("statsSheetSig", sheetSig)) {
        renderStatsSheet(st);
      }
    }

    if (invRef?.isOpen()) {
      const invSig = `${hpCeil}/${hero.maxHp}|${epFloor}/${state.maxEp}|${state.xp}/${xpNeed}|${st.power}:${st.speed}:${st.energy}:${st.luck}:${state.unspentSP}`;
      if (hudChanged("invVitals", invSig)) {
        invRef.setVitals({ hp: hero.hp, maxHp: hero.maxHp, ep: state.ep, maxEp: state.maxEp, xp: state.xp, xpNeed });
      }
    }

    const curGold = state.gold;
    const alive = hero.hp > 0;

    const gsUnl = state.unlockedAbilities.goldShots;
    const gsCost = goldShotCost(state);
    if (hudChanged("gsUnl", gsUnl)) {
      goldShotBtn.classList.toggle("empty", !gsUnl);
      gsIconEl.hidden = !gsUnl;
      gsCostEl.hidden = !gsUnl;
      goldShotBtn.title = gsUnl
        ? "Gold Shots: 2× damage for gold per hit"
        : "Empty Slot — Find & use the Gold Shots Relic in your Bag to unlock";
      if (!gsUnl) {
        goldShotBtn.classList.remove("active");
        goldShotBtn.disabled = true;
      }
    }
    if (gsUnl) {
      if (hudChanged("gsCost", gsCost)) gsCostEl.textContent = `${gsCost}G`;
      if (hudChanged("gsOn", `${gsUnl}:${state.goldShotsOn}`)) goldShotBtn.classList.toggle("active", state.goldShotsOn);
      const gsDis = !alive || (!state.goldShotsOn && curGold < gsCost);
      if (hudChanged("gsDis", `${gsUnl}:${gsDis}`)) goldShotBtn.disabled = gsDis;
    }

    const potUnl = state.unlockedAbilities.goldenPotion;
    const potCost = goldenPotionCost(state);
    const potCd = Math.max(0, state.potionReadyAt - time);
    const potCdHidden = potCd <= 0.05;
    const potCdText = potCdHidden ? "" : `${Math.ceil(potCd)}`;
    if (hudChanged("potUnl", potUnl)) {
      potionBtn.classList.toggle("empty", !potUnl);
      potIconEl.hidden = !potUnl;
      potCostEl.hidden = !potUnl;
      potionBtn.title = potUnl
        ? "Golden Potion: restore HP & EP for gold"
        : "Empty Slot — Find & use the Golden Flask in your Bag to unlock";
      if (!potUnl) {
        potCdEl.hidden = true;
        potionBtn.disabled = true;
      }
    }
    if (potUnl) {
      if (hudChanged("potCost", potCost)) potCostEl.textContent = `${potCost}G`;
      if (hudChanged("potCdH", `${potUnl}:${potCdHidden}`)) potCdEl.hidden = potCdHidden;
      if (!potCdHidden && hudChanged("potCdT", potCdText)) potCdEl.textContent = potCdText;
      const potDis = !alive || !potCdHidden || curGold < potCost || (hero.hp >= hero.maxHp && state.ep >= state.maxEp);
      if (hudChanged("potDis", `${potUnl}:${potDis}`)) potionBtn.disabled = potDis;
    }

    const ab1 = handAbility(state, "w1");
    const ab2 = handAbility(state, "w2");
    const bagSnap = state.bag.snapshot();
    const hudArrows = isBow(hero.equipped.weapon1) ? bagSnap.arrowCount : 0;
    const hudArrowId = bagSnap.bestArrowId ?? "ammo-arrow-0";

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
      if (hudChanged("w1Dis", `${w1Id}:${w1Dis}`)) {
        w1Btn.disabled = w1Dis;
        w1Btn.classList.toggle("ready", !w1Dis);
      }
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
        w2Btn.title = "Equip a second weapon to dual-wield a 2nd special";
      }
    }
    if (ab2) {
      const ab2Cost = effectiveEpCost(ab2.epCost, st);
      if (hudChanged("w2CdH", `${w2Id}:${cd2Hidden}`)) w2CdEl.hidden = cd2Hidden;
      if (!cd2Hidden && hudChanged("w2CdT", cd2Text)) w2CdEl.textContent = cd2Text;
      const w2Dis = !alive || !cd2Hidden || state.ep < ab2Cost || (ab2.kind === "shot" && hudArrows <= 0);
      if (hudChanged("w2Dis", `${w2Id}:${w2Dis}`)) {
        w2Btn.disabled = w2Dis;
        w2Btn.classList.toggle("ready", !w2Dis);
      }
    }

    const activeHand = state.lastCastHand === "w2" && ab2 ? "w2" : ab1 ? "w1" : ab2 ? "w2" : null;
    const activeAb = activeHand === "w1" ? ab1 : activeHand === "w2" ? ab2 : null;
    const activeCd = activeHand === "w1" ? cd1 : activeHand === "w2" ? cd2 : 0;
    if (activeAb) {
      if (hudChanged("castN", activeAb.name)) castNameEl.textContent = activeAb.name;
      if (activeCd > 0.05) {
        const pct = Math.round(Math.max(0, Math.min(100, (activeCd / Math.max(0.1, state.lastCastTotal)) * 100)));
        const txt = `${activeCd.toFixed(1)} s`;
        if (hudChanged("castW", pct)) castFill.style.width = `${pct}%`;
        if (hudChanged("castT", txt)) castText.textContent = txt;
      } else {
        const activeCost = effectiveEpCost(activeAb.epCost, st);
        const ready = state.ep >= activeCost;
        const pct = ready ? 100 : Math.round(Math.min(100, (state.ep / Math.max(1, activeCost)) * 100));
        const txt = ready ? `${activeCost} EP · READY` : `NEED ${activeCost} EP`;
        if (hudChanged("castW", pct)) castFill.style.width = `${pct}%`;
        if (hudChanged("castT", txt)) castText.textContent = txt;
      }
    } else {
      if (hudChanged("castN", "NO WEAPON SKILL")) castNameEl.textContent = "NO WEAPON SKILL";
      if (hudChanged("castW", 0)) castFill.style.width = "0%";
      if (hudChanged("castT", "—")) castText.textContent = "—";
    }

    const resUnl = state.unlockedAbilities.rescueStrike;
    const rescueUsed = state.rescueUsedStretch === state.stretch;
    if (hudChanged("resUnl", resUnl)) {
      rescueBtn.classList.toggle("empty", !resUnl);
      rescueIconEl.hidden = !resUnl;
      rescueBtn.title = resUnl
        ? "Rescue Strike: spend 1 Grace to wipe enemies on screen"
        : "Empty Slot — Find & use the Divine Rescue Seal in your Bag to unlock";
      if (!resUnl) {
        rescueCdEl.hidden = true;
        rescueBtn.classList.remove("ready");
        rescueBtn.disabled = true;
      }
    }
    if (resUnl) {
      if (hudChanged("resUsed", `${resUnl}:${rescueUsed}`)) {
        rescueCdEl.hidden = !rescueUsed;
        if (rescueUsed) rescueCdEl.textContent = "USED";
      }
      const rescueDis = !alive || state.grace < 1 || rescueUsed;
      if (hudChanged("resDis", `${resUnl}:${rescueDis}`)) {
        rescueBtn.disabled = rescueDis;
        rescueBtn.classList.toggle("ready", !rescueDis);
      }
    }

    const atCampFood = canEatOrDrinkAtCamp();
    if (hudChanged("bagSlots", `${bagSnap.version}:${alive}:${atCampFood}`)) {
      updateFoodHudSlot(atCampFood);
      updateDrinkHudSlot(atCampFood);
    }

    renderStatusChips();
  }

  function handleInventoryConsume(lootId: string): string | { consumed: boolean; message: string } {
    const loot = LOOT[lootId];
    if (!loot) return "Used item.";
    if (loot.unlockAbility) {
      const key = loot.unlockAbility;
      if (state.unlockedAbilities[key]) {
        sfx.play("ui_click", 0.55);
        const dupMsg = `${loot.name} already unlocked — sell duplicate to Goblin Trader (+${loot.sellPrice}G)`;
        showToast(dupMsg, 2.2, loot.icon);
        return { consumed: false, message: dupMsg };
      }
      state.unlockedAbilities[key] = true;
      sfx.play("combine_upgrade");
      updateRunHud();
      const targetBtn = key === "goldShots" ? goldShotBtn : key === "goldenPotion" ? potionBtn : rescueBtn;
      pulseHudUnlock(targetBtn);
      openUnlockPopup(loot);
      const msg = `Unlocked ${loot.tutorialTitle ?? loot.name}!`;
      showToast(msg, 2.2, loot.icon);
      return { consumed: true, message: msg };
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
      const msg = `Gained +${loot.grantGrace} Grace (Total: ${state.grace})`;
      showToast(msg, 2.0, loot.icon);
      return { consumed: true, message: msg };
    }
    if ((loot.isFood || loot.isDrink) && !canEatOrDrinkAtCamp()) {
      sfx.play("ui_click", 0.55);
      showToast(STRINGS.camp.eatAtCamp, 1.8, loot.icon);
      return { consumed: false, message: STRINGS.camp.eatAtCamp };
    }
    const msgs: string[] = [];
    if (loot.healHp && state.hero.hp > 0) {
      const before = state.hero.hp;
      state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + loot.healHp);
      msgs.push(`+${Math.round(state.hero.hp - before)} HP`);
    }
    if (loot.restoreEp) {
      const before = state.ep;
      state.ep = Math.min(state.maxEp, state.ep + loot.restoreEp);
      msgs.push(`+${Math.round(state.ep - before)} EP`);
    }
    if (loot.speedBoostSec) {
      applyBuff(state, "haste", loot.speedBoostSec);
      msgs.push(`${formatBuffDurLabel(loot.speedBoostSec)} Haste`);
    }
    if (loot.powerBoostSec) {
      applyBuff(state, "pwr", loot.powerBoostSec);
      msgs.push(`+5 PWR (${formatBuffDurLabel(loot.powerBoostSec)})`);
    }
    sfx.play("golden_potion", 0.85);
    updateRunHud();
    const text = `Used ${loot.name}: ${msgs.join(" · ") || loot.description}`;
    showToast(text, 2.2, loot.icon);
    return text;
  }

  function showPermadeathModal() {
    runSummaryEl.textContent = STRINGS.run.runSummary(
      Math.floor(state.distanceMeters),
      state.stretch,
      state.level,
      state.kills
    );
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
    if (!wasOpen && state.mode === "play" && inCamp && !state.atCamp && near.spot && near.spot.burnRemaining > 0) {
      campRef.enterCampRest(true, near.spot);
    }
    invRef.setCanEquip(state.mode === "dev" || inCamp);
    invRef.setCanTrade(state.mode === "dev" || nearTrader);
    if (!wasOpen) state.tradingWithGoblin = false;
    invRef.toggle();
    requestAnimationFrame(() => syncSmartUI());
  }

  function setMode(next: "play" | "dev") {
    state.mode = next;
    modeBtn.textContent = next === "play" ? "Mode: Play" : "Mode: Dev";
    devGearBtn.hidden = next !== "dev";
    state.devTarget = null;
    state.steerTarget = null;
    if (next === "dev") {
      campRef?.leaveCampForAction();
    }
    menuPop.hidden = true;
    sfx.play("ui_click");
    showToast(next === "play" ? STRINGS.run.playMode : STRINGS.run.devMode);
  }

  function loadDevTestGear() {
    const { hero, bag } = state;
    hero.equipped.head = "cloth-head-3";
    hero.equipped.shoulders = "cloth-shoulders-3";
    hero.equipped.chest = "cloth-chest-3";
    hero.equipped.gloves = "cloth-hands-3";
    hero.equipped.pants = "cloth-pants-3";
    hero.equipped.boots = "cloth-boots-3";
    hero.equipped.weapon1 = "weapon-sword-0";
    hero.equipped.weapon2 = "weapon-shank-1";
    bag.reset([
      "cloth-head-0", "cloth-shoulders-0", "cloth-chest-0", "cloth-hands-0", "cloth-pants-0", "cloth-boots-0",
      "cloth-head-1", "cloth-shoulders-1", "cloth-chest-1", "cloth-hands-1", "cloth-pants-1", "cloth-boots-1",
      "cloth-head-2", "cloth-shoulders-2", "cloth-chest-2", "cloth-hands-2", "cloth-pants-2", "cloth-boots-2",
      "cloth-head-0", "loot-bear-fur", "loot-cow-milk", "loot-slime-gel", "loot-pork-chop",
      "loot-boar-tusk", "loot-spider-silk", "loot-shroom-cap", "weapon-bow-0", "weapon-bow-1",
      "loot-leather-scraps", "loot-egg", "loot-raw-chicken",
      { id: "loot-dry-grass", qty: 2 },
      { id: "loot-grace-feather", qty: 1 },
      { id: "loot-firewood", qty: 303 },
      { id: "loot-feather", qty: 1200 },
      { id: "loot-wood-scraps", qty: 102 },
      { id: "loot-rusty-scraps", qty: 101 },
      { id: "loot-metal-scraps", qty: 102 },
      { id: "ammo-arrow-0", qty: 15 },
      { id: "ammo-arrow-2", qty: 5 },
    ]);
    setGold(Math.max(state.gold, 120));
    state.grace = Math.max(state.grace, 3);
    state.unspentSP = Math.max(state.unspentSP, 3);
    state.spPulseUntil = state.time + 15;
    state.unlockedAbilities.goldShots = true;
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
    void hero.sheet!.compose(hero.equipped);
    showToast("Loaded 3★ Cloth + Dual Weapons + All Relics + 120G");
  }

  modeBtn.onclick = () => setMode(state.mode === "play" ? "dev" : "play");
  devGearBtn.onclick = loadDevTestGear;

  function bindInteractiveSystems(refs: { inventory: HudInventoryAdapter; camp: CampSystem }) {
    invRef = refs.inventory;
    campRef = refs.camp;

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
  function updateFpsReadout(nowMs: number, curFps: number) {
    if (nowMs - lastFpsUpdate >= 450) {
      lastFpsUpdate = nowMs;
      if (hudChanged("fps", curFps)) fpsEl.textContent = `${curFps} FPS`;
    }
  }

  function handleEscapeKey(): boolean {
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

  return {
    hudChanged,
    getFogScale,
    hideMenuPop,
    syncHudOffset,
    syncSmartUI,
    showToast,
    showLootToast,
    hideToastImmediate,
    tickToast,
    setPaused,
    setGold,
    updateBagLabel,
    updateRunHud,
    closeUnlockPopup,
    isUnlockPopupOpen,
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
    updateFpsReadout,
    handleEscapeKey,
    handleCanvasTapDismiss,
  };
}

export type HudSystem = ReturnType<typeof createHudSystem>;
