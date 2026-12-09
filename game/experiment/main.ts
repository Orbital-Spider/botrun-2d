import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import {
  canvas,
  scene,
  engine,
  V,
  camera,
  depth,
  height,
  terrains,
  MAP_MIN_ROW,
  cast,
  uncast,
  upright,
  spriteMaterial,
  sunShadows,
  texture,
  trackSun,
  setupWorld,
  waitForWorldReady,
  followCamera,
  desktopPointer,
  fires,
  randomizeCampfires,
  tickCampfires,
  lightCampfire,
  FIRE_WOOD_SEC,
  FIRE_MAX_BURN_SEC,
  type FireSpot,
  resize,
  getResolutionInfo,
  stepResolution,
} from "./world";
import additions from "./library.json";
import { road } from "./ground";
import { campfire } from "./fire";
import {
  ActorSheet,
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  type DiscoveryCtx,
  type EquippedMap,
  type HudArtifactKey,
  ITEMS,
  LOOT,
  type LootDef,
  countBagSlots,
  drawPrototypeIcon,
  getItemIcon,
  getWeaponAbility,
  ARROW_DMG_BONUS,
  BOW_SHOT_ABILITY,
  bestArrowId,
  countArrows,
  getBowTiming,
  isBow,
  isCampFuel,
  isCampKindling,
  rollChestId,
  rollDestroyedScrapId,
  rollEnemyDiscoveryDrop,
  rollNpcEquipment,
  sumEquipmentStats,
} from "./equipment";
import { createInventoryUI } from "./inventory";
import { createCraftingUI } from "./crafting";
import { sfx } from "./audio";
import { attachWorldFog, createWeatherSystem } from "./weather";
import {
  type ComputedStats,
  type CoreStatAllocation,
  type CoreStatKey,
  SP_PER_LEVEL,
  computeHeroStats,
  createEmptyAllocation,
  effectiveEpCost,
  getNextLevelExp,
  rollBasicAttackDamage,
} from "./stats";

const viewport = document.querySelector("main")!;
const pauseBtn = document.querySelector<HTMLButtonElement>("#pause-btn")!;
const pauseLbl = pauseBtn.querySelector<HTMLElement>("[data-pause-lbl]")!;
const pauseBanner = document.querySelector<HTMLButtonElement>("#pause-banner")!;
const menuBtn = document.querySelector<HTMLButtonElement>("#menu-btn")!;
const menuPop = document.querySelector<HTMLElement>("#menu-pop")!;
const full = document.querySelector<HTMLButtonElement>("#fullscreen")!;
const resBtn = document.querySelector<HTMLButtonElement>("#res")!;
const modeBtn = document.querySelector<HTMLButtonElement>("#mode")!;
const devGearBtn = document.querySelector<HTMLButtonElement>("#dev-gear")!;
const nightBtn = document.querySelector<HTMLButtonElement>("#night")!;
const fogBtn = document.querySelector<HTMLButtonElement>("#fog")!;
const weatherBtn = document.querySelector<HTMLButtonElement>("#weather")!;
const lightningFlashEl = document.querySelector<HTMLElement>("#lightning-flash")!;
const FOG_MODES = ["Off", "Low", "Mid", "High"] as const;
let fogModeIdx = 2; // Default to Mid 3D world fog
fogBtn.onclick = () => {
  fogModeIdx = (fogModeIdx + 1) % FOG_MODES.length;
  fogBtn.textContent = `Fog: ${FOG_MODES[fogModeIdx]}`;
  sfx.play("ui_click");
};
const muteBtn = document.querySelector<HTMLButtonElement>("#mute")!;
const campActionsEl = document.querySelector<HTMLElement>("#camp-actions")!;
const campBtn = document.querySelector<HTMLButtonElement>("#camp-btn")!;
const campBtnLbl = campBtn.querySelector<HTMLElement>("span")!;
const cookBtn = document.querySelector<HTMLButtonElement>("#cook-btn")!;
const craftBtn = document.querySelector<HTMLButtonElement>("#craft-btn")!;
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
const SPRITE_FIRE_ROARING = "./meadow/woodland/cf68a6a9-b59d-4559-a5da-219afad286e7.png";
const SPRITE_FIRE_EMBERS = "./meadow/woodland/93630188-d917-47ba-8e0a-1092b6c8bbe2.png";
const SPRITE_FIRE_COLD = "./meadow/woodland/9286cb08-a7de-4d9e-bdc2-9af17c250a5d.png";
const SPRITE_FIREWOOD = "./equipment/icons/loot-firewood.png";
const cookPopEl = document.querySelector<HTMLElement>("#cook-pop")!;
const cookCloseBtn = document.querySelector<HTMLButtonElement>("#cook-close")!;
const cookListEl = document.querySelector<HTMLElement>("#cook-list")!;
const cookCursorEl = document.querySelector<HTMLElement>("#cook-cursor")!;
const cookActBtn = document.querySelector<HTMLButtonElement>("#cook-act")!;
const cookResultEl = document.querySelector<HTMLElement>("#cook-result")!;
const foodBtn = document.querySelector<HTMLButtonElement>("#btn-food")!;
const foodIconEl = foodBtn.querySelector<HTMLImageElement>("[data-food-icon]")!;
const foodEmptyEl = foodBtn.querySelector<HTMLElement>("[data-food-empty]")!;
const foodStarEl = foodBtn.querySelector<HTMLElement>("[data-food-star]")!;
const foodCntEl = foodBtn.querySelector<HTMLElement>("[data-food-cnt]")!;
const drinkBtn = document.querySelector<HTMLButtonElement>("#btn-drink")!;
const drinkIconEl = drinkBtn.querySelector<HTMLImageElement>("[data-drink-icon]")!;
const drinkEmptyEl = drinkBtn.querySelector<HTMLElement>("[data-drink-empty]")!;
const drinkCntEl = drinkBtn.querySelector<HTMLElement>("[data-drink-cnt]")!;
const smiteFlashEl = document.querySelector<HTMLElement>("#smite-flash")!;
const graceFlashEl = document.querySelector<HTMLElement>("#grace-flash")!;
const graceFeatherEl = document.querySelector<HTMLImageElement>("#grace-feather-fall")!;
const statusBarEl = document.querySelector<HTMLElement>("#status-bar")!;
const buffInfoPop = document.querySelector<HTMLElement>("#buff-info-pop")!;
const runDistEl = document.querySelector<HTMLElement>("#run-dist")!;

// Running HUD lower controls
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
const bagBtn = document.querySelector<HTMLButtonElement>("#bag")!;
const bagCountEl = document.querySelector<HTMLElement>("#bag-count")!;
const runOverEl = document.querySelector<HTMLElement>("#run-over")!;
const runSummaryEl = runOverEl.querySelector<HTMLElement>("[data-summary]")!;
const newBotBtn = document.querySelector<HTMLButtonElement>("#new-bot")!;
const output = document.querySelector("output")!;
const toastIcoEl = output.querySelector<HTMLImageElement>(".toast-ico")!;
const toastStripEl = output.querySelector<HTMLElement>(".loot-strip")!;
const toastTxtEl = output.querySelector<HTMLElement>(".toast-txt")!;
let smartUiCallback: (() => void) | null = null;

function syncHudOffset() {
  const hudLower = document.querySelector<HTMLElement>("#hud-lower");
  if (hudLower && hudLower.offsetHeight > 0) {
    viewport.style.setProperty("--hud-bottom", `${hudLower.offsetHeight + 8}px`);
  }
  smartUiCallback?.();
}
function updateResButton() {
  const info = getResolutionInfo();
  resBtn.textContent = `Res ${info.artWidth}×${info.artHeight}`;
  resBtn.title = `Game ${info.artWidth}×${info.artHeight} (${info.scale}× integer pixel scale · buffer ${info.renderWidth}×${info.renderHeight})`;
  syncHudOffset();
}
function updateFullscreen() {
  const active = !!document.fullscreenElement || viewport.classList.contains("expanded");
  full.textContent = active ? "Exit full screen" : "Full screen";
  full.setAttribute("aria-pressed", String(active));
  resize();
  updateResButton();
}
updateResButton();
window.addEventListener("resize", updateResButton);
// On mobile touch devices, default to fullscreen and automatically re-enter fullscreen after screen lock/unlock or app switch.
let userExitedFullscreen = false;
if (!desktopPointer.matches) {
  viewport.classList.add("expanded");
  updateFullscreen();
  const tryMobileFullscreen = () => {
    if (userExitedFullscreen || document.fullscreenElement || document.hidden) return;
    const req =
      viewport.requestFullscreen?.bind(viewport) ??
      (viewport as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen?.bind(viewport) ??
      document.documentElement.requestFullscreen?.bind(document.documentElement);
    if (!req) return;
    Promise.resolve(req()).catch(() => {});
  };
  // Keep listeners active so unlocking the phone or returning from another app restores fullscreen on the very next tap.
  window.addEventListener("touchend", tryMobileFullscreen);
  window.addEventListener("click", tryMobileFullscreen);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      if (!userExitedFullscreen) viewport.classList.add("expanded");
      tryMobileFullscreen();
    }
  });
  window.addEventListener("focus", () => {
    if (!userExitedFullscreen) viewport.classList.add("expanded");
    tryMobileFullscreen();
  });
}

// Keep mobile screens from dimming/sleeping while the game is open and visible (Screen Wake Lock API).
type WakeLockSentinelLike = {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, fn: () => void) => void;
};
type WakeLockNav = Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };
let screenWakeLock: WakeLockSentinelLike | null = null;
let wakeLockPending = false;
async function requestScreenWakeLock() {
  if (document.hidden || wakeLockPending || (screenWakeLock && !screenWakeLock.released)) return;
  const api = (navigator as WakeLockNav).wakeLock;
  if (!api?.request) return;
  wakeLockPending = true;
  try {
    const sentinel = await api.request("screen");
    screenWakeLock = sentinel;
    sentinel.addEventListener?.("release", () => {
      if (screenWakeLock === sentinel) screenWakeLock = null;
    });
  } catch {
    // Ignored when denied before gesture, in low-power mode, or on non-HTTPS LAN preview.
  } finally {
    wakeLockPending = false;
  }
}
void requestScreenWakeLock();
window.addEventListener("pointerdown", () => { void requestScreenWakeLock(); }, { passive: true });
window.addEventListener("touchend", () => { void requestScreenWakeLock(); }, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void requestScreenWakeLock();
});
window.addEventListener("focus", () => { void requestScreenWakeLock(); });
window.addEventListener("pagehide", () => {
  const lock = screenWakeLock;
  screenWakeLock = null;
  void lock?.release().catch(() => {});
});
full.onclick = async () => {
  sfx.play("ui_click");
  if (document.fullscreenElement) {
    userExitedFullscreen = true;
    await document.exitFullscreen();
  } else if (viewport.classList.contains("expanded")) {
    userExitedFullscreen = true;
    viewport.classList.remove("expanded");
  } else {
    userExitedFullscreen = false;
    try {
      await viewport.requestFullscreen();
    } catch {
      viewport.classList.add("expanded");
    }
  }
  updateFullscreen();
};
document.addEventListener("fullscreenchange", updateFullscreen);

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
const muteTopBtn = document.querySelector<HTMLButtonElement>("#mute-top")!;
const muteTopLbl = muteTopBtn.querySelector<HTMLElement>("[data-mute-lbl]")!;
const muteTopGlyph = muteTopBtn.querySelector<HTMLElement>(".m-glyph")!;
const fpsEl = document.querySelector<HTMLElement>("#fps-readout")!;
const SOUND_ON_SVG = `<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
const SOUND_OFF_SVG = `<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;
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

const atlas = new URL("../human-combat.png", import.meta.url).href;
const directions = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
const face = (x: number, z: number) => directions[(Math.round(Math.atan2(-z * Math.SQRT1_2, x) / (Math.PI / 4)) + 8) % 8];

type ClipDef = { column: number; count: number; fps: number };
type MobKind = "human" | "slime" | "wolf" | "bear" | "cow" | "pig" | "boar" | "spider" | "shroom" | "goblin_trader" | "trader_mule" | "chicken";
type Action = "idle" | "move" | "attack1" | "attack2" | "death";

interface MobSheetSpec {
  url: string;
  cols: number;
  cardSize: number;
  footY: number;
  deathLiftY?: number;
  atk2LiftY?: number;
  barY: number;
  clips: Record<Action, ClipDef>;
}

const MOB_SPECS: Record<MobKind, MobSheetSpec> = {
  human: {
    url: atlas,
    cols: 27,
    cardSize: 96,
    footY: 31 * Math.SQRT2,
    atk2LiftY: 4 * Math.SQRT2,
    barY: 70 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 6, fps: 12 },
      attack1: { column: 7, count: 6, fps: 8 },
      attack2: { column: 20, count: 7, fps: 8 },
      death: { column: 13, count: 7, fps: 8 },
    },
  },
  slime: {
    url: "./mobs/slime.png",
    cols: 25,
    cardSize: 64,
    footY: 16 * Math.SQRT2,
    deathLiftY: 2 * Math.SQRT2,
    barY: 38 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 8, fps: 10 },
      attack1: { column: 9, count: 8, fps: 11 },
      attack2: { column: 9, count: 8, fps: 11 },
      death: { column: 17, count: 8, fps: 10 },
    },
  },
  wolf: {
    url: "./mobs/wolf.png",
    cols: 23,
    cardSize: 96,
    footY: 31 * Math.SQRT2,
    barY: 69 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 6, fps: 12 },
      attack1: { column: 7, count: 8, fps: 12 },
      attack2: { column: 7, count: 8, fps: 12 },
      death: { column: 15, count: 8, fps: 10 },
    },
  },
  bear: {
    url: "./mobs/bear.png",
    cols: 22,
    cardSize: 80,
    footY: 35 * Math.SQRT2,
    barY: 76 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 6, fps: 10 },
      attack1: { column: 7, count: 7, fps: 10 },
      attack2: { column: 7, count: 7, fps: 10 },
      death: { column: 14, count: 8, fps: 9 },
    },
  },
  cow: {
    url: "./mobs/cow.png",
    cols: 21,
    cardSize: 80,
    footY: 36 * Math.SQRT2,
    deathLiftY: 4 * Math.SQRT2,
    barY: 78 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 6, fps: 8 },
      attack1: { column: 7, count: 8, fps: 10 },
      attack2: { column: 7, count: 8, fps: 10 },
      death: { column: 15, count: 6, fps: 9 },
    },
  },
  pig: {
    url: "./mobs/pig.png",
    cols: 23,
    cardSize: 64,
    footY: 14 * Math.SQRT2,
    barY: 36 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 6, fps: 11 },
      attack1: { column: 7, count: 8, fps: 11 },
      attack2: { column: 7, count: 8, fps: 11 },
      death: { column: 15, count: 8, fps: 10 },
    },
  },
  boar: {
    url: "./mobs/boar.png",
    cols: 23,
    cardSize: 72,
    footY: 18 * Math.SQRT2,
    barY: 41 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 6, fps: 12 },
      attack1: { column: 7, count: 8, fps: 12 },
      attack2: { column: 7, count: 8, fps: 12 },
      death: { column: 15, count: 8, fps: 10 },
    },
  },
  spider: {
    url: "./mobs/spider.png",
    cols: 25,
    cardSize: 72,
    footY: 20 * Math.SQRT2,
    deathLiftY: 3 * Math.SQRT2,
    barY: 48 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 8, fps: 13 },
      attack1: { column: 9, count: 8, fps: 12 },
      attack2: { column: 9, count: 8, fps: 12 },
      death: { column: 17, count: 8, fps: 10 },
    },
  },
  shroom: {
    url: "./mobs/shroom.png",
    cols: 25,
    cardSize: 64,
    footY: 17 * Math.SQRT2,
    barY: 39 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 8, fps: 10 },
      attack1: { column: 9, count: 8, fps: 11 },
      attack2: { column: 9, count: 8, fps: 11 },
      death: { column: 17, count: 8, fps: 10 },
    },
  },
  chicken: {
    url: "./mobs/chicken.png",
    cols: 7,
    cardSize: 48,
    footY: 18 * Math.SQRT2,
    barY: 39 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 6 },
      move: { column: 1, count: 6, fps: 9 },
      attack1: { column: 0, count: 1, fps: 6 },
      attack2: { column: 0, count: 1, fps: 6 },
      death: { column: 0, count: 1, fps: 6 },
    },
  },
  goblin_trader: {
    url: "./mobs/goblin-trader.png",
    cols: 7,
    cardSize: 48,
    footY: 24 * Math.SQRT2,
    barY: 46 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 6 },
      move: { column: 1, count: 6, fps: 9 },
      attack1: { column: 0, count: 1, fps: 6 },
      attack2: { column: 0, count: 1, fps: 6 },
      death: { column: 0, count: 1, fps: 6 },
    },
  },
  trader_mule: {
    url: "./mobs/trader-mule.png",
    cols: 7,
    cardSize: 52,
    footY: 24 * Math.SQRT2,
    barY: 46 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 6 },
      move: { column: 1, count: 6, fps: 8 },
      attack1: { column: 0, count: 1, fps: 6 },
      attack2: { column: 0, count: 1, fps: 6 },
      death: { column: 0, count: 1, fps: 6 },
    },
  },
};

const isAttack = (a: Action) => a === "attack1" || a === "attack2";

function makeGroundRing(name: string, hex: string, radius: number): Mesh {
  const disc = MeshBuilder.CreateDisc(name, { radius, tessellation: 24 }, scene);
  disc.rotation.x = Math.PI / 2;
  const tex = new DynamicTexture(name + " tex", { width: 32, height: 32 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 32, 32);
  ctx.strokeStyle = hex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(16, 16, 13, 0, Math.PI * 2);
  ctx.stroke();
  tex.update(true);
  const mat = new StandardMaterial(name + " mat", scene);
  mat.diffuseTexture = tex;
  mat.diffuseTexture.hasAlpha = true;
  mat.useAlphaFromDiffuseTexture = true;
  mat.opacityTexture = tex;
  mat.emissiveColor = Color3.FromHexString(hex);
  mat.disableLighting = true;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  disc.material = mat;
  disc.isPickable = false;
  disc.isVisible = false;
  return disc;
}

/** Create a pixel-crisp Lineage 2-style golden-yellow-white starburst texture for Gold Shot impacts. */
function makeStarburstTexture(name: string): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 32, height: 32 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 32, 32);
  // Outer golden rays
  ctx.strokeStyle = "#f7b529";
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(16 + Math.cos(a) * 15, 16 + Math.sin(a) * 15);
    ctx.stroke();
  }
  // Mid bright yellow cross
  ctx.strokeStyle = "#fff06b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(16, 3); ctx.lineTo(16, 29);
  ctx.moveTo(3, 16); ctx.lineTo(29, 16);
  ctx.stroke();
  // White-hot core
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(16, 16, 5.5, 0, Math.PI * 2);
  ctx.fill();
  tex.update(true);
  return tex;
}

const loadingScreen = document.querySelector<HTMLElement>("#loading-screen");
const loadingBarSegs = Array.from(document.querySelectorAll<HTMLElement>("#loading-bar .bar-seg"));
const loadingText = document.querySelector<HTMLElement>("#loading-text");
const LOAD_BAR_STEPS = [0.12, 0.35, 0.55, 0.74, 0.98];
let loadingLitCount = 0;
function setLoadProgress(pct: number, label: string) {
  let lit = 0;
  for (let i = 0; i < LOAD_BAR_STEPS.length; i++) {
    if (pct >= LOAD_BAR_STEPS[i]) lit = i + 1;
  }
  if (lit > loadingLitCount) {
    loadingLitCount = lit;
    for (let i = 0; i < loadingBarSegs.length; i++) {
      loadingBarSegs[i].classList.toggle("on", i < loadingLitCount);
    }
  }
  if (loadingText) loadingText.textContent = label;
}
function hideLoadingScreen() {
  if (!loadingScreen) return;
  loadingScreen.classList.add("fade-out");
  window.setTimeout(() => {
    loadingScreen.hidden = true;
  }, 340);
}

async function play() {
  randomizeCampfires();
  setLoadProgress(0.05, "Preparing Wildflower Meadow…");
  const animateScenery = await setupWorld(setLoadProgress);
  const baseHumanTex = texture(atlas);
  baseHumanTex.anisotropicFilteringLevel = 1;
  if (!baseHumanTex.isReady()) await new Promise<void>(resolve => baseHumanTex.onLoadObservable.addOnce(() => resolve()));

  const sharedMobTex: Partial<Record<MobKind, Texture>> = {};
  for (const kind of ["slime", "wolf", "bear", "cow", "pig", "boar", "spider", "shroom", "goblin_trader", "trader_mule", "chicken"] as const) {
    const t = texture(MOB_SPECS[kind].url);
    t.hasAlpha = true;
    t.anisotropicFilteringLevel = 1;
    t.wrapU = Texture.CLAMP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    sharedMobTex[kind] = t;
  }
  await waitForWorldReady(setLoadProgress);

  // Shared cached HP bar materials (~6 total instead of 2 duplicate StandardMaterials per actor)
  const hpBarMatCache = new Map<string, StandardMaterial>();
  function getHpBarMat(hex: string): StandardMaterial {
    let m = hpBarMatCache.get(hex);
    if (!m) {
      m = new StandardMaterial("HP_" + hex, scene);
      m.disableLighting = true;
      m.emissiveColor = Color3.FromHexString(hex);
      attachWorldFog(m);
      hpBarMatCache.set(hex, m);
    }
    return m;
  }

  function makeActor(options: {
    name: string;
    kind: MobKind;
    row: number;
    offsetX?: number;
    equipped?: EquippedMap;
    danger?: number;
    baseHp?: number;
    baseDmg?: number;
    speed?: number;
    aggro?: number;
    xp?: number;
    friendly?: boolean;
  }) {
    const spec = MOB_SPECS[options.kind];
    const mat = spriteMaterial(options.name, spec.url);
    let actorSheet: ActorSheet | null = null;
    if (options.kind === "human") {
      actorSheet = new ActorSheet(options.name, atlas);
      mat.diffuseTexture = actorSheet.texture;
    } else {
      mat.diffuseTexture = sharedMobTex[options.kind]!;
    }
    mat.disableLighting = true;
    mat.emissiveColor = new Color3(1, 1, 1);
    const mesh = upright(options.name, spec.cardSize, 0, mat);
    mesh.receiveShadows = false;
    cast(mesh);
    const baseUV = mesh.getVerticesData(VertexBuffer.UVKind)!;
    mesh.setVerticesData(VertexBuffer.UVKind, baseUV, true);
    const bar = MeshBuilder.CreatePlane(options.name + " HP", { width: 26, height: 5 }, scene);
    const fill = MeshBuilder.CreatePlane(options.name + " health", { width: 24, height: 3 }, scene);
    const barColor =
      options.name === "Player"
        ? "#67dc72"
        : options.kind === "slime" || options.kind === "shroom"
          ? "#9be25b"
          : options.kind === "cow" || options.kind === "pig" || options.kind === "chicken"
            ? "#d9c27a"
            : options.kind === "bear" || options.kind === "human"
              ? "#ef6456"
              : "#f0a452";
    for (const [part, color] of [[bar, "#141611"], [fill, barColor]] as const) {
      part.material = getHpBarMat(color);
      part.isPickable = false;
    }
    const equipped = options.equipped ?? {};
    const equipStats = sumEquipmentStats(equipped);
    const maxHp = (options.baseHp ?? 100) + equipStats.hp;
    const x = Math.max(40, Math.min(600, road(options.row) + (options.offsetX ?? 0)));
    return {
      name: options.name,
      kind: options.kind,
      spec,
      mat,
      sheet: actorSheet,
      equipped,
      equipStats,
      mesh,
      bar,
      fill,
      baseUV,
      uvBuf: new Float32Array(baseUV.length),
      cell: -1,
      spawnRow: options.row,
      /** Hit by the Bot (e.g. an arrow from outside aggro range): chase the Bot until this time. */
      provokedUntil: 0,
      offsetX: options.offsetX ?? 0,
      danger: options.danger ?? 0,
      baseHp: options.baseHp ?? 100,
      baseDmg: options.baseDmg ?? 10,
      baseSpeed: options.speed ?? 48,
      aggro: options.aggro ?? 105,
      xpReward: options.xp ?? 20,
      x,
      z: depth(options.row),
      hp: maxHp,
      maxHp,
      dir: "south",
      action: "idle" as Action,
      start: 0,
      next: 0,
      respawnAt: 0,
      hitFlashUntil: 0,
      sprinting: false,
      animPhase: 0,
      animScale: 1,
      wanderX: x,
      wanderZ: depth(options.row),
      wanderNext: 1.5 + Math.random() * 5,
      wandering: false,
      friendly: Boolean(options.friendly),
    };
  }
  type Actor = ReturnType<typeof makeActor>;

  // Core run state
  let mode: "play" | "dev" = "play";
  let paused = false;
  let stretch = 1;
  let distanceMeters = 0;
  let lastRow = 3380;
  let level = 1;
  let xp = 0;
  let unspentSP = 0;
  let spPulseUntil = 0;
  let spChoiceClosing = false;
  let spCloseTimer = 0;
  let allocatedStats: CoreStatAllocation = createEmptyAllocation();
  let grace = 0;
  let kills = 0;
  let ep = 50;
  let maxEp = 50;
  let heroStats!: ComputedStats;
  let lastBuffSig = "";
  const unlockedAbilities: Record<HudArtifactKey, boolean> = {
    goldShots: false,
    goldenPotion: false,
    rescueStrike: false,
  };
  const seenTutorials = new Set<string>();
  let goldShotsOn = false;
  let potionReadyAt = 0;
  let w1ReadyAt = 0;
  let w2ReadyAt = 0;
  // Bow stop-to-shoot: aim → draw → release → recover. The arrow is spent on release; steering cancels for free.
  let bowShot: {
    target: ReturnType<typeof makeActor>;
    phase: "aim" | "draw" | "recover";
    until: number;
    /** Aim + draw progress for the brown shot bar under the Bot. */
    start: number;
    total: number;
    /** Weapon special (Piercing Shot) fired on release instead of a plain arrow. */
    special?: "w1" | "w2";
  } | null = null;
  const flyingArrows: { target: ReturnType<typeof makeActor>; hitAt: number; bonus: number }[] = [];
  let lastCastHand: "w1" | "w2" = "w1";
  let lastCastTotal = 1;
  let rescueUsedStretch = 0;
  let hasteUntil = 0;
  let hasteMaxDur = 600;
  let powerBoostUntil = 0;
  let powerBoostMaxDur = 600;
  let invulnUntil = 0;
  let atCamp = false;
  let time = 0;

  function applyHasteBuff(durSec: number) {
    if (time + durSec > hasteUntil) {
      hasteUntil = time + durSec;
      hasteMaxDur = durSec;
    }
  }
  function applyPowerBuff(durSec: number) {
    if (time + durSec > powerBoostUntil) {
      powerBoostUntil = time + durSec;
      powerBoostMaxDur = durSec;
    }
  }
  function formatBuffDurLabel(sec: number): string {
    return sec >= 60 ? `${Math.round(sec / 60)}m` : `${sec}s`;
  }
  function formatBuffCountdown(remSec: number): string {
    if (remSec >= 60) return `${Math.ceil(remSec / 60)}m`;
    return `${Math.max(1, Math.ceil(remSec))}s`;
  }
  let lastCombat = -99;
  let shakeMag = 0;
  let lastCamX = 320;
  let lastCamZ = depth(3380);
  const maxWorldZ = depth(MAP_MIN_ROW);

  function setPaused(next: boolean) {
    paused = next;
    pauseLbl.textContent = paused ? "PLAY" : "PAUSE";
    pauseBtn.classList.toggle("paused", paused);
    pauseBanner.hidden = !paused;
    sfx.setPaused(paused);
  }
  pauseBtn.onclick = () => {
    sfx.play("ui_click");
    unlockAutoPaused = false;
    setPaused(!paused);
  };
  pauseBanner.onclick = () => {
    sfx.play("ui_click");
    setPaused(false);
  };

  const hero = makeActor({
    name: "Player",
    kind: "human",
    row: 3380,
    equipped: { weapon1: "weapon-club-0" },
    baseHp: 100,
    baseDmg: 13,
    speed: 92,
  });

  const bag: string[] = ["loot-wolf-meat", "chest-wooden", "weapon-shank-0", "loot-firewood", "loot-dry-grass"];
  const gold = document.querySelector<HTMLElement>("#gold b")!;
  const getGold = () => Math.max(0, Number(gold.textContent) || 0);
  const setGold = (val: number) => {
    const next = Math.max(0, Math.floor(val));
    gold.textContent = String(next);
    inventory.setGold(next);
  };
  const goldShotCost = () => 1 + level; // Flat cost scaling with level (per Botrun_Description.txt)
  const goldenPotionCost = () => Math.max(5, Math.round(getGold() * 0.15)); // % of current gold (min 5G)

  let bagVersion = 1;
  const updateBagLabel = () => {
    bagVersion++;
    if (!viewport.classList.contains("inv-open")) {
      bagCountEl.textContent = `${countBagSlots(bag)} / ${inventory.getBagCapacity()}`;
    }
  };

  function refreshHeroStats(): ComputedStats {
    const pwrActive = time < powerBoostUntil;
    const hasteActive = time < hasteUntil;
    const eq = hero.equipStats;
    heroStats = computeHeroStats({
      level,
      exp: xp,
      unspentSP,
      allocated: allocatedStats,
      equipStats: eq,
      hasWeapon: Boolean(hero.equipped.weapon1 || hero.equipped.weapon2),
      isDualWield: Boolean(hero.equipped.weapon1 && hero.equipped.weapon2),
      powerBuff: pwrActive ? 5 : 0,
      hasteActive,
    });
    lastBuffSig = `${pwrActive ? 1 : 0}:${hasteActive ? 1 : 0}`;
    return heroStats;
  }

  function getLiveHeroStats(): ComputedStats {
    const sig = `${time < powerBoostUntil ? 1 : 0}:${time < hasteUntil ? 1 : 0}`;
    if (!heroStats || sig !== lastBuffSig) {
      return refreshHeroStats();
    }
    return heroStats;
  }

  function recalcHeroCaps(keepRatio = false) {
    const eq = sumEquipmentStats(hero.equipped);
    hero.equipStats = eq;
    const prevMaxHp = hero.maxHp;
    const prevMaxEp = maxEp;
    const st = refreshHeroStats();
    hero.maxHp = st.maxHp;
    maxEp = st.maxEp;
    if (keepRatio) {
      if (hero.hp > 0) hero.hp = Math.max(1, Math.min(hero.maxHp, hero.hp + Math.max(0, hero.maxHp - prevMaxHp)));
      ep = Math.max(0, Math.min(maxEp, ep + Math.max(0, maxEp - prevMaxEp)));
    } else {
      hero.hp = Math.min(hero.maxHp, hero.hp);
      ep = Math.min(maxEp, ep);
    }
  }

  let toastUntil = 0;
  let lootStripItems: { icon: string; count: number }[] = [];
  let lastSmartUiAt = 0;

  /**
   * Smart, surroundings-aware adaptive UI layout:
   * - Keeps #camp-actions buttons compact and side-by-side on one clean row whenever 2+ buttons would wrap awkwardly.
   * - Positions <output> toasts above active bottom panels, outside open Inventory slots/Sell Area, and above the Bot's head if they would overlap.
   */
  function syncSmartUI() {
    const vpRect = viewport.getBoundingClientRect();
    if (vpRect.width <= 0 || vpRect.height <= 0) return;

    const hudLower = document.querySelector<HTMLElement>("#hud-lower");
    const hudBottom = (hudLower && hudLower.offsetHeight > 0 ? hudLower.offsetHeight : 160) + 8;

    // 1) Adaptive single-row layout for #camp-actions when multiple buttons are visible
    if (!campActionsEl.hidden) {
      const visibleBtns = [campBtn, cookBtn, craftBtn, fireBtn, tradeBtn].filter(b => !b.hidden);
      if (visibleBtns.length >= 2) {
        campActionsEl.classList.remove("compact");
        const wrapped = campActionsEl.offsetHeight > 66 || campActionsEl.scrollWidth > vpRect.width - 14;
        campActionsEl.classList.toggle("compact", wrapped);
      } else {
        campActionsEl.classList.remove("compact");
      }
    }

    // 2) Collision-aware positioning for active toast <output>
    if (output.hidden) return;
    const outW = output.offsetWidth || 120;
    const outH = output.offsetHeight || 42;
    const invOpen = viewport.classList.contains("inv-open");

    if (invOpen) {
      const leftStack = viewport.querySelector<HTMLElement>(".inv-left-stack");
      const shopDrawer = viewport.querySelector<HTMLElement>(".shop-drawer.open");
      const stackRect = leftStack?.getBoundingClientRect();
      if (stackRect && stackRect.height > 0) {
        const freeAbove = stackRect.top - vpRect.top;
        const freeRight = vpRect.right - stackRect.right;
        const shopCoversRight = Boolean(shopDrawer && shopDrawer.getBoundingClientRect().height > 20);
        if (freeAbove >= outH + 14) {
          // Bag-only mode: dock cleanly right above the inventory stack, never overlapping bag slots
          const centerX = Math.max(outW / 2 + 8, Math.min(vpRect.width - outW / 2 - 8, stackRect.left - vpRect.left + stackRect.width / 2));
          output.style.left = `${Math.round(centerX)}px`;
          output.style.bottom = `${Math.round(vpRect.bottom - stackRect.top + 8)}px`;
          return;
        }
        if (!shopCoversRight && freeRight >= outW + 12) {
          // Camp/Trader full-height stack: dock cleanly in the clear right strip
          const rightCenter = stackRect.right - vpRect.left + freeRight / 2;
          output.style.left = `${Math.round(Math.min(vpRect.width - outW / 2 - 6, rightCenter))}px`;
          output.style.bottom = `${Math.round(hudBottom + 16)}px`;
          return;
        }
      }
      // Fallback when both bag & shop are open: dock cleanly near top-center clear of top-right menu buttons
      output.style.left = `${Math.round(Math.max(outW / 2 + 8, (vpRect.width - 54) / 2))}px`;
      output.style.bottom = `${Math.round(Math.max(hudBottom + 12, vpRect.height - outH - 12))}px`;
      return;
    }

    // Normal gameplay / camp popups: clear the highest active bottom UI panel
    let highestBottom = hudBottom;
    const craftPopEl = document.querySelector<HTMLElement>("#craft-pop");
    for (const panel of [campActionsEl, firePopEl, cookPopEl, craftPopEl, spChoiceEl, statsSheetEl]) {
      if (!panel) continue;
      if (!panel.hidden && panel.offsetHeight > 0) {
        const pr = panel.getBoundingClientRect();
        const topFromBottom = vpRect.bottom - pr.top;
        if (topFromBottom > highestBottom) highestBottom = topFromBottom;
      }
    }
    let desiredBottom = highestBottom + 10;

    // Avoid covering the Bot: if the toast's vertical band intersects the Bot's sprite, lift cleanly above their head
    if (camera.orthoTop && camera.orthoTop > 0) {
      const dy = (hero.z - lastCamZ) * Math.SQRT1_2 + 24 * Math.SQRT1_2;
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
  smartUiCallback = syncSmartUI;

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
    toastUntil = time + duration;
    syncSmartUI();
  }

  /** Sprite-only loot pickup pill that groups rapid pickups side-by-side into one clean horizontal row. */
  function showLootToast(iconUrl: string, duration = 1.4) {
    if (!iconUrl) return;
    const extending = !output.hidden && output.classList.contains("icon-only") && lootStripItems.length > 0 && time < toastUntil;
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
    toastUntil = Math.max(toastUntil, time + duration);
    syncSmartUI();
  }

  // Visual additive multi-plane Starburst flashes for Gold Shot & Rescue Strike (pooled to avoid GPU/GC churn)
  const starTex = makeStarburstTexture("GoldShotStar");
  interface FlashSlot {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    baseSize: number;
    maxScale: number;
    rotSpeed: number;
  }
  const activeFlashes: FlashSlot[] = [];
  const flashPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireFlash(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = flashPool.pop();
    if (recycled) {
      recycled.mesh.isVisible = true;
      return recycled;
    }
    const mesh = MeshBuilder.CreatePlane("GoldFlash", { size: 1 }, scene);
    const mat = new StandardMaterial("GoldFlashMat", scene);
    mat.diffuseTexture = starTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = starTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat };
  }

  function spawnFlashCard(
    x: number,
    y: number,
    z: number,
    size: number,
    dur = 0.24,
    tint = "#fff4a8",
    maxScale = 1.15,
    initRot = 0,
    rotSpeed = 1.2,
    flat = false,
    delay = 0
  ) {
    const { mesh, mat } = acquireFlash();
    mesh.position.set(x, y, z - (flat ? 0 : 2.5));
    mesh.rotation.x = flat ? Math.PI / 2 : 0;
    mesh.rotation.z = initRot;
    mesh.scaling.set(size * 0.55, size * 0.55, 1);
    mat.emissiveColor = Color3.FromHexString(tint);
    mat.alpha = delay > 0 ? 0 : 1;
    mesh.isVisible = delay <= 0;
    activeFlashes.push({ mesh, mat, born: time + delay, dur, baseSize: size, maxScale, rotSpeed });
  }

  // True 3D Babylon.js Arcing Combat Text (pooled billboards, zero per-hit texture/mesh/material alloc)
  interface CombatText3D {
    mesh: Mesh;
    mat: StandardMaterial;
    tex: DynamicTexture;
    born: number;
    dur: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    gravity: number;
    sizeMult: number;
    peakScale: number;
    tilt: number;
  }
  const activeCombatTexts: CombatText3D[] = [];
  const combatTextPool: { mesh: Mesh; mat: StandardMaterial; tex: DynamicTexture }[] = [];
  const TEXT_TEX_W = 320;
  const TEXT_TEX_H = 112;
  const TEXT_BASE_W = 108;
  const TEXT_BASE_H = TEXT_BASE_W * (TEXT_TEX_H / TEXT_TEX_W);

  function acquireCombatText(): { mesh: Mesh; mat: StandardMaterial; tex: DynamicTexture } {
    const recycled = combatTextPool.pop();
    if (recycled) {
      recycled.mesh.isVisible = true;
      return recycled;
    }
    const tex = new DynamicTexture("DmgText3D", { width: TEXT_TEX_W, height: TEXT_TEX_H }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
    tex.hasAlpha = true;
    const mesh = MeshBuilder.CreatePlane("CombatText3D", { width: TEXT_BASE_W, height: TEXT_BASE_H }, scene);
    mesh.rotation.x = Math.PI / 4;
    mesh.renderingGroupId = 1;
    mesh.isPickable = false;
    const mat = new StandardMaterial("CombatText3DMat", scene);
    mat.diffuseTexture = tex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = tex;
    mat.emissiveColor = new Color3(1, 1, 1);
    mat.disableLighting = true;
    mat.disableDepthWrite = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    return { mesh, mat, tex };
  }

  let textArcSide = 1;

  function spawnFloatingText(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    kind: "normal" | "gold" | "crit" | "heal" | "hurt" = "normal"
  ) {
    // Cap concurrent active combat texts so mobile stays smooth in large AoE packs
    if (activeCombatTexts.length >= 14) {
      const oldest = activeCombatTexts.shift()!;
      oldest.mesh.isVisible = false;
      combatTextPool.push({ mesh: oldest.mesh, mat: oldest.mat, tex: oldest.tex });
    }
    const { mesh, mat, tex } = acquireCombatText();
    const g = tex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, TEXT_TEX_W, TEXT_TEX_H);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";

    const fontSize = kind === "crit" ? 68 : kind === "gold" ? 58 : kind === "heal" || kind === "hurt" ? 52 : 50;
    g.font = `600 ${fontSize}px system-ui, sans-serif`;

    // Fast double-stroke glow (avoids slow mobile Canvas2D shadowBlur Gaussian passes)
    if (kind === "crit") {
      g.strokeStyle = "rgba(255,90,31,0.42)";
      g.lineWidth = 15;
      g.strokeText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
      g.strokeStyle = "#4a0a00";
      g.lineWidth = 9;
      g.fillStyle = "#ffbe3b";
    } else if (kind === "gold") {
      g.strokeStyle = "rgba(255,210,63,0.38)";
      g.lineWidth = 13;
      g.strokeText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
      g.strokeStyle = "#4d2800";
      g.lineWidth = 8;
      g.fillStyle = "#ffea66";
    } else if (kind === "heal") {
      g.strokeStyle = "#08290e";
      g.lineWidth = 7;
      g.fillStyle = "#74f788";
    } else if (kind === "hurt") {
      g.strokeStyle = "#2b0704";
      g.lineWidth = 7;
      g.fillStyle = "#ff7b6b";
    } else {
      g.strokeStyle = "#000000";
      g.lineWidth = 7;
      g.fillStyle = "#fff8e6";
    }
    g.strokeText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
    g.fillText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
    tex.update(true);

    const sizeMult = kind === "crit" ? 138 / TEXT_BASE_W : kind === "gold" ? 123 / TEXT_BASE_W : 1;
    mat.alpha = 1;

    // Alternating outward 3D ballistic arc around the target
    textArcSide = -textArcSide;
    const side = kind === "heal" ? (Math.random() < 0.5 ? -1 : 1) : textArcSide;
    const vx = side * (32 + Math.random() * 24) * (kind === "crit" ? 1.25 : 1);
    const vz = (Math.random() - 0.35) * 24;
    const vy = (kind === "crit" ? 132 : kind === "gold" ? 114 : 98) + Math.random() * 16;
    const startX = wx + side * 8;
    const startY = height(wx, wz) + Math.max(24, wy * 0.62);
    const startZ = wz - 8;
    mesh.position.set(startX, startY, startZ);
    mesh.scaling.set(0.4 * sizeMult, 0.4 * sizeMult, 1);

    activeCombatTexts.push({
      mesh,
      mat,
      tex,
      born: time,
      dur: kind === "crit" ? 1.05 : 0.9,
      x: startX,
      y: startY,
      z: startZ,
      vx,
      vy,
      vz,
      gravity: kind === "crit" ? -235 : -215,
      sizeMult,
      peakScale: kind === "crit" ? 1.48 : kind === "gold" ? 1.24 : 1.15,
      tilt: side * (kind === "crit" ? -0.14 : -0.07),
    });
  }

  // Compact white fading melee swoosh arc texture (additive transparent crescent trail)
  const swooshTex = new DynamicTexture("WeaponSwooshTex", { width: 48, height: 48 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  {
    swooshTex.hasAlpha = true;
    const g = swooshTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 48, 48);
    // Tapered crescent swoosh from -70deg to +55deg, brightest pure white at leading tip
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const k0 = i / steps;
      const k1 = (i + 1) / steps;
      const a0 = -1.25 + k0 * 2.15;
      const a1 = -1.25 + k1 * 2.15;
      const alpha = Math.pow(k1, 1.8) * 0.95;
      const width = 1.5 + Math.pow(k1, 1.3) * 6.5;
      g.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      g.lineWidth = width;
      g.lineCap = "round";
      g.beginPath();
      g.arc(24, 24, 16.5, a0, a1);
      g.stroke();
    }
    swooshTex.update(true);
  }

  const activeSwooshes: {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    spinSpeed: number;
    baseScale: number;
    flipY: number;
  }[] = [];
  const swooshPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireSwoosh(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = swooshPool.pop();
    if (recycled) {
      recycled.mesh.isVisible = true;
      return recycled;
    }
    const mesh = MeshBuilder.CreatePlane("WeaponSwoosh", { size: 1 }, scene);
    mesh.rotation.x = Math.PI / 2.25;
    const mat = new StandardMaterial("WeaponSwooshMat", scene);
    mat.diffuseTexture = swooshTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = swooshTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.emissiveColor = new Color3(1, 1, 1);
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat };
  }

  let swooshFlip = 1;
  function spawnWeaponSwoosh(
    x: number,
    z: number,
    aimX: number,
    aimZ: number,
    dual = false,
    size = 34,
    tintHex = "#ffffff"
  ) {
    const baseAngle = Math.atan2(-(aimZ - z) * Math.SQRT1_2, aimX - x);
    const makeOne = (sign: number, offsetAngle: number, scale: number, dur: number, spin = 9.5, delay = 0) => {
      const { mesh, mat } = acquireSwoosh();
      const ang = baseAngle + offsetAngle;
      mesh.position.set(x + Math.cos(ang) * 9, height(x, z) + 15, z - Math.sin(ang) * 9 * Math.SQRT2 - 1.5);
      mesh.rotation.z = ang - sign * 0.65;
      const flipY = sign < 0 ? -1 : 1;
      const s = size * scale * 0.78;
      mesh.scaling.set(s, flipY * s, 1);
      mat.emissiveColor = Color3.FromHexString(tintHex);
      mat.alpha = delay > 0 ? 0 : 0.92;
      mesh.isVisible = delay <= 0;
      activeSwooshes.push({ mesh, mat, born: time + delay, dur, spinSpeed: sign * spin, baseScale: size * scale, flipY });
    };
    swooshFlip = -swooshFlip;
    makeOne(swooshFlip, 0, 1.0, 0.16);
    if (dual) {
      makeOne(-swooshFlip, swooshFlip * 0.25, 0.88, 0.19);
    }
  }

  // Pooled 3D Ability VFX: Expanding Shockwave Ground Rings & Razor Slash / Piercing Arrow Streaks
  const abilityRingTex = new DynamicTexture("AbilityRingTex", { width: 64, height: 64 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    abilityRingTex.hasAlpha = true;
    const g = abilityRingTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 64);
    const grad = g.createRadialGradient(32, 32, 16, 32, 32, 31);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.28)");
    grad.addColorStop(0.78, "rgba(255,255,255,0.96)");
    grad.addColorStop(0.89, "rgba(255,255,255,0.68)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    abilityRingTex.update(true);
  }

  const abilityStreakTex = new DynamicTexture("AbilityStreakTex", { width: 64, height: 24 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    abilityStreakTex.hasAlpha = true;
    const g = abilityStreakTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 24);
    const halo = g.createLinearGradient(0, 12, 64, 12);
    halo.addColorStop(0, "rgba(255,255,255,0)");
    halo.addColorStop(0.35, "rgba(255,255,255,0.55)");
    halo.addColorStop(0.76, "rgba(255,255,255,0.95)");
    halo.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = halo;
    g.beginPath();
    g.moveTo(2, 12);
    g.quadraticCurveTo(38, 2, 63, 12);
    g.quadraticCurveTo(38, 22, 2, 12);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.98)";
    g.beginPath();
    g.moveTo(12, 12);
    g.quadraticCurveTo(42, 7.5, 60, 12);
    g.quadraticCurveTo(42, 16.5, 12, 12);
    g.closePath();
    g.fill();
    abilityStreakTex.update(true);
  }

  interface AbilityRingSlot {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    startSize: number;
    endSize: number;
    spinSpeed: number;
    peakAlpha: number;
  }
  const activeAbilityRings: AbilityRingSlot[] = [];
  const abilityRingPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireAbilityRing(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = abilityRingPool.pop();
    if (recycled) return recycled;
    const mesh = MeshBuilder.CreatePlane("AbilityRing", { size: 1 }, scene);
    mesh.rotation.x = Math.PI / 2;
    const mat = new StandardMaterial("AbilityRingMat", scene);
    mat.diffuseTexture = abilityRingTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = abilityRingTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat };
  }

  function spawnAbilityRing(
    x: number,
    z: number,
    startSize: number,
    endSize: number,
    dur: number,
    colorHex: string,
    spinSpeed = 0,
    delay = 0,
    peakAlpha = 0.95,
    yLift = 1.4
  ) {
    const { mesh, mat } = acquireAbilityRing();
    mesh.position.set(x, height(x, z) + yLift, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scaling.set(startSize, startSize, 1);
    mat.emissiveColor = Color3.FromHexString(colorHex);
    mat.alpha = delay > 0 ? 0 : peakAlpha;
    mesh.isVisible = delay <= 0;
    activeAbilityRings.push({
      mesh,
      mat,
      born: time + delay,
      dur,
      startSize,
      endSize,
      spinSpeed,
      peakAlpha,
    });
  }

  interface AbilityStreakSlot {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    x0: number;
    y0: number;
    z0: number;
    dx: number;
    dy: number;
    dz: number;
    length: number;
    thickness: number;
    growLength: number;
    peakAlpha: number;
  }
  const activeStreaks: AbilityStreakSlot[] = [];
  const streakPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireStreak(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = streakPool.pop();
    if (recycled) return recycled;
    const mesh = MeshBuilder.CreatePlane("AbilityStreak", { size: 1 }, scene);
    const mat = new StandardMaterial("AbilityStreakMat", scene);
    mat.diffuseTexture = abilityStreakTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = abilityStreakTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat };
  }

  function spawnAbilityStreak(opts: {
    x0: number;
    y0: number;
    z0: number;
    x1?: number;
    y1?: number;
    z1?: number;
    length: number;
    thickness: number;
    angleZ: number;
    flat?: boolean;
    dur: number;
    colorHex: string;
    delay?: number;
    growLength?: number;
    peakAlpha?: number;
  }) {
    const { mesh, mat } = acquireStreak();
    const delay = opts.delay ?? 0;
    const peakAlpha = opts.peakAlpha ?? 1;
    mesh.position.set(opts.x0, opts.y0, opts.z0);
    mesh.rotation.x = opts.flat ? Math.PI / 2 : 0;
    mesh.rotation.y = 0;
    mesh.rotation.z = opts.angleZ;
    mesh.scaling.set(opts.length, opts.thickness, 1);
    mat.emissiveColor = Color3.FromHexString(opts.colorHex);
    mat.alpha = delay > 0 ? 0 : peakAlpha;
    mesh.isVisible = delay <= 0;
    activeStreaks.push({
      mesh,
      mat,
      born: time + delay,
      dur: opts.dur,
      x0: opts.x0,
      y0: opts.y0,
      z0: opts.z0,
      dx: (opts.x1 ?? opts.x0) - opts.x0,
      dy: (opts.y1 ?? opts.y0) - opts.y0,
      dz: (opts.z1 ?? opts.z0) - opts.z0,
      length: opts.length,
      thickness: opts.thickness,
      growLength: opts.growLength ?? 0.35,
      peakAlpha,
    });
  }

  function spawnWhirlwindArc(x: number, z: number, radius: number, initAngle: number, spin: number, tintHex: string, dur = 0.3, delay = 0) {
    const { mesh, mat } = acquireSwoosh();
    mesh.position.set(x, height(x, z) + 14, z - 1.5);
    mesh.rotation.z = initAngle;
    const s = radius * 1.55;
    mesh.scaling.set(s, s, 1);
    mat.emissiveColor = Color3.FromHexString(tintHex);
    mat.alpha = delay > 0 ? 0 : 0.96;
    mesh.isVisible = delay <= 0;
    activeSwooshes.push({ mesh, mat, born: time + delay, dur, spinSpeed: spin, baseScale: s, flipY: 1 });
  }

  function spawnWeaponSpecialVfx(
    ab: NonNullable<ReturnType<typeof getWeaponAbility>>,
    target: Actor,
    hitList: Actor[],
    gsTriggered: boolean
  ) {
    const hx = hero.x;
    const hz = hero.z;
    const hy = height(hx, hz);
    const tx = target.x;
    const tz = target.z;
    const ty = height(tx, tz);

    if (ab.kind === "slam") {
      // Crushing Blow: fiery overhead arc + double ground shockwave rings + crater burst + flying earth & amber sparks!
      const rad = ab.aoeRadius ?? 48;
      spawnWeaponSwoosh(hx, hz, tx, tz, false, 52, "#ffbe55");
      spawnAbilityRing(hx, hz, 16, rad * 2.25, 0.34, "#ff9d2e", 2.4, 0, 0.98, 1.3);
      spawnAbilityRing(hx, hz, 10, rad * 1.75, 0.28, "#fff2a6", -3.2, 0.045, 0.92, 1.7);
      spawnFlashCard(hx, hy + 1.5, hz, 44, 0.32, "#ffaa33", 1.55, 0, 1.6, true);
      spawnFlashCard((hx + tx) * 0.5, hy + 16, (hz + tz) * 0.5, 34, 0.24, "#fff4b8", 1.25, Math.PI / 8, -2.6);
      spawnBurst(hx, hz, new Color4(1, 0.72, 0.2, 1), 30, rad * 0.65, new Color4(1, 0.96, 0.65, 1));
      spawnBurst(hx, hz, new Color4(0.58, 0.36, 0.16, 0.95), 18, rad * 0.5, new Color4(0.95, 0.45, 0.12, 0.95));
      for (const en of hitList) {
        if (gsTriggered) spawnGoldShotImpactVfx(en.x, en.z);
        else {
          spawnFlashCard(en.x, height(en.x, en.z) + 18, en.z, 26, 0.22, "#ffd166", 1.2, Math.random(), 2.2);
          spawnBurst(en.x, en.z, new Color4(1, 0.68, 0.22, 1), 14, 14, new Color4(1, 0.95, 0.7, 1));
        }
      }
      shakeMag = Math.max(shakeMag, gsTriggered ? 4.5 : 3.7);
      return;
    }

    if (ab.kind === "flurry") {
      // Flurry Stab: rapid 3-slash criss-cross razor fan on target + mint-cyan Haste wind aura on Bot!
      const slashSpecs = [
        { ang: -0.72, delay: 0, col: "#8ef6ff", ox: -3, oy: 18 },
        { ang: 0.74, delay: 0.055, col: "#ffffff", ox: 3, oy: 20 },
        { ang: 0.06, delay: 0.11, col: "#5ce8ff", ox: 0, oy: 16 },
      ];
      for (const s of slashSpecs) {
        spawnAbilityStreak({
          x0: tx + s.ox,
          y0: ty + s.oy,
          z0: tz - 3,
          length: 44,
          thickness: 9.5,
          angleZ: s.ang,
          dur: 0.18,
          colorHex: s.col,
          delay: s.delay,
          growLength: 0.45,
        });
        spawnFlashCard(tx + s.ox, ty + s.oy, tz, 24, 0.16, s.col, 1.18, s.ang, 3.6, false, s.delay);
      }
      spawnWeaponSwoosh(hx, hz, tx, tz, true, 38, "#aef8ff");
      // Haste wind-ring burst around Bot
      spawnAbilityRing(hx, hz, 14, 48, 0.34, "#66f7c8", 8.5, 0, 0.9, 1.5);
      spawnBurst(hx, hz, new Color4(0.45, 0.98, 0.85, 1), 16, 15, new Color4(0.85, 1, 1, 1));
      if (gsTriggered) spawnGoldShotImpactVfx(tx, tz);
      else spawnBurst(tx, tz, new Color4(0.55, 0.95, 1, 1), 22, 16, new Color4(1, 1, 1, 1));
      shakeMag = Math.max(shakeMag, gsTriggered ? 3.5 : 2.3);
      return;
    }

    if (ab.kind === "cleave") {
      // Whirlwind Cleave: dual opposing 360° blade vortex arcs + spinning ground wind ring + per-target slashes!
      const rad = ab.aoeRadius ?? 46;
      const startAng = Math.atan2(-(tz - hz) * Math.SQRT1_2, tx - hx);
      spawnWhirlwindArc(hx, hz, rad, startAng, 19.5, "#ffe484", 0.3, 0);
      spawnWhirlwindArc(hx, hz, rad * 0.94, startAng + Math.PI, 19.5, "#ffffff", 0.3, 0);
      spawnWhirlwindArc(hx, hz, rad * 0.82, startAng + Math.PI * 0.5, 22, "#ffca4b", 0.24, 0.055);
      spawnAbilityRing(hx, hz, 18, rad * 2.15, 0.32, "#ffd966", 11, 0, 0.95, 1.4);
      spawnAbilityRing(hx, hz, 14, rad * 1.85, 0.26, "#ffffff", -9, 0.04, 0.78, 1.8);
      spawnBurst(hx, hz, new Color4(1, 0.9, 0.45, 1), 26, rad * 0.62, new Color4(1, 1, 0.92, 1));
      for (const en of hitList) {
        const ey = height(en.x, en.z);
        spawnAbilityStreak({
          x0: en.x,
          y0: ey + 17,
          z0: en.z - 2.5,
          length: 36,
          thickness: 8.5,
          angleZ: (Math.random() - 0.5) * 1.2,
          dur: 0.18,
          colorHex: "#fff2a6",
          growLength: 0.35,
        });
        if (gsTriggered) spawnGoldShotImpactVfx(en.x, en.z);
        else spawnBurst(en.x, en.z, new Color4(1, 0.84, 0.35, 1), 14, 13, new Color4(1, 1, 1, 1));
      }
      shakeMag = Math.max(shakeMag, gsTriggered ? 3.8 : 2.9);
      return;
    }

    if (ab.kind === "volley") {
      // Piercing Shot: bow-release flash + fast flying glowing cyan-gold piercing arrow lance + exit shockburst!
      const dx = tx - hx;
      const dz = tz - hz;
      const len = Math.max(1, Math.hypot(dx, dz));
      const nx = dx / len;
      const nz = dz / len;
      const screenAng = Math.atan2(-dz * Math.SQRT1_2, dx);
      // Muzzle bow release burst at Bot
      spawnFlashCard(hx + nx * 10, hy + 17, hz + nz * 10, 22, 0.16, "#8ef4ff", 1.25, screenAng, 2.5);
      // Outer cyan energy lance + pure white arrow core streaking through and 38px past target!
      spawnAbilityStreak({
        x0: hx + nx * 8,
        y0: hy + 16,
        z0: hz + nz * 8,
        x1: tx + nx * 38,
        y1: ty + 16,
        z1: tz + nz * 38,
        length: 54,
        thickness: 12,
        angleZ: screenAng,
        flat: true,
        dur: 0.17,
        colorHex: gsTriggered ? "#ffe259" : "#62e6ff",
        growLength: 0.2,
      });
      spawnAbilityStreak({
        x0: hx + nx * 10,
        y0: hy + 17,
        z0: hz + nz * 10,
        x1: tx + nx * 42,
        y1: ty + 17,
        z1: tz + nz * 42,
        length: 44,
        thickness: 5.5,
        angleZ: screenAng,
        flat: true,
        dur: 0.16,
        colorHex: "#ffffff",
        growLength: 0.15,
      });
      // Piercing impact starburst + exit shockwave ring
      spawnFlashCard(tx, ty + 18, tz, 34, 0.24, "#ffffff", 1.35, screenAng, 3.2, false, 0.05);
      spawnFlashCard(tx + nx * 10, ty + 18, tz + nz * 10, 42, 0.28, gsTriggered ? "#ffd54a" : "#5ce6ff", 1.4, screenAng + 0.4, -2.4, false, 0.05);
      spawnAbilityRing(tx, tz, 10, 44, 0.28, gsTriggered ? "#ffd95e" : "#6ceaff", 4, 0.05, 0.92, 1.5);
      if (gsTriggered) spawnGoldShotImpactVfx(tx, tz);
      else spawnBurst(tx + nx * 12, tz + nz * 12, new Color4(0.48, 0.92, 1, 1), 24, 18, new Color4(1, 1, 1, 1));
      shakeMag = Math.max(shakeMag, gsTriggered ? 3.5 : 2.4);
      return;
    }

    // Power Strike (default/fallback): vertical blazing golden cross-beam + ground ring!
    spawnWeaponSwoosh(hx, hz, tx, tz, false, 44, "#ffe27a");
    spawnAbilityStreak({
      x0: tx,
      y0: ty + 28,
      z0: tz - 3,
      length: 56,
      thickness: 14,
      angleZ: Math.PI / 2,
      dur: 0.24,
      colorHex: "#ffd54a",
      growLength: 0.3,
    });
    spawnAbilityStreak({
      x0: tx,
      y0: ty + 28,
      z0: tz - 3.2,
      length: 48,
      thickness: 6,
      angleZ: Math.PI / 2,
      dur: 0.2,
      colorHex: "#ffffff",
      growLength: 0.25,
    });
    spawnAbilityRing(tx, tz, 12, 46, 0.3, "#ffcf40", 3, 0, 0.95, 1.4);
    spawnFlashCard(tx, ty + 20, tz, 36, 0.25, "#fff4b0", 1.35, 0, 2.4);
    if (gsTriggered) spawnGoldShotImpactVfx(tx, tz);
    else spawnBurst(tx, tz, new Color4(1, 0.82, 0.3, 1), 22, 16, new Color4(1, 1, 1, 1));
    shakeMag = Math.max(shakeMag, gsTriggered ? 3.6 : 2.6);
  }

  // Subtle golden halo under Bot when Gold Shots is toggled ON
  const gsAuraRing = makeGroundRing("GoldShotAura", "#ffe36e", 10);

  // True 3D Volumetric Divine Level-Up Pillar (open-ended rotating 3D cylinders extending above viewport with soft feathering — ZERO sharp top cutoff!)
  function makeDivinePillarTexture(name: string, innerCore: boolean): DynamicTexture {
    const tex = new DynamicTexture(name, { width: 64, height: 256 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
    tex.hasAlpha = true;
    const g = tex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 256);
    // Vertical light streaks wrapped seamlessly around the 3D cylinder
    const rays = innerCore ? 6 : 10;
    for (let i = 0; i < rays; i++) {
      const rx = (i / rays) * 64;
      const rw = innerCore ? 9 : 7;
      const grad = g.createLinearGradient(0, 0, 0, 256);
      // Top (y=0) fades seamlessly to 0 alpha; bottom (y=256) flares bright white-gold!
      grad.addColorStop(0.0, "rgba(255,220,90,0)");
      grad.addColorStop(0.18, innerCore ? "rgba(255,244,185,0.22)" : "rgba(255,205,70,0.16)");
      grad.addColorStop(0.62, innerCore ? "rgba(255,252,225,0.72)" : "rgba(255,224,105,0.52)");
      grad.addColorStop(0.9, innerCore ? "rgba(255,255,255,0.98)" : "rgba(255,242,155,0.88)");
      grad.addColorStop(1.0, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(rx, 0, rw, 256);
    }
    // Soft continuous base glow band
    const baseGrad = g.createLinearGradient(0, 0, 0, 256);
    baseGrad.addColorStop(0.0, "rgba(255,215,80,0)");
    baseGrad.addColorStop(0.35, innerCore ? "rgba(255,245,190,0.24)" : "rgba(255,200,65,0.16)");
    baseGrad.addColorStop(0.84, innerCore ? "rgba(255,255,240,0.75)" : "rgba(255,232,120,0.5)");
    baseGrad.addColorStop(1.0, "rgba(255,255,255,0)");
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, 64, 256);
    tex.update(true);
    return tex;
  }

  function makeVolumetricMat(name: string, tex: DynamicTexture, hex: string): StandardMaterial {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseTexture = tex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = tex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.emissiveColor = Color3.FromHexString(hex);
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    return mat;
  }

  const lvlOuterTex = makeDivinePillarTexture("LvlOuterPillarTex", false);
  const lvlCoreTex = makeDivinePillarTexture("LvlCorePillarTex", true);
  const graceRedRing = makeGroundRing("GraceRedRing", "#ff2c2c", 18);

  // Staggered 3x-compact, 33%-softer 3D Volumetric Level-Up Pillars (casts once per level reached!)
  interface LvlPillarAnim {
    born: number;
    dur: number;
    impacted: boolean;
    ox: number;
    oz: number;
    outerCyl: Mesh;
    coreCyl: Mesh;
    flareCone: Mesh;
    ring1: Mesh;
    ring2: Mesh;
    outerMat: StandardMaterial;
    coreMat: StandardMaterial;
    flareMat: StandardMaterial;
  }
  const activeLvlPillars: LvlPillarAnim[] = [];
  const scheduledLvlCasts: { at: number; index: number; total: number; ox: number; oz: number }[] = [];
  let graceAnim: { born: number; dur: number; landed: boolean; wx: number; wz: number } | null = null;

  function disposeLvlPillar(p: LvlPillarAnim) {
    p.outerCyl.dispose();
    p.coreCyl.dispose();
    p.flareCone.dispose();
    p.ring1.dispose();
    p.ring2.dispose();
    p.outerMat.dispose();
    p.coreMat.dispose();
    p.flareMat.dispose();
  }

  function clearLevelUpVfx() {
    scheduledLvlCasts.length = 0;
    while (activeLvlPillars.length) disposeLvlPillar(activeLvlPillars.pop()!);
  }

  function spawnOneLevelUpPillar(ox: number, oz: number, castIndex: number) {
    const outerMat = makeVolumetricMat("LvlOuterPillarMat", lvlOuterTex, "#ffcf4a");
    const coreMat = makeVolumetricMat("LvlCorePillarMat", lvlCoreTex, "#fffbe0");
    const flareMat = makeVolumetricMat("LvlFlareConeMat", lvlOuterTex, "#ffe47a");

    // 3× smaller diameter than earlier (7.5/14 outer, 2.8/6 core, 21/6 flare), still 640-tall so zero top cutoff!
    const outerCyl = MeshBuilder.CreateCylinder(
      "LevelUpOuterCyl",
      { height: 640, diameterTop: 7.5, diameterBottom: 14, tessellation: 20, cap: Mesh.NO_CAP },
      scene
    );
    outerCyl.material = outerMat;
    outerCyl.isPickable = false;

    const coreCyl = MeshBuilder.CreateCylinder(
      "LevelUpCoreCyl",
      { height: 640, diameterTop: 2.8, diameterBottom: 6, tessellation: 16, cap: Mesh.NO_CAP },
      scene
    );
    coreCyl.material = coreMat;
    coreCyl.isPickable = false;

    const flareCone = MeshBuilder.CreateCylinder(
      "LevelUpFlareCone",
      { height: 14, diameterTop: 21, diameterBottom: 6, tessellation: 20, cap: Mesh.NO_CAP },
      scene
    );
    flareCone.material = flareMat;
    flareCone.isPickable = false;
    flareCone.isVisible = false;

    const ring1 = makeGroundRing("LevelUpRing1", "#ffe87a", 6.5);
    const ring2 = makeGroundRing("LevelUpRing2", "#ffffff", 4.8);

    activeLvlPillars.push({
      born: time,
      dur: 1.25,
      impacted: false,
      ox,
      oz,
      outerCyl,
      coreCyl,
      flareCone,
      ring1,
      ring2,
      outerMat,
      coreMat,
      flareMat,
    });

    // Rich soft cinematic rumble plays ONCE per level reached; both holy sounds (choir + soft chime) play ONCE!
    sfx.play("level_thunder", 0.92 + Math.min(0.08, castIndex * 0.02));
    if (castIndex === 0) {
      sfx.play("level_holy");
      sfx.play("level_choir");
      smiteFlashEl.style.transition = "none";
      smiteFlashEl.style.opacity = "0.22"; // 33% softer screen glow
      void smiteFlashEl.offsetHeight;
      smiteFlashEl.style.transition = "opacity 0.7s ease-out";
      smiteFlashEl.style.opacity = "0";
      spawnFloatingText(hero.x, 54, hero.z, `LEVEL ${level}!`, "crit");
    }
    shakeMag = Math.max(shakeMag, 1.8);
  }

  function triggerLevelUpVfx(reachedLevel: number) {
    const count = Math.max(1, Math.min(12, reachedLevel));
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count - 1)) * Math.PI * 2 + Math.random() * 0.4;
      const dist = i === 0 ? 0 : 4 + (i % 3) * 2.5;
      scheduledLvlCasts.push({
        at: time + i * 0.22,
        index: i,
        total: count,
        ox: Math.cos(ang) * dist,
        oz: Math.sin(ang) * dist,
      });
    }
  }

  function triggerGraceReviveVfx() {
    graceAnim = { born: time, dur: 1.45, landed: false, wx: hero.x, wz: hero.z };
    graceRedRing.isVisible = true;
    graceFeatherEl.hidden = false;
    shakeMag = Math.max(shakeMag, 4.0);
    // Deep crimson vignette pulse
    graceFlashEl.style.transition = "none";
    graceFlashEl.style.opacity = "0.86";
    void graceFlashEl.offsetHeight;
    graceFlashEl.style.transition = "opacity 0.9s ease-out";
    graceFlashEl.style.opacity = "0";
    // Crimson additive starbursts & rising red energy motes
    const y = height(hero.x, hero.z);
    spawnFlashCard(hero.x, y + 22, hero.z, 26, 0.42, "#ff3636", 1.5, 0, 2.2);
    spawnFlashCard(hero.x, y + 22, hero.z + 0.1, 34, 0.52, "#ff7878", 1.6, Math.PI / 4, -1.7);
    spawnFlashCard(hero.x, y + 1.2, hero.z, 32, 0.55, "#e61919", 1.75, 0, 1.4, true);
    spawnBurst(hero.x, hero.z, new Color4(1, 0.16, 0.16, 1), 40, 24, new Color4(1, 0.52, 0.42, 1));
    spawnFloatingText(hero.x, 48, hero.z, "GRACE!", "hurt");
  }

  const glint = new DynamicTexture("Glint", { width: 3, height: 3 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  {
    const g = glint.getContext();
    g.fillStyle = "rgba(255,255,255,.45)";
    g.fillRect(1, 0, 1, 3);
    g.fillRect(0, 1, 3, 1);
    g.fillStyle = "white";
    g.fillRect(1, 1, 1, 1);
    glint.update();
  }

  const dropTex = new DynamicTexture("Droplet", { width: 4, height: 4 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  {
    const g = dropTex.getContext();
    g.fillStyle = "white";
    g.fillRect(1, 0, 2, 4);
    g.fillRect(0, 1, 4, 2);
    dropTex.update();
  }

  // Safe deferred disposal for one-shot ParticleSystems sharing `glint` / `dropTex`
  // (avoids Babylon's `disposeOnStop=true` default `dispose(true)` which destroys shared particle textures!).
  const pendingParticleDispose: ParticleSystem[] = [];
  function startOneShotParticles(ps: ParticleSystem, count: number) {
    ps.updateSpeed = 1 / 60;
    ps.manualEmitCount = count;
    ps.targetStopDuration = 0.04;
    ps.onAnimationEnd = () => {
      pendingParticleDispose.push(ps);
    };
    ps.start();
  }

  function spawnBurst(x: number, z: number, color: Color4, count = 18, radius = 16, secondary?: Color4) {
    const ps = new ParticleSystem("Burst", count, scene);
    ps.particleTexture = glint;
    ps.emitter = new V(x, height(x, z) + 16, z - 2);
    ps.minEmitBox = new V(-radius * 0.35, -3, -2);
    ps.maxEmitBox = new V(radius * 0.35, 8, 2);
    ps.direction1 = new V(-radius * 1.5, 12, -radius);
    ps.direction2 = new V(radius * 1.5, 36, radius);
    ps.minEmitPower = 0.85;
    ps.maxEmitPower = 1.8;
    ps.gravity = new V(0, -32, 0);
    ps.minSize = 1.8;
    ps.maxSize = 4.2;
    ps.minLifeTime = 0.2;
    ps.maxLifeTime = 0.44;
    ps.color1 = color;
    ps.color2 = secondary ?? new Color4(1, 1, 0.92, 1);
    ps.colorDead = new Color4(color.r, color.g, color.b, 0);
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    startOneShotParticles(ps, count);
  }

  /** Juicy gravity-arcing droplet spray (blood for bandits/wolves, mossy gel for slimes). */
  function spawnSplatter(x: number, z: number, kind: "blood" | "slime", count = 24, power = 1) {
    const ps = new ParticleSystem("Splatter", count, scene);
    ps.particleTexture = dropTex;
    ps.emitter = new V(x, height(x, z) + 14, z - 1.5);
    ps.minEmitBox = new V(-5, -2, -2);
    ps.maxEmitBox = new V(5, 8, 2);
    ps.direction1 = new V(-26 * power, 18 * power, -18 * power);
    ps.direction2 = new V(26 * power, 48 * power, 18 * power);
    ps.minEmitPower = 0.7;
    ps.maxEmitPower = 1.55;
    ps.gravity = new V(0, -110, 0);
    ps.minSize = 2.0;
    ps.maxSize = 4.2;
    ps.minLifeTime = 0.28;
    ps.maxLifeTime = 0.56;
    if (kind === "slime") {
      ps.color1 = new Color4(0.58, 0.84, 0.25, 0.95);
      ps.color2 = new Color4(0.78, 0.95, 0.42, 0.95);
      ps.colorDead = new Color4(0.35, 0.55, 0.14, 0);
    } else {
      ps.color1 = new Color4(0.78, 0.08, 0.08, 0.96);
      ps.color2 = new Color4(0.48, 0.03, 0.04, 0.96);
      ps.colorDead = new Color4(0.32, 0.02, 0.02, 0);
    }
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    startOneShotParticles(ps, count);
  }

  // Lineage 2 Soulshot-inspired Stage 1: Lush Multi-Plane Golden Glow-Up on Activation
  function spawnGoldShotChargeVfx(x: number, z: number) {
    const y = height(x, z);
    spawnFlashCard(x, y + 23, z, 18, 0.24, "#ffffff", 1.15, 0, 2.2);
    spawnFlashCard(x, y + 23, z + 0.1, 24, 0.30, "#fff06b", 1.25, Math.PI / 4, -1.8);
    spawnFlashCard(x, y + 23, z + 0.2, 30, 0.36, "#f7b529", 1.3, Math.PI / 8, 1.1);
    spawnFlashCard(x, y + 1.2, z, 24, 0.32, "#ffd954", 1.35, 0, 1.5, true);
    const ps = new ParticleSystem("GSCharge", 34, scene);
    ps.particleTexture = glint;
    ps.emitter = new V(x, y + 6, z - 2);
    ps.minEmitBox = new V(-8, 0, -2);
    ps.maxEmitBox = new V(8, 6, 2);
    ps.direction1 = new V(-9, 36, -5);
    ps.direction2 = new V(9, 64, 5);
    ps.minEmitPower = 0.65;
    ps.maxEmitPower = 1.25;
    ps.gravity = V.Zero();
    ps.minSize = 1.8;
    ps.maxSize = 4.2;
    ps.minLifeTime = 0.22;
    ps.maxLifeTime = 0.48;
    ps.color1 = new Color4(1, 0.88, 0.22, 1);
    ps.color2 = new Color4(1, 1, 0.96, 1);
    ps.colorDead = new Color4(1, 0.72, 0.08, 0);
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    startOneShotParticles(ps, 34);
  }

  // Lineage 2 Soulshot-inspired Stage 2: Lush 4-Plane Additive Golden-Yellow-White Starburst + Sparks
  function spawnGoldShotImpactVfx(x: number, z: number) {
    const y = height(x, z);
    spawnFlashCard(x, y + 20, z, 18, 0.18, "#ffffff", 1.15, 0, 3.0);
    spawnFlashCard(x, y + 20, z + 0.1, 25, 0.25, "#fff275", 1.22, Math.PI / 4, -2.4);
    spawnFlashCard(x, y + 20, z + 0.2, 31, 0.32, "#f7b529", 1.28, Math.PI / 8, 1.5);
    spawnFlashCard(x, y + 1.2, z, 24, 0.26, "#ffe46b", 1.45, 0, -1.8, true);
    spawnBurst(x, z, new Color4(1, 0.85, 0.16, 1), 32, 16, new Color4(1, 1, 1, 1));
    shakeMag = Math.max(shakeMag, 2.2);
  }

  // Status chips (top-left) with compact countdown labels directly underneath timed buffs + long-press info panel
  let lastStatusSig = "";
  let activeBuffInfoKey: string | null = null;
  let lastBuffPopSig = "";
  let suppressBuffPopDismissUntil = 0;

  function formatExactBuffTime(remSec: number): string {
    const s = Math.max(1, Math.ceil(remSec));
    if (s >= 60) {
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
    }
    return `${s}s`;
  }

  function getBuffInfo(key: string): { title: string; icon: string; timeText: string; desc: string } | null {
    if (key === "haste" && time < hasteUntil) {
      return {
        title: "Haste",
        icon: "./hud/buff-haste.png",
        timeText: formatExactBuffTime(hasteUntil - time),
        desc: "+22 Move Speed & +32% Attack Speed.",
      };
    }
    if (key === "pwr" && time < powerBoostUntil) {
      return {
        title: "Power Boost",
        icon: "./hud/ab-cleave.png",
        timeText: formatExactBuffTime(powerBoostUntil - time),
        desc: "+5 PWR (higher damage & crit chance).",
      };
    }
    if (key === "gs" && goldShotsOn) {
      return {
        title: "Gold Shots",
        icon: "./hud/gold-shot.png",
        timeText: "ACTIVE",
        desc: `2× attack damage (${goldShotCost()}G per hit).`,
      };
    }
    if (key === "camp" && atCamp) {
      return {
        title: "Camp Rest",
        icon: "./hud/buff-regen.png",
        timeText: "CAMP",
        desc: "Rapid HP recovery (+25% Max HP/s) by the fire.",
      };
    }
    if (key === "invuln" && time < invulnUntil) {
      return {
        title: "Grace Shield",
        icon: "./hud/grace-feather.png",
        timeText: formatExactBuffTime(invulnUntil - time),
        desc: "Briefly immune to all damage after revival.",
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

  // Long-press any top-left buff icon to open its compact info panel (event delegation survives timer re-renders).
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
    if (goldShotsOn) chips.push({ key: "gs", icon: "./hud/gold-shot.png", pct: 100, gold: true });
    if (time < hasteUntil) {
      const rem = hasteUntil - time;
      chips.push({
        key: "haste",
        icon: "./hud/buff-haste.png",
        pct: Math.min(100, (rem / Math.max(1, hasteMaxDur)) * 100),
        timeLabel: formatBuffCountdown(rem),
      });
    }
    if (time < powerBoostUntil) {
      const rem = powerBoostUntil - time;
      chips.push({
        key: "pwr",
        icon: "./hud/ab-cleave.png",
        pct: Math.min(100, (rem / Math.max(1, powerBoostMaxDur)) * 100),
        gold: true,
        timeLabel: formatBuffCountdown(rem),
      });
    }
    if (time < invulnUntil) {
      const rem = invulnUntil - time;
      chips.push({
        key: "invuln",
        icon: "./hud/grace-feather.png",
        pct: Math.min(100, (rem / 2.5) * 100),
        gold: true,
        timeLabel: formatBuffCountdown(rem),
      });
    }
    if (atCamp) chips.push({ key: "camp", icon: "./hud/buff-regen.png", pct: 100 });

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

  const hudCache: Record<string, string | number | boolean> = {};
  const hudChanged = (key: string, val: string | number | boolean) => {
    if (hudCache[key] === val) return false;
    hudCache[key] = val;
    return true;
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
    const distInt = Math.floor(distanceMeters);
    if (hudChanged("dist", `${distInt}:${stretch}`)) runDistEl.textContent = `${distInt}m · St.${stretch}`;
    if (hudChanged("lvl", level)) lvlNumEl.textContent = String(level);
    if (hudChanged("grace", grace)) graceCountEl.textContent = String(grace);

    const hpCeil = Math.ceil(hero.hp);
    const hpPct = Math.round(Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100)) * 2) / 2;
    if (hudChanged("hpPct", hpPct)) hpFill.style.width = `${hpPct}%`;
    if (hudChanged("hpTxt", `${hpCeil}/${hero.maxHp}`)) hpText.textContent = `${hpCeil} / ${hero.maxHp}`;
    const hpDivs = Math.max(2, Math.min(10, 2 + Math.floor(((hero.maxHp - 100) / 900) * 8)));
    if (hudChanged("hpDivs", hpDivs)) applyMeterDividers(hpBarEl, hpDivs);

    const epFloor = Math.floor(ep);
    const epPct = Math.round(Math.max(0, Math.min(100, (ep / maxEp) * 100)) * 2) / 2;
    if (hudChanged("epPct", epPct)) epFill.style.width = `${epPct}%`;
    if (hudChanged("epTxt", `${epFloor}/${maxEp}`)) epText.textContent = `${epFloor} / ${maxEp}`;
    // Offset EP dividers by -1 vs HP (1..9) so EP and HP ticks stay staggered instead of aligning
    const epDivs = Math.max(1, Math.min(9, 1 + Math.floor(((maxEp - 50) / 450) * 8)));
    if (hudChanged("epDivs", epDivs)) applyMeterDividers(epBarEl, epDivs);

    const xpNeed = getNextLevelExp(level);
    const xpPct = Math.round(Math.max(0, Math.min(100, (xp / xpNeed) * 100)) * 2) / 2;
    if (hudChanged("xpPct", xpPct)) xpFill.style.width = `${xpPct}%`;

    const st = getLiveHeroStats();
    // HUD Level Box unspent SP indicator: 15s golden "+" pulse -> settled golden animated outline + divine particles
    const spVisualState =
      unspentSP <= 0
        ? "none"
        : performance.now() < spPulseUntil
          ? `pulse:${unspentSP}`
          : `settled:${unspentSP}`;
    if (hudChanged("lvlSpState", spVisualState)) {
      const hasSp = unspentSP > 0;
      const isPulse = spVisualState.startsWith("pulse:");
      const isSettled = spVisualState.startsWith("settled:");
      lvlBoxBtn.classList.toggle("sp-pulse", isPulse);
      lvlBoxBtn.classList.toggle("sp-settled", isSettled);
      lvlSpPlusEl.hidden = !isPulse;
      if (isPulse) {
        lvlSpPlusEl.textContent = unspentSP > 1 ? `+${unspentSP}` : "+";
        lvlSpPlusEl.classList.toggle("multi", unspentSP > 1);
      }
      lvlBoxBtn.title = hasSp ? `Spend ${unspentSP} Stat Point${unspentSP > 1 ? "s" : ""}` : "View Bot Stats";
    }

    if (!statsSheetEl.hidden) {
      const sheetSig = `${level}|${Math.floor(xp)}/${xpNeed}|${st.power}:${st.speed}:${st.energy}:${st.luck}|${st.maxHp}:${st.maxEp}|${st.moveSpeed.toFixed(1)}:${st.attackSpeed.toFixed(2)}`;
      if (hudChanged("statsSheetSig", sheetSig)) {
        renderStatsSheet(st);
      }
    }

    if (inventory.isOpen()) {
      const invSig = `${hpCeil}/${hero.maxHp}|${epFloor}/${maxEp}|${xp}/${xpNeed}|${st.power}:${st.speed}:${st.energy}:${st.luck}:${unspentSP}`;
      if (hudChanged("invVitals", invSig)) {
        inventory.setVitals({ hp: hero.hp, maxHp: hero.maxHp, ep, maxEp, xp, xpNeed });
      }
    }

    const curGold = getGold();
    const alive = hero.hp > 0;

    // Gold Shots button (artifact-unlocked)
    const gsUnl = unlockedAbilities.goldShots;
    const gsCost = goldShotCost();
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
      if (hudChanged("gsOn", `${gsUnl}:${goldShotsOn}`)) goldShotBtn.classList.toggle("active", goldShotsOn);
      const gsDis = !alive || (!goldShotsOn && curGold < gsCost);
      if (hudChanged("gsDis", `${gsUnl}:${gsDis}`)) goldShotBtn.disabled = gsDis;
    }

    // Golden Potion button (artifact-unlocked)
    const potUnl = unlockedAbilities.goldenPotion;
    const potCost = goldenPotionCost();
    const potCd = Math.max(0, potionReadyAt - time);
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
      const potDis = !alive || !potCdHidden || curGold < potCost || (hero.hp >= hero.maxHp && ep >= maxEp);
      if (hudChanged("potDis", `${potUnl}:${potDis}`)) potionBtn.disabled = potDis;
    }

    // Dual Weapon Specials (W1 & W2) — ONLY shown when a weapon granting that skill is equipped in that hand
    const ab1 = handAbility("w1");
    const ab2 = handAbility("w2");
    const hudArrows = isBow(hero.equipped.weapon1) ? countArrows(bag) : 0;
    const hudArrowId = bestArrowId(bag) ?? "ammo-arrow-0";

    const cd1 = Math.max(0, w1ReadyAt - time);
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
      const w1Dis = !alive || !cd1Hidden || ep < ab1Cost || (ab1.kind === "volley" && hudArrows <= 0);
      if (hudChanged("w1Dis", `${w1Id}:${w1Dis}`)) {
        w1Btn.disabled = w1Dis;
        w1Btn.classList.toggle("ready", !w1Dis);
      }
    }

    const cd2 = Math.max(0, w2ReadyAt - time);
    const cd2Hidden = cd2 <= 0.05;
    const cd2Text = cd2Hidden ? "" : cd2.toFixed(1);
    const w2Icon = ab2?.kind === "shot" ? LOOT[hudArrowId].icon : ab2?.icon ?? "";
    const w2Id = `${ab2?.name ?? ""}:${w2Icon}`;
    const w2Cnt = ab2?.kind === "shot" ? `×${hudArrows}` : "";
    if (hudChanged("w2Cnt", w2Cnt)) {
      w2CntEl.hidden = !w2Cnt;
      w2CntEl.textContent = w2Cnt;
    }
    if (hudChanged("w2Id", w2Id)) {
      if (ab2) {
        w2Btn.classList.remove("empty");
        w2IconEl.hidden = false;
        if (w2IconEl.getAttribute("src") !== w2Icon) w2IconEl.src = w2Icon;
        w2Btn.title = ab2.kind === "shot" ? "Shot · fire an arrow at the chosen or nearest foe" : `${ab2.name} (${effectiveEpCost(ab2.epCost, st)} EP)`;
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
      const w2Dis = !alive || !cd2Hidden || ep < ab2Cost || (ab2.kind === "shot" && hudArrows <= 0);
      if (hudChanged("w2Dis", `${w2Id}:${w2Dis}`)) {
        w2Btn.disabled = w2Dis;
        w2Btn.classList.toggle("ready", !w2Dis);
      }
    }

    const activeHand = lastCastHand === "w2" && ab2 ? "w2" : ab1 ? "w1" : ab2 ? "w2" : null;
    const activeAb = activeHand === "w1" ? ab1 : activeHand === "w2" ? ab2 : null;
    const activeCd = activeHand === "w1" ? cd1 : activeHand === "w2" ? cd2 : 0;
    if (activeAb) {
      if (hudChanged("castN", activeAb.name)) castNameEl.textContent = activeAb.name;
      if (activeCd > 0.05) {
        const pct = Math.round(Math.max(0, Math.min(100, (activeCd / Math.max(0.1, lastCastTotal)) * 100)));
        const txt = `${activeCd.toFixed(1)} s`;
        if (hudChanged("castW", pct)) castFill.style.width = `${pct}%`;
        if (hudChanged("castT", txt)) castText.textContent = txt;
      } else {
        const activeCost = effectiveEpCost(activeAb.epCost, st);
        const ready = ep >= activeCost;
        const pct = ready ? 100 : Math.round(Math.min(100, (ep / Math.max(1, activeCost)) * 100));
        const txt = ready ? `${activeCost} EP · READY` : `NEED ${activeCost} EP`;
        if (hudChanged("castW", pct)) castFill.style.width = `${pct}%`;
        if (hudChanged("castT", txt)) castText.textContent = txt;
      }
    } else {
      if (hudChanged("castN", "NO WEAPON SKILL")) castNameEl.textContent = "NO WEAPON SKILL";
      if (hudChanged("castW", 0)) castFill.style.width = "0%";
      if (hudChanged("castT", "—")) castText.textContent = "—";
    }

    // Rescue Strike button (artifact-unlocked; 1 Grace, once per stretch)
    const resUnl = unlockedAbilities.rescueStrike;
    const rescueUsed = rescueUsedStretch === stretch;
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
      const rescueDis = !alive || grace < 1 || rescueUsed;
      if (hudChanged("resDis", `${resUnl}:${rescueDis}`)) {
        rescueBtn.disabled = rescueDis;
        rescueBtn.classList.toggle("ready", !rescueDis);
      }
    }

    // WoW-style Food & Drink Action Bar Slots (only rescan bag when bagVersion or alive state changes)
    if (hudChanged("bagSlots", `${bagVersion}:${alive}`)) {
      updateFoodHudSlot();
      updateDrinkHudSlot();
    }

    renderStatusChips();
  }

  const FOOD_STAR_COLORS = ["#9a9a9a", "#d9dde2", "#f0c84b", "#ff9e2c"] as const;
  function findBestFoodInBag(): { id: string; index: number; count: number } | null {
    let bestId: string | null = null;
    let bestIdx = -1;
    let bestHp = -1;
    let bestStar = -1;
    for (let i = 0; i < bag.length; i++) {
      const id = bag[i];
      const def = LOOT[id];
      if (!def?.isFood || !def.healHp) continue;
      const star = def.star ?? -1;
      if (def.healHp > bestHp || (def.healHp === bestHp && star > bestStar)) {
        bestHp = def.healHp;
        bestStar = star;
        bestId = id;
        bestIdx = i;
      }
    }
    if (!bestId) return null;
    let count = 0;
    for (const id of bag) if (id === bestId) count++;
    return { id: bestId, index: bestIdx, count };
  }

  function updateFoodHudSlot() {
    const best = findBestFoodInBag();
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
    foodBtn.disabled = hero.hp <= 0;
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
    foodCntEl.textContent = `×${best.count}`;
    foodBtn.title = `Eat ${def.name} (${def.description})`;
  }

  foodBtn.onclick = () => {
    if (hero.hp <= 0 || paused) return;
    const best = findBestFoodInBag();
    if (!best) return;
    const def = LOOT[best.id];
    bag.splice(best.index, 1);
    const prevHp = hero.hp;
    if (def.healHp) hero.hp = Math.min(hero.maxHp, hero.hp + def.healHp);
    if (def.restoreEp) ep = Math.min(maxEp, ep + def.restoreEp);
    const healed = Math.round(hero.hp - prevHp);
    sfx.play("golden_potion", 0.85);
    spawnBurst(hero.x, hero.z, new Color4(0.45, 1, 0.55, 1), 18, 14, new Color4(1, 0.94, 0.65, 1));
    spawnFloatingText(hero.x, 42, hero.z, `+${Math.max(healed, def.healHp ?? 0)} HP`, "heal");
    showToast(`Ate ${def.name}${def.star ? ` (${def.star}★)` : ""} · ${def.description}`, 1.8, def.icon);
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
  };

  function findBestDrinkInBag(): { id: string; index: number; count: number } | null {
    let bestId: string | null = null;
    let bestIdx = -1;
    let bestEp = -1;
    for (let i = 0; i < bag.length; i++) {
      const id = bag[i];
      const def = LOOT[id];
      if (!def?.isDrink || !def.restoreEp) continue;
      if (def.restoreEp > bestEp) {
        bestEp = def.restoreEp;
        bestId = id;
        bestIdx = i;
      }
    }
    if (!bestId) return null;
    let count = 0;
    for (const id of bag) if (id === bestId) count++;
    return { id: bestId, index: bestIdx, count };
  }

  function updateDrinkHudSlot() {
    const best = findBestDrinkInBag();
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
    drinkBtn.disabled = hero.hp <= 0;
    drinkEmptyEl.hidden = true;
    drinkIconEl.hidden = false;
    if (drinkIconEl.getAttribute("src") !== def.icon) drinkIconEl.src = def.icon;
    drinkCntEl.hidden = false;
    drinkCntEl.textContent = `×${best.count}`;
    drinkBtn.title = `Drink ${def.name} (${def.description})`;
  }

  drinkBtn.onclick = () => {
    if (hero.hp <= 0 || paused) return;
    const best = findBestDrinkInBag();
    if (!best) return;
    const def = LOOT[best.id];
    bag.splice(best.index, 1);
    if (def.restoreEp) ep = Math.min(maxEp, ep + def.restoreEp);
    if (def.speedBoostSec) applyHasteBuff(def.speedBoostSec);
    sfx.play("golden_potion", 0.85);
    spawnBurst(hero.x, hero.z, new Color4(0.32, 0.82, 1, 1), 18, 14, new Color4(0.85, 0.98, 1, 1));
    spawnFloatingText(hero.x, 42, hero.z, `+${def.restoreEp ?? 0} EP`, "gold");
    showToast(`Drank ${def.name} · ${def.description}`, 1.8, def.icon);
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
  };

  // Sparser 3× northern road encounters: peaceful running stretches padded by medieval wildlife,
  // with Human Bandits as rarer events as the meadow transitions into dense northern forest.
  const ENCOUNTER_SLOTS: readonly { row: number; kind: MobKind; offsetX: number }[] = [
    // South sunny meadow (row 3150 .. 400)
    { row: 3080, kind: "pig", offsetX: -14 },
    { row: 2620, kind: "chicken", offsetX: 22 }, // near the southern camp (row 2805)
    { row: 2595, kind: "chicken", offsetX: 38 },
    { row: 2240, kind: "chicken", offsetX: -20 },
    { row: 1580, kind: "chicken", offsetX: 18 }, // near the middle meadow camp (row 1757)
    { row: 1555, kind: "chicken", offsetX: -16 },
    { row: 900, kind: "chicken", offsetX: -22 }, // near the northern meadow camp (row 690)
    { row: 3045, kind: "pig", offsetX: 16 },
    { row: 2480, kind: "cow", offsetX: 12 },
    { row: 1860, kind: "slime", offsetX: -14 },
    { row: 1825, kind: "slime", offsetX: 16 },
    { row: 1220, kind: "cow", offsetX: -14 },
    { row: 1185, kind: "pig", offsetX: 16 },
    { row: 560, kind: "human", offsetX: 0 }, // Event 1: Meadow Road Bandit
    // Mid woodland edge (row 0 .. -3600, Camp 2 at -1840)
    { row: -140, kind: "boar", offsetX: -14 },
    { row: -175, kind: "boar", offsetX: 16 },
    { row: -840, kind: "shroom", offsetX: 6 }, // Weird woodland surprise!
    { row: -1440, kind: "wolf", offsetX: -14 },
    { row: -1475, kind: "wolf", offsetX: 16 },
    { row: -2420, kind: "spider", offsetX: -14 },
    { row: -2455, kind: "spider", offsetX: 16 },
    { row: -3160, kind: "human", offsetX: -10 }, // Event 2: Woodland Bandit Ambush
    { row: -3200, kind: "human", offsetX: 14 },
    // Deep northern forest (row -3600 .. -6900, Camp 3 at -5420)
    { row: -3960, kind: "shroom", offsetX: -14 },
    { row: -3995, kind: "shroom", offsetX: 16 },
    { row: -4720, kind: "bear", offsetX: 0 }, // Big Brown Bear (Bear Fur 22G!)
    { row: -5880, kind: "spider", offsetX: -14 },
    { row: -5915, kind: "wolf", offsetX: 16 },
    { row: -6460, kind: "bear", offsetX: -8 },
    { row: -6880, kind: "human", offsetX: 0 }, // Event 3: Deep Forest Highwayman
  ];

  const MOB_NAMES: Record<MobKind, string> = {
    human: "Bandit",
    slime: "Forest Slime",
    wolf: "Wild Wolf",
    bear: "Brown Bear",
    cow: "Meadow Cow",
    pig: "Farm Pig",
    boar: "Wild Boar",
    spider: "Forest Spider",
    shroom: "Walking Toadstool",
    goblin_trader: "Goblin Trader",
    trader_mule: "Trader Mule",
    chicken: "Chicken",
  };

  // Wandering Goblin Trader & Pack Mule (friendly NPC pair — random camp stays 5–20 min, mostly off-road travel with occasional road crossings)
  const TRADER_STAY_MIN = 5 * 60;
  const TRADER_STAY_MAX = 20 * 60;
  const TRADER_WALK_SPEED = 36;
  const TRADER_INTERACT_DIST = 92;

  const goblinTrader = makeActor({
    name: "Goblin Trader",
    kind: "goblin_trader",
    row: 2805,
    offsetX: 34,
    speed: TRADER_WALK_SPEED,
    friendly: true,
  });
  const traderMule = makeActor({
    name: "Trader Mule",
    kind: "trader_mule",
    row: 2805,
    offsetX: 62,
    speed: TRADER_WALK_SPEED,
    friendly: true,
  });

  let traderState: "camp" | "travel" = "camp";
  let traderCampIdx = 0;
  let traderStayUntil = 0;
  let traderWaypoints: { x: number; z: number }[] = [];
  let tradingWithGoblin = false;

  const campStandPos = (spot: FireSpot) => {
    const side = spot.x < 320 ? 1 : -1;
    const gx = Math.max(44, Math.min(596, spot.x + side * 34));
    const gz = depth(spot.row) + 10;
    const mx = Math.max(44, Math.min(596, gx + side * 28));
    const mz = gz - 14;
    return { gx, gz, mx, mz };
  };

  function buildTraderPath(fromX: number, fromZ: number, targetIdx: number): { x: number; z: number }[] {
    const targetSpot = fires[targetIdx];
    if (!targetSpot) return [];
    const fromRow = 3648 - fromZ * Math.SQRT1_2;
    const toRow = targetSpot.row;
    const steps = 3 + Math.floor(Math.random() * 3); // 3–5 waypoints
    const pts: { x: number; z: number }[] = [];
    for (let i = 1; i < steps; i++) {
      const k = i / steps;
      const r = fromRow + (toRow - fromRow) * k + (Math.random() - 0.5) * 140;
      const clampedRow = Math.max(MAP_MIN_ROW + 240, Math.min(3440, r));
      const rx = road(clampedRow);
      // Mostly off-road (~75%), occasionally crossing/wandering onto the road (~25%) so player can meet him mid-run!
      let wx: number;
      if (Math.random() < 0.28) {
        wx = rx + (Math.random() - 0.5) * 30;
      } else {
        const side = Math.random() < 0.5 ? -1 : 1;
        wx = rx + side * (74 + Math.random() * 90);
      }
      pts.push({ x: Math.max(46, Math.min(594, wx)), z: depth(clampedRow) });
    }
    const end = campStandPos(targetSpot);
    pts.push({ x: end.gx, z: end.gz });
    return pts;
  }

  function spawnGoblinTrader(nowSec = 0) {
    if (fires.length === 0) return;
    // Randomly spawn at ONE camp (~75% chance; never at all camps!) or already traveling along a wilderness/road route (~25%).
    if (Math.random() < 0.75) {
      // Pick randomly across available camps (weighted slightly toward south/mid on Stretch 1 so player discovers him organically)
      traderCampIdx = Math.floor(Math.random() * fires.length);
      const pos = campStandPos(fires[traderCampIdx]);
      goblinTrader.x = pos.gx;
      goblinTrader.z = pos.gz;
      goblinTrader.dir = "south";
      traderMule.x = pos.mx;
      traderMule.z = pos.mz;
      traderMule.dir = "south-west";
      traderState = "camp";
      traderWaypoints = [];
      traderStayUntil = nowSec + TRADER_STAY_MIN + Math.random() * (TRADER_STAY_MAX - TRADER_STAY_MIN);
    } else {
      // Spawn wandering in the wilderness with an upcoming road crossing toward a random camp
      traderCampIdx = Math.floor(Math.random() * fires.length);
      const startRow = Math.max(MAP_MIN_ROW + 400, Math.min(3100, fires[traderCampIdx].row + (Math.random() < 0.5 ? 420 : -420)));
      const onRoad = Math.random() < 0.45;
      const sx = onRoad
        ? road(startRow) + (Math.random() - 0.5) * 26
        : Math.max(52, Math.min(588, road(startRow) + (Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 65)));
      goblinTrader.x = sx;
      goblinTrader.z = depth(startRow);
      goblinTrader.dir = "south";
      traderMule.x = Math.max(46, Math.min(594, sx + 26));
      traderMule.z = goblinTrader.z - 16;
      traderMule.dir = "south";
      traderState = "travel";
      traderWaypoints = buildTraderPath(goblinTrader.x, goblinTrader.z, traderCampIdx);
    }
    goblinTrader.action = "idle";
    goblinTrader.start = nowSec;
    goblinTrader.animPhase = 0;
    traderMule.action = "idle";
    traderMule.start = nowSec;
    traderMule.animPhase = 0;
  }
  spawnGoblinTrader(0);

  tradeBtn.onclick = () => {
    if (hero.hp <= 0) return;
    const nearTrader = Math.hypot(hero.x - goblinTrader.x, (hero.z - goblinTrader.z) * Math.SQRT1_2) < TRADER_INTERACT_DIST + 16;
    if (!nearTrader && mode !== "dev") return;
    closeCookingUI();
    closeFireUI();
    menuPop.hidden = true;
    const quip = sfx.playGoblinQuip();
    showToast(`Goblin Trader: ${quip}`, 3.2, "./hud/goblin-trader.png");
    const near = nearestCampfireDist();
    const inCamp = Boolean(atCamp || (near.spot && near.dist < 110));
    tradingWithGoblin = true;
    inventory.setCanEquip(mode === "dev" || inCamp);
    inventory.setCanTrade(true);
    inventory.open();
  };

  const enemies: Actor[] = [];

  // Early grassland/forest Bandit strength profile (clean hook for a future bandit-spawn & strength controller).
  const BANDIT_CONFIG = {
    meadowMin: 0.0,
    meadowMax: 0.62,
    forestMin: 0.22,
    forestMax: 1.0,
    extraPerStretch: 1,
    maxExtra: 6,
  } as const;

  const lerpRange = (lo: number, hi: number, t: number) => lo + (hi - lo) * t;

  /**
   * Fixed characteristic creature stats with natural individual variance (NO player-level or stretch stat inflation).
   * Higher stretches add MORE enemies & extra Bears instead of inflating per-creature stats.
   */
  function buildEnemyStats(kind: MobKind, zoneHint = 0.5) {
    const r = Math.random();
    if (kind === "chicken") {
      return { baseHp: Math.round(lerpRange(18, 26, r)), baseDmg: Math.round(lerpRange(1, 3, r)), speed: Math.round(lerpRange(40, 46, Math.random())), aggro: 60, xp: Math.round(lerpRange(5, 7, r)), strength: r };
    }
    if (kind === "pig") {
      return { baseHp: Math.round(lerpRange(42, 56, r)), baseDmg: Math.round(lerpRange(4, 6, r)), speed: Math.round(lerpRange(42, 48, Math.random())), aggro: 82, xp: Math.round(lerpRange(10, 13, r)), strength: r };
    }
    if (kind === "cow") {
      return { baseHp: Math.round(lerpRange(66, 86, r)), baseDmg: Math.round(lerpRange(5, 7, r)), speed: Math.round(lerpRange(34, 40, Math.random())), aggro: 78, xp: Math.round(lerpRange(13, 17, r)), strength: r };
    }
    if (kind === "slime") {
      return { baseHp: Math.round(lerpRange(74, 98, r)), baseDmg: Math.round(lerpRange(6, 9, r)), speed: Math.round(lerpRange(32, 38, Math.random())), aggro: 90, xp: Math.round(lerpRange(15, 19, r)), strength: r };
    }
    if (kind === "boar") {
      return { baseHp: Math.round(lerpRange(72, 96, r)), baseDmg: Math.round(lerpRange(9, 13, r)), speed: Math.round(lerpRange(62, 70, Math.random())), aggro: 118, xp: Math.round(lerpRange(19, 24, r)), strength: r };
    }
    if (kind === "shroom") {
      return { baseHp: Math.round(lerpRange(78, 104, r)), baseDmg: Math.round(lerpRange(8, 12, r)), speed: Math.round(lerpRange(38, 46, Math.random())), aggro: 96, xp: Math.round(lerpRange(20, 26, r)), strength: r };
    }
    if (kind === "spider") {
      return { baseHp: Math.round(lerpRange(58, 78, r)), baseDmg: Math.round(lerpRange(10, 14, r)), speed: Math.round(lerpRange(66, 74, Math.random())), aggro: 122, xp: Math.round(lerpRange(20, 25, r)), strength: r };
    }
    if (kind === "wolf") {
      return { baseHp: Math.round(lerpRange(62, 84, r)), baseDmg: Math.round(lerpRange(10, 14, r)), speed: Math.round(lerpRange(70, 78, Math.random())), aggro: 128, xp: Math.round(lerpRange(20, 26, r)), strength: r };
    }
    if (kind === "bear") {
      // Multiple strength Brown Bears (lean young bear up to hulking alpha): stays a genuine challenge up to ~Lv.10!
      return { baseHp: Math.round(lerpRange(420, 640, r)), baseDmg: Math.round(lerpRange(32, 48, r)), speed: Math.round(lerpRange(50, 58, Math.random())), aggro: 118, xp: Math.round(lerpRange(105, 145, r)), strength: r };
    }
    // Bandits: wide natural stat & Cloth gear range within early grassland/forest bounds.
    const minS = zoneHint < 0.4 ? BANDIT_CONFIG.meadowMin : BANDIT_CONFIG.forestMin;
    const maxS = zoneHint < 0.4 ? BANDIT_CONFIG.meadowMax : BANDIT_CONFIG.forestMax;
    const s = lerpRange(minS, maxS, r);
    return {
      baseHp: Math.round(lerpRange(72, 155, s)),
      baseDmg: Math.round(lerpRange(8, 20, s)),
      speed: Math.round(lerpRange(44, 54, Math.random())),
      aggro: 108,
      xp: Math.round(lerpRange(26, 62, s)),
      strength: s,
    };
  }

  function disposeActor(a: Actor) {
    uncast(a.mesh);
    a.mesh.dispose();
    a.bar.dispose();
    a.fill.dispose();
    a.mat.dispose();
    a.sheet?.texture.dispose();
  }

  function pickSafeSpawnRow(minRow: number, maxRow: number): number {
    for (let attempt = 0; attempt < 24; attempt++) {
      const row = minRow + Math.random() * (maxRow - minRow);
      if (row > 3120 || row < MAP_MIN_ROW + 340) continue;
      // Keep a clear sanctuary buffer around all roadside campfires
      const nearFire = fires.some(f => Math.abs(f.row - row) < 260);
      if (!nearFire) return Math.round(row);
    }
    return Math.round((minRow + maxRow) * 0.5);
  }

  for (let i = 0; i < ENCOUNTER_SLOTS.length; i++) {
    const slot = ENCOUNTER_SLOTS[i];
    const zoneHint = i / (ENCOUNTER_SLOTS.length - 1);
    const st = buildEnemyStats(slot.kind, zoneHint);
    const label = `${MOB_NAMES[slot.kind]} ${i + 1}`;
    enemies.push(
      makeActor({
        name: label,
        kind: slot.kind,
        row: slot.row,
        offsetX: slot.offsetX,
        equipped: slot.kind === "human" ? rollNpcEquipment(st.strength) : {},
        danger: st.strength,
        ...st,
      })
    );
  }

  setLoadProgress(0.74, "Dressing characters & gear…");
  await Promise.all([hero.sheet!.compose(hero.equipped), ...enemies.filter(e => e.sheet).map(e => e.sheet!.compose(e.equipped))]);

  function pulseHudUnlock(el: HTMLElement | null) {
    if (!el) return;
    el.classList.remove("hud-unlock-pop");
    void el.offsetWidth;
    el.classList.add("hud-unlock-pop");
  }

  let unlockAutoPaused = false;
  function closeUnlockPopup() {
    unlockPopWrap.hidden = true;
    if (unlockAutoPaused) {
      unlockAutoPaused = false;
      if (paused) setPaused(false);
    }
  }

  function openUnlockPopup(loot: LootDef) {
    // Pause the game automatically if the Bot is moving / active on the road so reading the artifact popup is safe.
    const isMoving = hero.hp > 0 && !atCamp && !tradingWithGoblin && (hero.action === "move" || mode === "play");
    if (!paused && isMoving) {
      unlockAutoPaused = true;
      setPaused(true);
      pauseBanner.hidden = true; // Keep the unlock dialog clean without the center pause banner behind it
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

  function getDiscoveryCtx(groundIds?: string[]): DiscoveryCtx {
    return {
      unlocked: unlockedAbilities,
      bag,
      groundIds,
      kills,
      grace,
      luckMult: getLiveHeroStats().rareFindMult,
    };
  }

  const STAT_VFX_COLOR: Record<CoreStatKey, { hex: string; label: string; c4: Color4 }> = {
    power: { hex: "#ff594f", label: "PWR", c4: new Color4(1, 0.36, 0.3, 1) },
    speed: { hex: "#47a8ff", label: "SPD", c4: new Color4(0.32, 0.68, 1, 1) },
    energy: { hex: "#4ce664", label: "ENR", c4: new Color4(0.32, 0.92, 0.42, 1) },
    luck: { hex: "#ffd645", label: "LCK", c4: new Color4(1, 0.85, 0.28, 1) },
  };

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

    // Secondary delayed gilded shockwave halo for extra arcane punch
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
    const st = getLiveHeroStats();
    spChoiceTitleEl.textContent = fromLevelUp ? `LEVEL ${level}` : "CHOOSE STAT";
    spChoiceLeftEl.textContent = `${unspentSP} SP`;
    for (const btn of spChoiceBtns) {
      const k = btn.dataset.spPick as CoreStatKey;
      const valEl = btn.querySelector<HTMLElement>(`[data-sp-val="${k}"]`);
      if (valEl) valEl.textContent = String(st[k]);
      btn.classList.remove("picked");
    }
  }

  function openSpChoiceUI(fromLevelUp = false) {
    if (unspentSP <= 0 || hero.hp <= 0 || !runOverEl.hidden) return;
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
    const pct = Math.max(0, Math.min(100, (xp / xpNeed) * 100));
    stEl.lvl.textContent = String(st.level);
    stEl.expTxt.textContent = `EXP ${Math.floor(xp)} / ${xpNeed}`;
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
    if (hero.hp <= 0 || !runOverEl.hidden) return;
    closeSpChoiceUI(false);
    renderStatsSheet(getLiveHeroStats());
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

  for (const btn of spChoiceBtns) {
    btn.addEventListener("pointerdown", e => e.stopPropagation());
    btn.onclick = e => {
      e.stopPropagation();
      if (spChoiceClosing || unspentSP <= 0) return;
      const stat = btn.dataset.spPick as CoreStatKey;
      if (!spendStatPoint(stat)) return;
      sfx.playStatChoose(stat);
      spawnStatChoiceBurst(btn, stat);
      spawnBurst(hero.x, hero.z, STAT_VFX_COLOR[stat].c4, 18, 16, new Color4(1, 0.98, 0.86, 1));
      if (inventory.isOpen()) inventory.refresh();
      if (unspentSP > 0) {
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
  lvlBoxBtn.onclick = e => {
    e.stopPropagation();
    if (hero.hp <= 0 || !runOverEl.hidden) return;
    menuPop.hidden = true;
    closeFireUI();
    closeCookingUI();
    if (inventory.isOpen()) {
      inventory.close();
      updateBagLabel();
    }
    if (unspentSP > 0) {
      if (!spChoiceEl.hidden) closeSpChoiceUI(true);
      else openSpChoiceUI(false);
    } else {
      if (!statsSheetEl.hidden) closeStatsSheet(true);
      else openStatsSheet();
    }
  };

  function spendStatPoint(stat: CoreStatKey): boolean {
    if (unspentSP <= 0) return false;
    unspentSP--;
    allocatedStats[stat] = (allocatedStats[stat] ?? 0) + 1;
    recalcHeroCaps(true);
    updateRunHud();
    return true;
  }

  gold.textContent = "25";
  const inventory = createInventoryUI({
    mount: viewport,
    equipped: hero.equipped,
    bag,
    sheet: hero.sheet!,
    getDiscoveryCtx: () => getDiscoveryCtx(),
    getHeroStats: () => getLiveHeroStats(),
    onChange: () => {
      recalcHeroCaps(true);
      updateBagLabel();
      updateRunHud();
      void hero.sheet!.compose(hero.equipped);
    },
    onGoldChange: delta => {
      const next = Math.max(0, getGold() + delta);
      gold.textContent = String(next);
      updateRunHud();
    },
    onConsume: lootId => {
      const loot = LOOT[lootId];
      if (!loot) return "Used item.";
      if (loot.unlockAbility) {
        const key = loot.unlockAbility;
        if (unlockedAbilities[key]) {
          sfx.play("ui_click", 0.55);
          const dupMsg = `${loot.name} already unlocked — sell duplicate to Goblin Trader (+${loot.sellPrice}G)`;
          showToast(dupMsg, 2.2, loot.icon);
          return { consumed: false, message: dupMsg };
        }
        unlockedAbilities[key] = true;
        sfx.play("combine_upgrade");
        updateRunHud();
        const targetBtn =
          key === "goldShots" ? goldShotBtn : key === "goldenPotion" ? potionBtn : rescueBtn;
        pulseHudUnlock(targetBtn);
        openUnlockPopup(loot);
        const msg = `Unlocked ${loot.tutorialTitle ?? loot.name}!`;
        showToast(msg, 2.2, loot.icon);
        return { consumed: true, message: msg };
      }
      if (loot.grantGrace) {
        grace += loot.grantGrace;
        sfx.play("grace_revive", 0.65);
        updateRunHud();
        pulseHudUnlock(graceCountEl.parentElement);
        if (!seenTutorials.has("grace")) {
          seenTutorials.add("grace");
          openUnlockPopup(loot);
        }
        const msg = `Gained +${loot.grantGrace} Grace (Total: ${grace})`;
        showToast(msg, 2.0, loot.icon);
        return { consumed: true, message: msg };
      }
      const msgs: string[] = [];
      if (loot.healHp && hero.hp > 0) {
        const before = hero.hp;
        hero.hp = Math.min(hero.maxHp, hero.hp + loot.healHp);
        msgs.push(`+${Math.round(hero.hp - before)} HP`);
      }
      if (loot.restoreEp) {
        const before = ep;
        ep = Math.min(maxEp, ep + loot.restoreEp);
        msgs.push(`+${Math.round(ep - before)} EP`);
      }
      if (loot.speedBoostSec) {
        applyHasteBuff(loot.speedBoostSec);
        msgs.push(`${formatBuffDurLabel(loot.speedBoostSec)} Haste`);
      }
      if (loot.powerBoostSec) {
        applyPowerBuff(loot.powerBoostSec);
        msgs.push(`+5 PWR (${formatBuffDurLabel(loot.powerBoostSec)})`);
      }
      sfx.play("golden_potion", 0.85);
      updateRunHud();
      const text = `Used ${loot.name}: ${msgs.join(" · ") || loot.description}`;
      showToast(text, 2.2, loot.icon);
      return text;
    },
    onDropItem: (itemId, count) => {
      const label = ITEMS[itemId]
        ? `${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`
        : CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
      for (let i = 0; i < count; i++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.PI * 0.75;
        const rad = count > 1 ? 24 + (i % 2) * 8 : 24;
        const dx = Math.max(24, Math.min(616, hero.x + Math.cos(ang) * rad));
        const dz = Math.max(24, Math.min(maxWorldZ - 24, hero.z - Math.abs(Math.sin(ang)) * rad - 8));
        if (CHESTS[itemId]) {
          // Items the player drops on purpose are left alone by the Bot for 10 minutes of game time.
          chestDrops.push(dropChest(itemId, dx, dz, time + 600));
        } else {
          itemDrops.push(dropItem(itemId, dx, dz, time + 600));
        }
      }
      sfx.play("equip_gear", 0.55);
      showToast(`Dropped ${label}${count > 1 ? ` ×${count}` : ""}`, 1.8, getItemIcon(itemId));
    },
    onBlockedAction: msg => {
      showToast(msg, 1.8);
    },
  });
  inventory.setGold(getGold());
  inventory.setLevel(level);
  inventory.setCanEquip(false);
  recalcHeroCaps(false);
  hero.hp = hero.maxHp;
  ep = maxEp;
  updateBagLabel();
  updateRunHud();

  const toggleBagWithContext = () => {
    const wasOpen = inventory.isOpen();
    const near = nearestCampfireDist();
    const inCamp = Boolean(atCamp || (near.spot && near.dist < 110));
    const nearTrader = Math.hypot(hero.x - goblinTrader.x, (hero.z - goblinTrader.z) * Math.SQRT1_2) < TRADER_INTERACT_DIST;
    if (!wasOpen && mode === "play" && inCamp && !atCamp && near.spot && near.spot.burnRemaining > 0) {
      enterCampRest(true, near.spot);
    }
    inventory.setCanEquip(mode === "dev" || inCamp);
    inventory.setCanTrade(mode === "dev" || nearTrader);
    if (!wasOpen) tradingWithGoblin = false;
    inventory.toggle();
    requestAnimationFrame(() => syncSmartUI());
  };

  bagBtn.onclick = () => {
    sfx.play("ui_click");
    menuPop.hidden = true;
    closeFireUI();
    closeSpChoiceUI(false);
    closeStatsSheet(false);
    toggleBagWithContext();
  };
  window.addEventListener("keydown", e => {
    if (e.key === "i" || e.key === "I" || e.key === "Tab") {
      e.preventDefault();
      sfx.play("ui_click");
      closeFireUI();
      closeSpChoiceUI(false);
      closeStatsSheet(false);
      toggleBagWithContext();
    } else if (e.key === "p" || e.key === "P") {
      if (!inventory.isOpen() && runOverEl.hidden) {
        sfx.play("ui_click");
        setPaused(!paused);
      }
    } else if (e.key === "Escape") {
      if (!unlockPopWrap.hidden) closeUnlockPopup();
      else if (!spChoiceEl.hidden) closeSpChoiceUI(true);
      else if (!statsSheetEl.hidden) closeStatsSheet(true);
      else if (firePopOpen) closeFireUI();
      else if (cookOpen) closeCookingUI();
      else if (crafting.isOpen()) crafting.close();
      else if (inventory.isOpen()) inventory.close();
    } else if (e.code === "Space" && !inventory.isOpen() && !cookOpen && !firePopOpen && !paused && runOverEl.hidden) {
      e.preventDefault();
      triggerWeaponSpecial("w1");
    }
  });

  // Ground drops
  const coin = additions.find(p => p.kind === "coin")!;
  const piles = additions.filter(p => p.kind === "pile");
  const coinFrames = Array.from({ length: 9 }, (_, i) => {
    const img = new Image();
    img.src = coin.file.replace(".png", "-" + i + ".png");
    return img;
  });
  const icon = document.querySelector<HTMLImageElement>("#gold img")!;
  let lastCoin = -1;

  const chestTextures = Object.fromEntries(
    Object.values(CHESTS).map(c => [
      c.id,
      c.frames.map(url => {
        const t = texture(url);
        t.hasAlpha = true;
        t.anisotropicFilteringLevel = 1;
        return t;
      }),
    ])
  );

  const goldDropMatCache = new Map<string, StandardMaterial>();
  function getGoldDropMat(file: string): StandardMaterial {
    let m = goldDropMatCache.get(file);
    if (!m) {
      m = spriteMaterial("Dropped gold " + file, file);
      m.disableLighting = true;
      m.emissiveColor = Color3.White();
      goldDropMatCache.set(file, m);
    }
    return m;
  }

  const chestDropMatCache = new Map<string, StandardMaterial>();
  function getChestDropMat(chestId: string): StandardMaterial {
    let m = chestDropMatCache.get(chestId);
    if (!m) {
      m = spriteMaterial("Dropped " + chestId, CHESTS[chestId].frames[0]);
      m.diffuseTexture = chestTextures[chestId][0];
      chestDropMatCache.set(chestId, m);
    }
    return m;
  }

  function dropGold(x: number, z: number, value = 1) {
    const pile = piles[Math.floor(Math.random() * piles.length)];
    const mat = getGoldDropMat(pile.file);
    const mesh = upright("Dropped gold", pile.size, pile.size / 2, mat);
    mesh.position.set(x, height(x, z) + 0.2, z - 0.5);
    mesh.receiveShadows = false;
    const shine = new ParticleSystem("Gold glints", 8, scene);
    shine.particleTexture = glint;
    shine.emitter = new V(x, mesh.position.y + 5, z - 2);
    shine.minEmitBox = new V(-4, -3, 0);
    shine.maxEmitBox = new V(4, 4, 0);
    shine.direction1 = shine.direction2 = V.Zero();
    shine.minEmitPower = shine.maxEmitPower = 0;
    shine.gravity = V.Zero();
    shine.minSize = 2;
    shine.maxSize = 3;
    shine.minLifeTime = 0.22;
    shine.maxLifeTime = 0.38;
    shine.addColorGradient(0, new Color4(1, 0.9, 0.5, 0));
    shine.addColorGradient(0.35, new Color4(1, 0.97, 0.8, 1));
    shine.addColorGradient(1, new Color4(1, 0.8, 0.3, 0));
    shine.emitRate = 3.5;
    shine.blendMode = ParticleSystem.BLENDMODE_ADD;
    shine.start();
    return { value, mesh, shine, baseRate: 3.5 };
  }

  function dropItem(itemId: string, x: number, z: number, guardUntil = 0) {
    const item = ITEMS[itemId];
    const loot = LOOT[itemId];
    const tex = new DynamicTexture("Dropped " + itemId, { width: 32, height: 32 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
    tex.hasAlpha = true;
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    if (item) {
      drawPrototypeIcon(ctx, item);
      tex.update(true);
    }
    const iconUrl = item?.icon ?? loot?.icon;
    const mat = spriteMaterial("Dropped " + itemId, atlas);
    mat.diffuseTexture = tex;
    mat.disableLighting = true;
    mat.emissiveColor = Color3.White();
    const isSpecialDrop = Boolean(loot?.unlockAbility || loot?.grantGrace);
    const mesh = upright("Dropped " + itemId, isSpecialDrop ? 32 : loot ? 28 : 36, isSpecialDrop ? 16 : loot ? 14 : 18, mat);
    mesh.position.set(x, height(x, z) + 0.2, z - 0.5);
    mesh.receiveShadows = false;
    if (iconUrl) {
      const img = new Image();
      img.onload = () => {
        if (mesh.isDisposed()) return;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, 32, 32);
        ctx.drawImage(img, 0, 0, 32, 32);
        tex.update(true);
      };
      img.src = iconUrl;
    }
    const shine = new ParticleSystem("Gear glints", isSpecialDrop ? 10 : 6, scene);
    shine.particleTexture = glint;
    shine.emitter = new V(x, mesh.position.y + 8, z - 2);
    shine.minEmitBox = new V(-8, -4, 0);
    shine.maxEmitBox = new V(8, 8, 0);
    shine.direction1 = shine.direction2 = V.Zero();
    shine.minEmitPower = shine.maxEmitPower = 0;
    shine.gravity = V.Zero();
    shine.minSize = 2;
    shine.maxSize = isSpecialDrop ? 4 : 3;
    shine.minLifeTime = 0.25;
    shine.maxLifeTime = 0.45;
    const tint = loot?.unlockAbility
      ? new Color4(1, 0.88, 0.3, 1)
      : loot?.grantGrace
        ? new Color4(1, 0.44, 0.36, 1)
        : loot?.id === "loot-slime-gel"
          ? new Color4(0.6, 1, 0.5, 1)
          : loot?.id === "loot-wolf-meat"
            ? new Color4(1, 0.55, 0.45, 1)
            : new Color4(1, 1, 0.9, 1);
    shine.addColorGradient(0, new Color4(tint.r, tint.g, tint.b, 0));
    shine.addColorGradient(0.35, tint);
    shine.addColorGradient(1, new Color4(tint.r, tint.g, tint.b, 0));
    const baseRate = isSpecialDrop ? 6 : 3;
    shine.emitRate = baseRate;
    shine.blendMode = ParticleSystem.BLENDMODE_ADD;
    shine.start();
    return { itemId, mesh, mat, tex, shine, baseRate, guardUntil, mustLeave: guardUntil > 0 };
  }

  function dropChest(chestId: string, x: number, z: number, guardUntil = 0) {
    const frames = chestTextures[chestId];
    const mat = getChestDropMat(chestId);
    const mesh = upright("Dropped " + chestId, 34, 17, mat);
    mesh.position.set(x, height(x, z) + 0.1, z - 0.6);
    cast(mesh);
    return { chestId, frames, mat, mesh, guardUntil, mustLeave: guardUntil > 0 };
  }

  const goldDrops: ReturnType<typeof dropGold>[] = [];
  const itemDrops: ReturnType<typeof dropItem>[] = [];
  const chestDrops: ReturnType<typeof dropChest>[] = [];

  function clearDrops() {
    while (goldDrops.length) {
      const d = goldDrops.pop()!;
      d.shine.dispose(false);
      d.mesh.dispose();
    }
    while (itemDrops.length) {
      const g = itemDrops.pop()!;
      g.shine.dispose(false);
      g.mesh.dispose();
      g.mat.dispose();
      g.tex.dispose();
    }
    while (chestDrops.length) {
      const c = chestDrops.pop()!;
      uncast(c.mesh);
      c.mesh.dispose();
    }
  }

  // Action button handlers: Gold Shots, Golden Potion, W1/W2 Specials, Rescue Strike
  goldShotBtn.onclick = () => {
    if (!unlockedAbilities.goldShots || hero.hp <= 0) return;
    if (!goldShotsOn) {
      const cost = goldShotCost();
      if (getGold() < cost) {
        showToast(`Need ${cost}G for Gold Shots`, 1.4, "./hud/gold-shot.png");
        return;
      }
      goldShotsOn = true;
      sfx.play("goldshot_charge");
      spawnGoldShotChargeVfx(hero.x, hero.z);
      showToast(`Gold Shots ON (2× dmg · ${cost}G/hit)`, 1.6, "./hud/gold-shot.png");
    } else {
      goldShotsOn = false;
      sfx.play("ui_click");
      showToast("Gold Shots OFF", 1.2, "./hud/gold-shot.png");
    }
    updateRunHud();
  };

  potionBtn.onclick = () => {
    if (!unlockedAbilities.goldenPotion || hero.hp <= 0 || time < potionReadyAt) return;
    const cost = goldenPotionCost();
    if (getGold() < cost) {
      showToast(`Need ${cost}G for Golden Potion`, 1.4, "./hud/golden-potion.png");
      return;
    }
    setGold(getGold() - cost);
    const healHp = Math.round(hero.maxHp * 0.55);
    const healEp = Math.round(maxEp * 0.55);
    hero.hp = Math.min(hero.maxHp, hero.hp + healHp);
    ep = Math.min(maxEp, ep + healEp);
    potionReadyAt = time + 8;
    sfx.play("golden_potion");
    spawnBurst(hero.x, hero.z, new Color4(0.35, 1, 0.72, 1), 26, 18, new Color4(1, 0.9, 0.4, 1));
    spawnFloatingText(hero.x, 42, hero.z, `+${healHp} HP`, "heal");
    showToast(`Golden Potion (-${cost}G) · +${healHp} HP · +${healEp} EP`, 1.8, "./hud/golden-potion.png");
    updateRunHud();
  };

  rescueBtn.onclick = () => {
    if (!unlockedAbilities.rescueStrike || hero.hp <= 0 || grace < 1 || rescueUsedStretch === stretch) return;
    const onScreen = enemies.filter(en => {
      if (en.hp <= 0) return false;
      const dx = Math.abs(en.x - camera.position.x);
      const dz = Math.abs(en.z - (camera.position.z + 800)) * Math.SQRT1_2;
      return dx <= camera.orthoRight! + 40 && dz <= camera.orthoTop! + 50;
    });
    if (onScreen.length === 0) {
      showToast("No enemies on screen to smite", 1.4, "./hud/rescue-strike.png");
      return;
    }
    grace--;
    rescueUsedStretch = stretch;
    sfx.play("rescue_strike");
    // Dramatic golden-white screen flash
    smiteFlashEl.style.transition = "none";
    smiteFlashEl.style.opacity = "0.92";
    void smiteFlashEl.offsetHeight;
    smiteFlashEl.style.transition = "opacity 0.55s ease-out";
    smiteFlashEl.style.opacity = "0";

    shakeMag = 5.5;
    for (const en of onScreen) {
      spawnFlashCard(en.x, height(en.x, en.z) + 26, en.z, 38, 0.4, "#ffffff", 1.35, 0, 2.5);
      spawnFlashCard(en.x, height(en.x, en.z) + 26, en.z + 0.1, 48, 0.48, "#ffd54a", 1.4, Math.PI / 4, -1.8);
      spawnBurst(en.x, en.z, new Color4(1, 0.9, 0.35, 1), 26, 22, new Color4(1, 1, 1, 1));
      applyDamage(hero, en, en.hp + 9999, time, true);
    }
    showToast(`RESCUE STRIKE! Wiped ${onScreen.length} enemies (-1 Grace)`, 2.5, "./hud/rescue-strike.png");
    updateRunHud();
  };

  // Mode toggle & Dev 3★ loader inside MENU
  let devTarget: { x: number; z: number } | null = null;
  let campTarget: { x: number; z: number } | null = null;
  let activeCampFire: (typeof fires)[number] | null = null;
  let steerTarget: { x: number; z: number } | null = null;
  let steerUntil = 0;
  let priorityTarget: Actor | null = null;
  let pendingSpecial: { hand: "w1" | "w2"; target: Actor } | null = null;

  // Compact Campfire Cooking state (1-by-1 interactive heat gauge)
  let cookOpen = false;
  let cookSelectedId: string | null = null;
  let cookSizzling = false;
  let cookPos = 0; // 0..1 cursor position across heat bar
  let cookSpeed = 0.56; // crosses bar in ~1.78s

  // Campfire Lighting / Stoking UI state
  let firePopOpen = false;
  let fireTargetSpot: FireSpot | null = null;
  let fireWoodChoice = 1;
  let fireKindlingChoice: string | null = null;

  const countWoodInBag = () => bag.filter(id => isCampFuel(id)).length;
  const getKindlingCounts = () => {
    const counts = new Map<string, number>();
    for (const id of bag) {
      if (isCampKindling(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  };
  const formatBurnTime = (sec: number) => {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? "0" : ""}${rem}`;
  };

  function closeFireUI() {
    firePopOpen = false;
    fireTargetSpot = null;
    firePopEl.hidden = true;
    syncSmartUI();
  }

  const FIRE_KINDLING_REQ = 5;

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
    // Auto-sort kindling ascending by count so lighting a fire defaults to whichever kindling the player has the LEAST of first.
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

  fireBtn.onclick = () => {
    if (hero.hp <= 0) return;
    sfx.play("ui_click");
    if (firePopOpen) {
      closeFireUI();
      return;
    }
    closeCookingUI();
    const { spot } = nearestCampfireDist();
    if (!spot || spot.burnRemaining > 0) return;
    fireTargetSpot = spot;
    fireWoodChoice = 1;
    fireKindlingChoice = null;
    firePopOpen = true;
    firePopEl.hidden = false;
    syncHudOffset();
    renderFireUI();
  };
  fireCloseBtn.onclick = () => {
    sfx.play("ui_click");
    closeFireUI();
  };
  fireActBtn.onclick = () => {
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

    // Consume 1-3 Firewood
    let remainingWood = fireWoodChoice;
    for (let i = bag.length - 1; i >= 0 && remainingWood > 0; i--) {
      if (isCampFuel(bag[i])) {
        bag.splice(i, 1);
        remainingWood--;
      }
    }
    // Consume 5 Kindling of any type (preferred/least-owned type first, spilling over to other kindling types cleanly)
    const burnOrder = Array.from(kindlingMap.keys()).sort((a, b) => {
      if (a === fireKindlingChoice) return -1;
      if (b === fireKindlingChoice) return 1;
      return (kindlingMap.get(a) ?? 0) - (kindlingMap.get(b) ?? 0) || a.localeCompare(b);
    });
    let remainingKindling = FIRE_KINDLING_REQ;
    for (const kId of burnOrder) {
      for (let i = bag.length - 1; i >= 0 && remainingKindling > 0; i--) {
        if (bag[i] === kId) {
          bag.splice(i, 1);
          remainingKindling--;
        }
      }
      if (remainingKindling <= 0) break;
    }

    lightCampfire(spot, fireWoodChoice);
    sfx.playFireLight();
    const fz = depth(spot.row);
    spawnBurst(spot.x, fz, new Color4(1, 0.72, 0.2, 1), 24, 16, new Color4(1, 0.35, 0.08, 1));
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
    closeFireUI();

    if (mode === "play" && !atCamp) {
      enterCampRest(true, spot);
    }
    showToast(`Lit campfire (${fireWoodChoice}× Wood + ${FIRE_KINDLING_REQ}× Kindling · ${formatBurnTime(spot.burnRemaining)})`, 2.4, SPRITE_FIRE_ROARING);
  };

  const steerRing = makeGroundRing("Steer ring", "#f7d45c", 14);
  const focusRing = makeGroundRing("Focus ring", "#ff5e4d", 18);

  const hasRawMeatInBag = () => bag.some(id => Boolean(LOOT[id]?.cookable));

  function closeCookingUI() {
    cookOpen = false;
    cookSizzling = false;
    cookPos = 0;
    sfx.stopCookSizzle();
    cookPopEl.hidden = true;
    cookCursorEl.style.left = "0%";
    cookActBtn.classList.remove("sizzling");
    cookActBtn.innerHTML = `<img class="camp-ico-sm" src="${SPRITE_FIRE_ROARING}" alt=""><span>PUT ON FIRE</span>`;
    syncSmartUI();
  }

  function renderCookingUI() {
    const counts = new Map<string, number>();
    for (const id of bag) {
      if (LOOT[id]?.cookable) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const ids = Array.from(counts.keys());
    if (!cookSelectedId || !counts.has(cookSelectedId)) {
      cookSelectedId = ids[0] ?? null;
    }
    cookListEl.replaceChildren();
    if (ids.length === 0) {
      const empty = document.createElement("span");
      empty.className = "cook-empty";
      empty.textContent = "No raw meat in bag (hunt Pigs or Wolves).";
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
        sfx.play("ui_click", 0.7);
        renderCookingUI();
      };
      cookListEl.appendChild(b);
    }
    cookActBtn.disabled = false;
    cookActBtn.classList.toggle("sizzling", cookSizzling);
    const selDef = cookSelectedId ? LOOT[cookSelectedId] : undefined;
    const cookIco = cookSizzling ? SPRITE_FIRE_ROARING : selDef?.icon ?? SPRITE_FIRE_ROARING;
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
    const idx = bag.indexOf(rawId);
    const def = LOOT[rawId];
    if (idx === -1 || !def?.cookedTiers) {
      renderCookingUI();
      return;
    }
    bag.splice(idx, 1);

    let outcomeId: string | null = null;
    let tierLabel = "";
    if (pos < 0.12 || pos > 0.88) {
      // Destroyed / burnt to ash
      sfx.playCookOutcome("burn");
      spawnBurst(hero.x, hero.z, new Color4(0.35, 0.32, 0.3, 0.9), 14, 12, new Color4(0.85, 0.32, 0.12, 0.9));
      cookResultEl.innerHTML = `<span style="color:#ff8672">Burnt ${def.name}!</span>`;
      showToast(`Burnt ${def.name} to ash!`, 1.8, def.icon);
    } else if (pos >= 0.475 && pos <= 0.525) {
      outcomeId = def.cookedTiers[3];
      tierLabel = "3★ PERFECT!";
      sfx.playCookOutcome(3);
      spawnBurst(hero.x, hero.z, new Color4(1, 0.86, 0.3, 1), 24, 16, new Color4(1, 1, 0.9, 1));
    } else if (pos >= 0.43 && pos <= 0.57) {
      outcomeId = def.cookedTiers[2];
      tierLabel = "2★ SAVORY!";
      sfx.playCookOutcome(2);
      spawnBurst(hero.x, hero.z, new Color4(1, 0.68, 0.25, 1), 16, 12, new Color4(1, 0.9, 0.55, 1));
    } else if (pos >= 0.34 && pos <= 0.66) {
      outcomeId = def.cookedTiers[1];
      tierLabel = "1★ CHARRED";
      sfx.playCookOutcome(1);
    } else {
      outcomeId = def.cookedTiers[0];
      tierLabel = "0★ LUKEWARM";
      sfx.playCookOutcome(0);
    }

    if (outcomeId) {
      bag.push(outcomeId);
      const outDef = LOOT[outcomeId];
      const color = FOOD_STAR_COLORS[outDef.star ?? 0];
      cookResultEl.innerHTML = `<img src="${outDef.icon}" alt=""><span style="color:${color}">${tierLabel}</span> <span>+${outDef.healHp} HP</span>`;
      showToast(`Cooked ${outDef.name} (${outDef.star}★ · +${outDef.healHp} HP)`, 2.0, outDef.icon);
    }
    cookPos = 0;
    cookCursorEl.style.left = "0%";
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
    if (!hasRawMeatInBag()) {
      closeCookingUI();
    } else {
      renderCookingUI();
    }
  }

  // Camp crafting (arrows for now): works at any camp, lit or cold, and pauses the Bot like cooking.
  const crafting = createCraftingUI({
    host: cookPopEl.parentElement ?? viewport,
    bag,
    getBagCapacity: () => inventory.getBagCapacity(),
    onBagChanged: () => {
      if (inventory.isOpen()) inventory.refresh();
    },
    onLayout: () => {
      syncHudOffset();
      syncSmartUI();
    },
    toast: (text, sec, icon) => showToast(text, sec, icon),
  });
  craftBtn.onclick = () => {
    if (hero.hp <= 0) return;
    sfx.play("ui_click");
    closeFireUI();
    closeCookingUI();
    if (crafting.isOpen()) crafting.close();
    else crafting.open();
  };

  cookBtn.onclick = () => {
    if (hero.hp <= 0) return;
    const near = nearestCampfireDist();
    const fireSpot = activeCampFire ?? near.spot;
    if (!fireSpot || fireSpot.burnRemaining <= 0) {
      showToast("Light the campfire first!", 1.8, SPRITE_FIRE_COLD);
      return;
    }
    sfx.play("ui_click");
    closeFireUI();
    if (cookOpen) {
      closeCookingUI();
    } else {
      // Auto-rest at camp when opening campfire cooking in Play mode
      if (mode === "play" && !atCamp) {
        enterCampRest(true, fireSpot);
      }
      cookOpen = true;
      cookPopEl.hidden = false;
      syncHudOffset();
      cookSizzling = false;
      cookPos = 0;
      cookCursorEl.style.left = "0%";
      cookResultEl.textContent = "Tap Cook, then pull off on gold for 3★!";
      renderCookingUI();
    }
  };
  cookCloseBtn.onclick = () => {
    sfx.play("ui_click");
    closeCookingUI();
  };
  cookActBtn.onclick = () => {
    if (!cookSelectedId) return;
    if (!cookSizzling) {
      cookSizzling = true;
      cookPos = 0;
      cookSpeed = 0.54 + Math.random() * 0.14;
      cookCursorEl.style.left = "0%";
      sfx.startCookSizzle();
      renderCookingUI();
    } else {
      resolveCookAttempt(cookPos);
    }
  };

  function setMode(next: "play" | "dev") {
    mode = next;
    modeBtn.textContent = mode === "play" ? "Mode: Play" : "Mode: Dev";
    devGearBtn.hidden = mode !== "dev";
    devTarget = null;
    steerTarget = null;
    if (mode === "dev") atCamp = false;
    menuPop.hidden = true;
    sfx.play("ui_click");
    showToast(mode === "play" ? "Play mode · Auto-run active (tap to steer)" : "Dev mode · Tap anywhere to move");
  }
  modeBtn.onclick = () => setMode(mode === "play" ? "dev" : "play");

  devGearBtn.onclick = () => {
    hero.equipped.head = "cloth-head-3";
    hero.equipped.shoulders = "cloth-shoulders-3";
    hero.equipped.chest = "cloth-chest-3";
    hero.equipped.gloves = "cloth-hands-3";
    hero.equipped.pants = "cloth-pants-3";
    hero.equipped.boots = "cloth-boots-3";
    hero.equipped.weapon1 = "weapon-sword-0";
    hero.equipped.weapon2 = "weapon-shank-1";
    bag.splice(
      0,
      bag.length,
      "cloth-head-0", "cloth-shoulders-0", "cloth-chest-0", "cloth-hands-0", "cloth-pants-0", "cloth-boots-0",
      "cloth-head-1", "cloth-shoulders-1", "cloth-chest-1", "cloth-hands-1", "cloth-pants-1", "cloth-boots-1",
      "cloth-head-2", "cloth-shoulders-2", "cloth-chest-2", "cloth-hands-2", "cloth-pants-2", "cloth-boots-2",
      "cloth-head-0", "loot-bear-fur", "loot-cow-milk", "loot-slime-gel", "loot-pork-chop", "loot-boar-tusk", "loot-spider-silk", "loot-shroom-cap", "weapon-bow-0",
      "loot-firewood", "loot-firewood", "loot-firewood", "loot-dry-grass", "loot-dry-grass", "loot-grace-feather",
      "loot-metal-scraps", "loot-rusty-scraps", "loot-leather-scraps", "loot-wood-scraps",
      "weapon-bow-1", "loot-metal-scraps", "loot-wood-scraps", "loot-egg", "loot-raw-chicken",
      // Crafting test stock: enough for 100 attempts of each arrow tier (1 Firewood + 4 Feathers + 1 scrap each).
      ...Array<string>(300).fill("loot-firewood"),
      ...Array<string>(1200).fill("loot-feather"),
      ...Array<string>(100).fill("loot-wood-scraps"),
      ...Array<string>(100).fill("loot-rusty-scraps"),
      ...Array<string>(100).fill("loot-metal-scraps"),
      ...Array<string>(15).fill("ammo-arrow-0"),
      ...Array<string>(5).fill("ammo-arrow-2")
    );
    setGold(Math.max(getGold(), 120));
    grace = Math.max(grace, 3);
    unspentSP = Math.max(unspentSP, 3);
    spPulseUntil = performance.now() + 15000;
    unlockedAbilities.goldShots = true;
    unlockedAbilities.goldenPotion = true;
    unlockedAbilities.rescueStrike = true;
    recalcHeroCaps(false);
    hero.hp = hero.maxHp;
    ep = maxEp;
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
    menuPop.hidden = true;
    sfx.play("equip_gear");
    void hero.sheet!.compose(hero.equipped);
    showToast("Loaded 3★ Cloth + Dual Weapons + All Relics + 120G");
  };

  resBtn.onclick = () => {
    sfx.play("ui_click");
    const info = stepResolution();
    updateResButton();
    showToast(`Resolution: ${info.artWidth}×${info.artHeight} (${info.scale}× integer scale)`);
  };

  function respawnAllEnemies(currentStretch: number) {
    // Cleanly dispose any extra actors added by previous higher stretches before rebuilding
    while (enemies.length > ENCOUNTER_SLOTS.length) {
      const extra = enemies.pop()!;
      if (priorityTarget === extra) priorityTarget = null;
      disposeActor(extra);
    }

    // Reset the 24 base road encounters with fresh fixed-stat rolls (no stat inflation)
    enemies.forEach((e, i) => {
      const zoneHint = i / (ENCOUNTER_SLOTS.length - 1);
      const st = buildEnemyStats(e.kind, zoneHint);
      e.danger = st.strength;
      e.baseHp = st.baseHp;
      e.baseDmg = st.baseDmg;
      e.baseSpeed = st.speed;
      e.aggro = st.aggro;
      e.xpReward = st.xp;
      e.equipped = e.kind === "human" ? rollNpcEquipment(st.strength) : {};
      e.equipStats = sumEquipmentStats(e.equipped);
      e.maxHp = e.baseHp + e.equipStats.hp;
      e.hp = e.maxHp;
      e.x = Math.max(40, Math.min(600, road(e.spawnRow) + e.offsetX));
      e.z = depth(e.spawnRow);
      e.dir = "south";
      e.action = "idle";
      e.start = time;
      e.next = time;
      e.respawnAt = 0;
      if (e.sheet) void e.sheet.compose(e.equipped);
    });

    // Surviving into higher stretches spawns MORE enemies & extra Bears (instead of inflating stats!)
    if (currentStretch > 1) {
      const extraTier = currentStretch - 1;
      const extraBears = Math.min(8, extraTier * 2);
      const extraBandits = Math.min(BANDIT_CONFIG.maxExtra, extraTier * BANDIT_CONFIG.extraPerStretch);
      const extraWildlife = Math.min(28, extraTier * 5);

      const spawnExtra = (kind: MobKind, minRow: number, maxRow: number) => {
        const row = pickSafeSpawnRow(minRow, maxRow);
        const zoneHint = Math.max(0, Math.min(1, (3100 - row) / 10000));
        const st = buildEnemyStats(kind, zoneHint);
        const offsetX = Math.round((Math.random() - 0.5) * 44);
        const actor = makeActor({
          name: `${MOB_NAMES[kind]} ${enemies.length + 1}`,
          kind,
          row,
          offsetX,
          equipped: kind === "human" ? rollNpcEquipment(st.strength) : {},
          danger: st.strength,
          ...st,
        });
        actor.start = time;
        actor.next = time;
        if (actor.sheet) void actor.sheet.compose(actor.equipped);
        enemies.push(actor);
      };

      // Extra Bears: mainly woodland & deep forest, with occasional bold bears roaming south on St.3+
      for (let i = 0; i < extraBears; i++) {
        const southAllowed = currentStretch >= 3 && i % 3 === 2;
        spawnExtra("bear", -6820, southAllowed ? 1600 : -450);
      }

      // Extra Bandits across meadow & forest (hooked to BANDIT_CONFIG)
      for (let i = 0; i < extraBandits; i++) {
        spawnExtra("human", -6820, 2200);
      }

      // Extra biome-appropriate wildlife packs along the 3-chunk road
      const meadowKinds: MobKind[] = ["pig", "cow", "slime", "boar", "chicken"];
      const woodlandKinds: MobKind[] = ["boar", "wolf", "spider", "shroom"];
      const forestKinds: MobKind[] = ["wolf", "spider", "shroom", "boar"];
      for (let i = 0; i < extraWildlife; i++) {
        const band = i % 3;
        if (band === 0) {
          spawnExtra(meadowKinds[Math.floor(Math.random() * meadowKinds.length)], 320, 2980);
        } else if (band === 1) {
          spawnExtra(woodlandKinds[Math.floor(Math.random() * woodlandKinds.length)], -3520, -60);
        } else {
          spawnExtra(forestKinds[Math.floor(Math.random() * forestKinds.length)], -6820, -3720);
        }
      }
    }
  }

  function resetBotRun() {
    runOverEl.hidden = true;
    clearDrops();
    stretch = 1;
    distanceMeters = 0;
    lastRow = 3380;
    level = 1;
    xp = 0;
    grace = 0;
    kills = 0;
    unlockedAbilities.goldShots = false;
    unlockedAbilities.goldenPotion = false;
    unlockedAbilities.rescueStrike = false;
    seenTutorials.clear();
    closeUnlockPopup();
    goldShotsOn = false;
    rescueUsedStretch = 0;
    atCamp = false;
    campTarget = null;
    activeCampFire = null;
    tradingWithGoblin = false;
    closeCookingUI();
    closeFireUI();
    randomizeCampfires();
    spawnGoblinTrader(time);
    inventory.restockShop();
    clearLevelUpVfx();
    graceAnim = null;
    graceRedRing.isVisible = false;
    graceFeatherEl.hidden = true;
    steerTarget = null;
    devTarget = null;
    priorityTarget = null;
    pendingSpecial = null;
    potionReadyAt = 0;
    w1ReadyAt = 0;
    w2ReadyAt = 0;
    hasteUntil = 0;
    hasteMaxDur = 600;
    powerBoostUntil = 0;
    powerBoostMaxDur = 600;
    inventory.setBagCapacity(DEFAULT_BAG_CAPACITY);
    setPaused(false);
    invulnUntil = time + 1.5;
    for (const k of Object.keys(hero.equipped) as (keyof EquippedMap)[]) delete hero.equipped[k];
    hero.equipped.weapon1 = "weapon-club-0";
    bag.splice(0, bag.length, "loot-wolf-meat", "chest-wooden", "weapon-shank-0", "loot-firewood", "loot-dry-grass");
    setGold(25);
    unspentSP = 0;
    spPulseUntil = 0;
    allocatedStats = createEmptyAllocation();
    closeSpChoiceUI(false);
    closeStatsSheet(false);
    inventory.setLevel(1);
    recalcHeroCaps(false);
    hero.hp = hero.maxHp;
    ep = maxEp;
    hero.x = road(3380);
    hero.z = depth(3380);
    hero.dir = "north";
    hero.action = "idle";
    hero.start = time;
    hero.next = time;
    respawnAllEnemies(1);
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
    sfx.onNewRun();
    sfx.play("ui_click");
    void hero.sheet!.compose(hero.equipped);
    showToast("New Bot begins the run!");
  }
  newBotBtn.onclick = resetBotRun;

  function nearestCampfireDist() {
    let best = Infinity;
    let spot: FireSpot | undefined = fires[0];
    for (const f of fires) {
      const d = Math.hypot(hero.x - f.x, (hero.z - depth(f.row)) * Math.SQRT1_2);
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
      const d = Math.hypot(hero.x - f.x, (hero.z - depth(f.row)) * Math.SQRT1_2);
      if (d < best) best = d;
    }
    return best;
  }

  function enterCampRest(quiet = false, chosenSpot?: FireSpot) {
    const spot = chosenSpot ?? nearestCampfireDist().spot;
    if (!spot || spot.burnRemaining <= 0) {
      showToast("Campfire is cold — light it with Firewood & Kindling first!", 2.2, SPRITE_FIRE_COLD);
      return;
    }
    atCamp = true;
    steerTarget = null;
    campTarget = null;
    activeCampFire = spot;
    inventory.setCanEquip(true);
    if (!quiet) {
      showToast(
        "Resting at Camp · Equip gear, Cook, or tap to walk around",
        2.6,
        "./meadow/woodland/846b006e-c814-4aeb-8f68-7455509a826b.png"
      );
    }
  }

  campBtn.onclick = () => {
    if (hero.hp <= 0) return;
    sfx.play("ui_click");
    if (!atCamp) {
      enterCampRest(false);
    } else {
      atCamp = false;
      campTarget = null;
      activeCampFire = null;
      closeCookingUI();
      closeFireUI();
      showToast("Continuing run!");
    }
  };

  canvas.addEventListener("pointerdown", e => {
    if (!spChoiceEl.hidden) {
      closeSpChoiceUI(true);
      return;
    }
    if (!statsSheetEl.hidden) {
      closeStatsSheet(true);
      return;
    }
    if (firePopOpen) {
      closeFireUI();
      return;
    }
    if (cookOpen) {
      if (!cookSizzling) closeCookingUI();
      return;
    }
    if (inventory.isOpen() || !runOverEl.hidden || !hero.hp) return;
    const rect = canvas.getBoundingClientRect();
    const pick = scene.pick(e.clientX - rect.left, e.clientY - rect.top, m => terrains.includes(m as Mesh));
    if (!pick?.pickedPoint) return;
    const p = pick.pickedPoint;

    if (mode === "dev") {
      devTarget = p.clone();
      return;
    }

    // While resting at camp, player controls the Bot freely around camp;
    // run only resumes if they walk too far from camp or tap "Continue Run ▶".
    if (atCamp) {
      campTarget = p.clone();
      return;
    }

    let tappedEnemy: Actor | null = null;
    let bestDist = 28;
    for (const en of enemies) {
      if (en.hp <= 0) continue;
      const d = Math.hypot(en.x - p.x, (en.z - p.z) * Math.SQRT1_2);
      if (d < bestDist) {
        bestDist = d;
        tappedEnemy = en;
      }
    }
    if (tappedEnemy) {
      priorityTarget = tappedEnemy;
      if (pendingSpecial) pendingSpecial.target = tappedEnemy;
      steerTarget = null;
      sfx.play("ui_click", 0.7);
      showToast(`Priority target: ${tappedEnemy.name.replace(/\s+\d+$/, "")}`, 1.4);
      return;
    }

    pendingSpecial = null;
    bowShot = null;
    pendingBowSpecial.hand = null;
    bowKite = null;
    steerTarget = p.clone();
    steerUntil = time + 1.45;
  });

  const fire = campfire();
  const weather = createWeatherSystem(scene, {
    onThunder: power => sfx.playThunder(power),
  });
  weatherBtn.textContent = weather.getButtonLabel();
  weatherBtn.onclick = () => {
    weather.stepMode(time);
    const lbl = weather.getButtonLabel();
    weatherBtn.textContent = lbl;
    sfx.play("ui_click");
    showToast(lbl, 1.8);
  };
  function pose(a: Actor, action: Action, t: number) {
    if (a.action !== action) {
      a.action = action;
      a.start = t;
      a.animPhase = 0;
    }
  }

  function move(a: Actor, x: number, z: number, speed: number, dt: number) {
    const dx = x - a.x;
    const dz = z - a.z;
    const d = Math.hypot(dx, dz * Math.SQRT1_2);
    if (d < 0.25) return false;
    const step = Math.min(1, (speed * dt) / d);
    a.dir = face(dx, dz);
    a.x = Math.max(24, Math.min(616, a.x + dx * step));
    a.z = Math.max(24, Math.min(maxWorldZ - 24, a.z + dz * step));
    return true;
  }

  function awardXp(amount: number) {
    xp += amount;
    let xpNeed = getNextLevelExp(level);
    let leveled = false;
    while (xp >= xpNeed) {
      xp -= xpNeed;
      level++;
      unspentSP += SP_PER_LEVEL;
      spPulseUntil = performance.now() + 15000;
      leveled = true;
      inventory.setLevel(level);
      recalcHeroCaps(true);
      hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.3);
      ep = Math.min(maxEp, ep + maxEp * 0.3);
      triggerLevelUpVfx(level);
      showToast(`Level Up! Bot reached Lv.${level} (+${SP_PER_LEVEL} SP)`, 2.5);
      xpNeed = getNextLevelExp(level);
    }
    if (leveled && !inventory.isOpen() && hero.hp > 0) {
      openSpChoiceUI(true);
    }
    if (inventory.isOpen()) inventory.refresh();
  }

  function handleEnemyDeath(b: Actor, t: number) {
    kills++;
    awardXp(b.xpReward);
    if (priorityTarget === b) priorityTarget = null;

    if (b.kind === "chicken") {
      // No death clip: the chicken vanishes in a puff of white feathers.
      spawnBurst(b.x, b.z, new Color4(1, 0.98, 0.92, 1), 22, 14, new Color4(0.93, 0.88, 0.76, 1));
    } else if (b.kind === "slime" || b.kind === "shroom") {
      sfx.play("slime_splat");
      spawnSplatter(b.x, b.z, "slime", 30, 1.15);
    } else if (b.kind === "wolf" || b.kind === "bear" || b.kind === "boar") {
      sfx.play("wolf_death");
      spawnSplatter(b.x, b.z, "blood", b.kind === "bear" ? 36 : 28, 1.15);
    } else {
      spawnSplatter(b.x, b.z, "blood", 28, 1.15);
    }

    const st = getLiveHeroStats();
    // Only Humans (Bandits) and Special Mobs (Bears, Walking Toadstools) drop gold!
    const baseGold =
      b.kind === "human"
        ? Math.round(5 + b.danger * 9)
        : b.kind === "bear"
          ? Math.round(14 + b.danger * 10)
          : b.kind === "shroom"
            ? 5
            : 0;
    const goldVal = baseGold > 0 ? Math.max(1, Math.round(baseGold * (1 + (st.rareFindMult - 1) * 0.35))) : 0;
    if (goldVal > 0) {
      goldDrops.push(dropGold(b.x - 9, b.z, goldVal));
    }

    // Restrained wildlife drop rates (scaled by Luck's DropRateMult)
    const UNIQUE_LOOT: Partial<Record<MobKind, { id: string; chance: number }>> = {
      slime: { id: "loot-slime-gel", chance: 0.38 },
      wolf: { id: "loot-wolf-meat", chance: 0.38 },
      cow: { id: "loot-cow-milk", chance: 0.42 },
      pig: { id: "loot-pork-chop", chance: 0.42 },
      boar: { id: "loot-boar-tusk", chance: 0.38 },
      bear: { id: "loot-bear-fur", chance: 0.55 },
      spider: { id: "loot-spider-silk", chance: 0.38 },
      shroom: { id: "loot-shroom-cap", chance: 0.42 },
    };

    if (b.kind === "human") {
      const worn = Object.entries(b.equipped).filter(([, id]) => Boolean(id)) as [keyof EquippedMap, string][];
      // 70% of worn equipment is destroyed on death at base Luck (30% intact base, capped at 55% with Luck).
      // Destroyed pieces drop fitting raw-material scraps matching the equipment's material & condition.
      const intactOdds = Math.min(0.55, 0.3 * st.dropRateMult);
      worn.forEach(([slot, id], i) => {
        const angle = (i / Math.max(1, worn.length)) * Math.PI * 2;
        const dropId = Math.random() < intactOdds ? id : rollDestroyedScrapId(id);
        itemDrops.push(dropItem(dropId, b.x + 10 + Math.cos(angle) * 6, b.z + Math.sin(angle) * 4));
        delete b.equipped[slot];
      });
      if (worn.length && b.sheet) void b.sheet.compose(b.equipped);
    } else if (b.kind === "chicken") {
      const feathers = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < feathers; i++) itemDrops.push(dropItem("loot-feather", b.x + 6 - i * 5, b.z - 8 + (i % 2) * 4));
      if (Math.random() < Math.min(0.95, 0.45 * st.dropRateMult)) itemDrops.push(dropItem("loot-raw-chicken", b.x + 10, b.z + 2));
      if (Math.random() < Math.min(0.95, 0.3 * st.dropRateMult)) itemDrops.push(dropItem("loot-egg", b.x - 4, b.z + 6));
    } else {
      const drop = UNIQUE_LOOT[b.kind];
      if (drop && Math.random() < Math.min(0.95, drop.chance * st.dropRateMult)) {
        itemDrops.push(dropItem(drop.id, b.x + 10, b.z + 2));
      }
    }

    // Bonus campfire fuel (Firewood) & kindling (Dry Grass) drops along the wilderness road
    const woodChance =
      (b.kind === "bear" || b.kind === "boar" || b.kind === "shroom" || b.kind === "human"
        ? 0.34
        : 0.16) * st.dropRateMult;
    const grassChance =
      (b.kind === "pig" || b.kind === "cow" || b.kind === "slime"
        ? 0.32
        : 0.18) * st.dropRateMult;
    if (Math.random() < Math.min(0.85, woodChance)) {
      itemDrops.push(dropItem("loot-firewood", b.x - 10, b.z + 4));
    } else if (Math.random() < Math.min(0.85, grassChance)) {
      itemDrops.push(dropItem("loot-dry-grass", b.x - 10, b.z + 4));
    }

    // Plain Feathers (arrow fletching) turn up now and then in wildlife & bandit loot.
    if (b.kind !== "bear" && b.kind !== "chicken" && Math.random() < Math.min(0.6, 0.12 * st.dropRateMult)) {
      const n = 1 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) itemDrops.push(dropItem("loot-feather", b.x + 4 - i * 6, b.z - 8));
    }

    // Rare artifact & stackable Grace Feather discovery drops (scaled by Luck's RareFindMult)
    const dropTier =
      b.kind === "bear"
        ? "boss"
        : b.kind === "human"
          ? "bandit"
          : b.kind === "boar" || b.kind === "wolf" || b.kind === "spider" || b.kind === "shroom"
            ? "mid"
            : "weak";
    const discoveryDrop = rollEnemyDiscoveryDrop(dropTier, getDiscoveryCtx(itemDrops.map(d => d.itemId)));
    if (discoveryDrop) {
      itemDrops.push(dropItem(discoveryDrop, b.x + 12, b.z - 6));
    }

    // Reduced chest odds scaled by Luck's DropRateMult & RareFindMult
    const chestChance = Math.min(0.85, (b.kind === "bear" ? 0.45 : 0.16 + b.danger * 0.08) * st.dropRateMult);
    if (Math.random() < chestChance) {
      const luckDanger = Math.min(1, b.danger + (st.rareFindMult - 1) * 0.25);
      chestDrops.push(dropChest(rollChestId(luckDanger), b.x, b.z - 12));
    }
    // Killed mobs stay dead until the next stretch (respawnAllEnemies on a new road run).
    pose(b, "death", t);
  }

  function applyDamage(attacker: Actor, target: Actor, rawDamage: number, t: number, empowered = false, isCrit = false) {
    if (target.hp <= 0) return;
    if (target === hero && t < invulnUntil) return;
    if (attacker === hero || target === hero) lastCombat = t;

    let finalDamage = rawDamage;
    let blocked = false;
    if (target === hero && rawDamage > 0 && rawDamage < 5000) {
      const st = getLiveHeroStats();
      if (Math.random() < st.dodgeChance) {
        spawnFloatingText(hero.x, 44, hero.z, "DODGE", "normal");
        return;
      }
      if (Math.random() < st.blockChance) {
        blocked = true;
        finalDamage = Math.max(1, Math.round(rawDamage * (1 - st.blockDmgRdct)));
      }
    }

    target.hitFlashUntil = t + (isCrit ? 0.14 : 0.09);
    // Any hit from the Bot provokes the target, so ranged shots make mobs charge in instead of ignoring the shooter.
    if (attacker === hero && target !== hero) target.provokedUntil = t + 8;
    target.hp = Math.max(0, target.hp - finalDamage);

    // Hit particles + juicy combat numbers + micro camera shake!
    if (target !== hero) {
      spawnSplatter(
        target.x,
        target.z,
        target.kind === "slime" || target.kind === "shroom" ? "slime" : "blood",
        isCrit ? 16 : empowered ? 12 : 7,
        isCrit ? 1.0 : 0.75
      );
      if (isCrit) {
        spawnBurst(target.x, target.z, new Color4(1, 0.72, 0.18, 1), 18, 15, new Color4(1, 1, 0.92, 1));
        shakeMag = Math.max(shakeMag, 2.5);
      } else if (attacker === hero) {
        spawnBurst(target.x, target.z, new Color4(1, 0.96, 0.85, 0.9), 6, 9, new Color4(1, 0.85, 0.55, 0.85));
        shakeMag = Math.max(shakeMag, empowered ? 2.2 : 0.85);
      }
      if (finalDamage < 5000) {
        if (isCrit) {
          spawnFloatingText(target.x, 42, target.z, `${finalDamage}!`, "crit");
        } else if (empowered) {
          spawnFloatingText(target.x, 38, target.z, `${finalDamage}!`, "gold");
        } else {
          spawnFloatingText(target.x, 38, target.z, `-${finalDamage}`, "normal");
        }
      }
    } else {
      spawnSplatter(hero.x, hero.z, "blood", blocked ? 3 : 6, blocked ? 0.45 : 0.6);
      spawnFloatingText(hero.x, 42, hero.z, blocked ? `BLK -${finalDamage}` : `-${finalDamage}`, "hurt");
      shakeMag = Math.max(shakeMag, blocked ? 0.55 : 1.1);
    }

    if (target.hp <= 0) {
      if (target !== hero) {
        handleEnemyDeath(target, t);
      } else if (grace > 0) {
        grace--;
        hero.hp = Math.round(hero.maxHp * 0.7);
        ep = Math.round(maxEp * 0.5);
        invulnUntil = t + 2.8;
        sfx.play("grace_revive");
        triggerGraceReviveVfx();
        showToast(`Grace saved your Bot! (${grace} left)`, 2.8, "./hud/grace-feather.png");
      } else {
        atCamp = false;
        campTarget = null;
        closeCookingUI();
        closeSpChoiceUI(false);
        closeStatsSheet(false);
        goldShotsOn = false;
        sfx.onPlayerDeath();
        sfx.play("player_death");
        spawnSplatter(hero.x, hero.z, "blood", 32, 1.2);
        pose(hero, "death", t);
        runSummaryEl.textContent = `Reached ${Math.floor(distanceMeters)}m (Stretch ${stretch}) · Lv.${level} · ${kills} enemies slain`;
        runOverEl.hidden = false;
      }
    }
  }

  function playWeaponHitSfx(weaponId?: string) {
    if (!weaponId) sfx.play("hit_punch");
    else if (weaponId.startsWith("weapon-bow")) sfx.play("bow_shot");
    else if (weaponId.startsWith("weapon-club") || weaponId.startsWith("weapon-hammer") || weaponId.startsWith("weapon-mace")) sfx.play("hit_club");
    else sfx.play("hit_blade");
  }

  function strike(a: Actor, b: Actor, damage: number, t: number, bow?: { bonus: number }) {
    if ((!bow && t < a.next) || a.hp <= 0 || b.hp <= 0) return;
    a.dir = face(b.x - a.x, b.z - a.z);
    const heroBowBash = a === hero && !bow && isBow(a.equipped.weapon1);
    // Kicks (attack2) are reserved strictly for unarmed combat; armed humans use jab (attack1) as placeholder weapon swing.
    const hasWeapon = Boolean(a.equipped.weapon1 || a.equipped.weapon2);
    const attack: Action = a.kind === "human" && !hasWeapon && Math.random() < 0.5 ? "attack2" : "attack1";
    const st = a === hero ? getLiveHeroStats() : null;
    const baseCd = st
      ? 1 / st.attackSpeed
      : a.kind === "wolf" || a.kind === "spider"
        ? 0.76
        : a.kind === "slime" || a.kind === "cow"
          ? 1.15
          : a.kind === "bear"
            ? 1.05
            : attack === "attack2"
              ? 0.96
              : 0.85;
    if (!bow) {
      a.action = attack;
      a.start = t;
      a.next = t + baseCd;
    }
    let totalDamage = st ? rollBasicAttackDamage(st) : damage + a.equipStats.power;
    if (bow) totalDamage += bow.bonus;
    // Out of arrows: a bow is only good for a weak melee bash.
    if (heroBowBash) totalDamage = Math.max(1, Math.round(totalDamage * 0.5));

    // Player basic melee attacks cleave multiple nearby mobs in an AoE!
    const targets: Actor[] = [b];
    if (a === hero && !bow) {
      for (const en of enemies) {
        if (en === b || en.hp <= 0) continue;
        const dHero = Math.hypot(hero.x - en.x, (hero.z - en.z) * Math.SQRT1_2);
        const dPrimary = Math.hypot(b.x - en.x, (b.z - en.z) * Math.SQRT1_2);
        if (dHero <= 38 || dPrimary <= 30) {
          targets.push(en);
          if (targets.length >= 4) break;
        }
      }
    }

    let empowered = false;
    let isCrit = false;
    if (a === hero && st) {
      const atkEpCost = effectiveEpCost(st.attackEpCost, st);
      if (ep >= atkEpCost) {
        ep = Math.max(0, ep - atkEpCost);
      } else {
        // Low EP never locks up auto-run attacks; drains remaining EP at reduced tired damage.
        ep = 0;
        totalDamage = Math.max(1, Math.round(totalDamage * 0.78));
      }
      const isMelee = !bow;
      const isDual = Boolean(a.equipped.weapon1 && a.equipped.weapon2);
      if (isMelee) {
        spawnWeaponSwoosh(hero.x, hero.z, b.x, b.z, isDual, 34);
        sfx.play("weapon_swoosh", 0.85);
      }
      if (Math.random() > st.accuracy) {
        spawnFloatingText(b.x, 40, b.z, "MISS", "normal");
        return;
      }
      if (Math.random() < st.critChance) {
        isCrit = true;
        totalDamage = Math.round(totalDamage * st.critDmgMult);
      }
      if (goldShotsOn) {
        const cost = goldShotCost();
        if (getGold() >= cost) {
          setGold(getGold() - cost);
          totalDamage *= 2;
          empowered = true;
          // Stage 2 Lineage 2 Soulshot-style golden-yellow-white impact VFX & sound across cleaved mobs!
          for (const tgt of targets) spawnGoldShotImpactVfx(tgt.x, tgt.z);
          sfx.play("goldshot_hit");
        } else {
          goldShotsOn = false;
          showToast("Out of gold · Gold Shots turned OFF", 1.6, "./hud/gold-shot.png");
        }
      }
      if (!empowered) {
        if (bow) sfx.playArrowHit();
        else playWeaponHitSfx(heroBowBash ? "weapon-club-0" : a.equipped.weapon1);
        if (bow) {
          spawnBurst(b.x, b.z, new Color4(1, 0.95, 0.65, 1), 8, 8);
        } else if (targets.length > 1) {
          // Subtle metallic cleave glint across AoE targets
          for (const tgt of targets) spawnBurst(tgt.x, tgt.z, new Color4(1, 0.92, 0.72, 0.9), 7, 10);
        }
      }
    } else if (a.kind === "wolf" || a.kind === "bear" || a.kind === "boar" || a.kind === "spider") {
      sfx.play("wolf_bite");
    } else if (a.kind === "slime" || a.kind === "shroom") {
      sfx.play("slime_splat", 0.65);
    } else {
      sfx.play("hit_punch", 0.75);
    }

    for (const tgt of targets) {
      applyDamage(a, tgt, totalDamage, t, empowered, isCrit);
    }
  }

  function isEnemyOnScreen(en: Actor): boolean {
    if (en.hp <= 0) return false;
    const dx = Math.abs(en.x - lastCamX);
    const dz = Math.abs(en.z - lastCamZ) * Math.SQRT1_2;
    return dx <= (camera.orthoRight ?? 200) + 18 && dz <= (camera.orthoTop ?? 340) + 24;
  }

  /** Ability in a HUD weapon slot: a two-handed bow puts its regular Shot into W2. */
  function handAbility(hand: "w1" | "w2") {
    if (hand === "w2" && isBow(hero.equipped.weapon1)) return BOW_SHOT_ABILITY;
    return getWeaponAbility(hand === "w1" ? hero.equipped.weapon1 : hero.equipped.weapon2);
  }

  /** SPD (via AttackSpeed, incl. Haste) sets how fast the Bot aims and draws: each SPD point ≈ 4% quicker. */
  function bowCycleScale(): number {
    return Math.min(1.6, Math.max(0.45, 1.12 / Math.max(0.3, getLiveHeroStats().attackSpeed)));
  }

  function takeBestArrow(): number | null {
    const id = bestArrowId(bag);
    if (!id) return null;
    bag.splice(bag.indexOf(id), 1);
    if (inventory.isOpen()) inventory.refresh();
    return ARROW_DMG_BONUS[LOOT[id].arrowStar ?? 0];
  }

  function spawnArrowProjectile(tx: number, tz: number, flight: number) {
    const hx = hero.x;
    const hz = hero.z;
    const dx = tx - hx;
    const dz = tz - hz;
    const len = Math.max(1, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    const hy = height(hx, hz);
    spawnAbilityStreak({
      x0: hx + nx * 8,
      y0: hy + 17,
      z0: hz + nz * 8,
      x1: tx,
      y1: height(tx, tz) + 16,
      z1: tz,
      length: 14,
      thickness: 2.2,
      angleZ: Math.atan2(-dz * Math.SQRT1_2, dx),
      flat: true,
      dur: flight,
      colorHex: "#f4e2b8",
      growLength: 0,
    });
  }

  /** Begin stop-to-shoot on `target`. Returns false when out of arrows. */
  /** Earliest time the next bow shot may start (a rest between shots, scaled by SPD). */
  let bowReadyAt = 0;
  /** Committed kiting retreat (Play mode) and which shot it belongs to (one retreat per shot). */
  let bowKite: { x: number; z: number; until: number } | null = null;
  let bowShotCount = 0;
  let bowKiteShot = -1;
  let bowKiteHold = false;
  // Nearest hostile (aggroed or provoked) mob within `within` px of the Bot, for bow kiting.
  function nearestBowThreat(within: number): Actor | null {
    let threat: Actor | null = null;
    let threatD = within;
    for (const en of enemies) {
      if (en.hp <= 0 || en.friendly) continue;
      const dd = Math.hypot(hero.x - en.x, (hero.z - en.z) * Math.SQRT1_2);
      const hostile = dd <= en.aggro || time < en.provokedUntil;
      if (hostile && dd < threatD) {
        threatD = dd;
        threat = en;
      }
    }
    return threat;
  }
  const pendingBowSpecial: { hand: "w1" | "w2" | null } = { hand: null };

  function startBowShot(target: Actor, special?: "w1" | "w2"): boolean {
    if (!isBow(hero.equipped.weapon1) || target.hp <= 0) return false;
    if (countArrows(bag) <= 0) return false;
    if (bowShot && bowShot.phase !== "recover") {
      bowShot.target = target;
      if (special) bowShot.special = special;
      return true;
    }
    if (bowShot || time < bowReadyAt) {
      // Still recovering or resting: aim at this target as soon as the bow is ready.
      priorityTarget = target;
      if (special) pendingBowSpecial.hand = special;
      return true;
    }
    if (!special && pendingBowSpecial.hand) {
      special = pendingBowSpecial.hand;
    }
    pendingBowSpecial.hand = null;
    const timing = getBowTiming(hero.equipped.weapon1);
    const scale = bowCycleScale();
    bowShot = { target, phase: "aim", until: time + timing.aim * scale, start: time, total: (timing.aim + timing.draw) * scale, special };
    hero.dir = face(target.x - hero.x, target.z - hero.z);
    pose(hero, "idle", time);
    return true;
  }

  /** Nearest collectable ground drop (items, chests, gold) within `radius`, or null. */
  function findNearestDrop(radius: number): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null;
    let bestD = radius;
    for (const arr of [itemDrops, chestDrops, goldDrops] as { mesh: Mesh; guardUntil?: number }[][]) {
      for (const entry of arr) {
        if (entry.guardUntil && time < entry.guardUntil) continue;
        const pos = entry.mesh.position;
        const dist = Math.hypot(hero.x - pos.x, (hero.z - pos.z) * Math.SQRT1_2);
        if (dist < bestD) {
          bestD = dist;
          best = { x: pos.x, z: pos.z };
        }
      }
    }
    return best;
  }

  /** Range a drawn shot needs: Piercing Shot reaches further than a plain arrow. */
  function bowShotRange(shot: NonNullable<typeof bowShot>): number {
    const base = getBowTiming(hero.equipped.weapon1).range;
    return shot.special ? Math.max(base, handAbility(shot.special)?.range ?? base) : base;
  }

  function tickBowShot() {
    for (let i = flyingArrows.length - 1; i >= 0; i--) {
      const fa = flyingArrows[i];
      if (time < fa.hitAt) continue;
      flyingArrows.splice(i, 1);
      if (fa.target.hp > 0 && hero.hp > 0) strike(hero, fa.target, hero.baseDmg, time, { bonus: fa.bonus });
    }
    if (!bowShot) return;
    const shot = bowShot;
    const timing = getBowTiming(hero.equipped.weapon1);
    if (shot.target.hp <= 0 || hero.hp <= 0 || !isBow(hero.equipped.weapon1) || atCamp) {
      bowShot = null;
      return;
    }
    const d = Math.hypot(hero.x - shot.target.x, (hero.z - shot.target.z) * Math.SQRT1_2);
    if (shot.phase !== "recover") hero.dir = face(shot.target.x - hero.x, shot.target.z - hero.z);
    if (time < shot.until) return;
    const scale = bowCycleScale();
    if (shot.phase === "aim") {
      shot.phase = "draw";
      shot.until = time + timing.draw * scale;
      sfx.playBowDraw(timing.draw * scale);
      return;
    }
    if (shot.phase === "draw") {
      // Target slipped out of range: hold the draw (the Bot steps closer); give up if it is far gone.
      const shotRange = bowShotRange(shot);
      if (d > shotRange + 8) {
        if (d > shotRange * 1.8) bowShot = null;
        return;
      }
      if (shot.special) {
        // Every bow attack is drawn: Piercing Shot fires on release (EP, cooldown and arrow are spent now).
        const hand = shot.special;
        shot.special = undefined;
        const before = hand === "w1" ? w1ReadyAt : w2ReadyAt;
        priorityTarget = shot.target;
        triggerWeaponSpecial(hand, true);
        if ((hand === "w1" ? w1ReadyAt : w2ReadyAt) !== before) {
          bowShotCount++;
          shot.phase = "recover";
          shot.until = time + timing.recover * scale;
          return;
        }
      }
      const bonus = takeBestArrow();
      if (bonus === null) {
        bowShot = null;
        return;
      }
      const flight = Math.min(0.32, Math.max(0.08, d / 420));
      spawnArrowProjectile(shot.target.x, shot.target.z, flight);
      flyingArrows.push({ target: shot.target, hitAt: time + flight, bonus });
      bowShotCount++;
      sfx.play("bow_shot", 0.8);
      hero.action = "attack1";
      hero.start = time;
      shot.phase = "recover";
      shot.until = time + timing.recover * scale;
      return;
    }
    bowShot = null;
    // Decent pause between bow shots: 0.75s at base SPD, shorter with more SPD/Haste.
    bowReadyAt = time + 0.75 * bowCycleScale();
    hero.next = bowReadyAt;
  }

  // Thin brown shot bar under the Bot: same width as the HP bar above the head, thinner, fills over aim + draw.
  const shotBarBg = MeshBuilder.CreatePlane("Player shot bar", { width: 26, height: 3 }, scene);
  const shotBarFill = MeshBuilder.CreatePlane("Player shot fill", { width: 24, height: 1.6 }, scene);
  shotBarBg.material = getHpBarMat("#141611");
  shotBarFill.material = getHpBarMat("#a86a2e");
  for (const m of [shotBarBg, shotBarFill]) {
    m.isPickable = false;
    m.setEnabled(false);
  }
  function updateShotBar() {
    const show = Boolean(bowShot && bowShot.phase !== "recover" && hero.hp > 0);
    if (shotBarBg.isEnabled() !== show) {
      shotBarBg.setEnabled(show);
      shotBarFill.setEnabled(show);
    }
    if (!show || !bowShot) return;
    const p = Math.max(0, Math.min(1, (time - bowShot.start) / Math.max(0.05, bowShot.total)));
    const y = height(hero.x, hero.z);
    shotBarBg.position.set(hero.x, y + 2.2, hero.z - 9);
    shotBarFill.position.set(hero.x - 12 * (1 - p), y + 2.2, hero.z - 9.1);
    shotBarFill.scaling.x = Math.max(0.001, p);
  }

  function triggerWeaponSpecial(hand: "w1" | "w2", fromRelease = false) {
    if (hero.hp <= 0 || paused || !runOverEl.hidden) return;
    const ab = handAbility(hand);
    if (!ab) return;
    if ((ab.kind === "shot" || ab.kind === "volley") && countArrows(bag) <= 0) {
      showToast("Out of arrows · Craft more at Camp", 1.6, "./equipment/icons/ammo-arrow-0.png");
      return;
    }
    const st = getLiveHeroStats();
    const abCost = effectiveEpCost(ab.epCost, st);
    const readyAt = hand === "w1" ? w1ReadyAt : w2ReadyAt;
    // Same 0.05s tolerance the HUD uses to show the button as ready.
    if (time < readyAt - 0.05) return;
    if (ep < abCost) {
      // A queued cast can arrive after basic attacks drained EP: cancel it instead of stalling silently.
      if (pendingSpecial) {
        pendingSpecial = null;
        showToast(`Need ${abCost} EP`, 1.2, ab.icon);
      }
      return;
    }

    const distTo = (a: Actor, b: Actor) => Math.hypot(a.x - b.x, (a.z - b.z) * Math.SQRT1_2);
    const living = enemies.filter(e => e.hp > 0);
    let mainTarget = priorityTarget && priorityTarget.hp > 0 && distTo(hero, priorityTarget) <= ab.range ? priorityTarget : null;
    if (!mainTarget) {
      let bestD = ab.range;
      for (const en of living) {
        const d = distTo(hero, en);
        if (d <= bestD) {
          bestD = d;
          mainTarget = en;
        }
      }
    }
    if (!mainTarget) {
      // No target in immediate cast range: seek nearest on-screen enemy and auto-chase to cast on arrival.
      let seekTarget: Actor | null =
        priorityTarget && isEnemyOnScreen(priorityTarget) ? priorityTarget : null;
      if (!seekTarget) {
        let bestD = Infinity;
        for (const en of living) {
          if (!isEnemyOnScreen(en)) continue;
          const d = distTo(hero, en);
          if (d < bestD) {
            bestD = d;
            seekTarget = en;
          }
        }
      }
      if (!seekTarget) {
        pendingSpecial = null;
        showToast("No target", 1.2, ab.icon);
        return;
      }
      pendingSpecial = { hand, target: seekTarget };
      priorityTarget = seekTarget;
      steerTarget = null;
      devTarget = null;
      if (atCamp) {
        atCamp = false;
        campTarget = null;
        activeCampFire = null;
        closeCookingUI();
        closeFireUI();
      }
      sfx.play("ui_click", 0.55);
      return;
    }

    pendingSpecial = null;
    if (ab.kind === "shot" || (ab.kind === "volley" && !fromRelease)) {
      // Bow attacks are drawn first; Piercing Shot resolves on release in tickBowShot.
      priorityTarget = mainTarget;
      startBowShot(mainTarget, ab.kind === "volley" ? hand : undefined);
      updateRunHud();
      return;
    }
    let arrowBonus = 0;
    if (ab.kind === "volley") arrowBonus = takeBestArrow() ?? 0;
    ep = Math.max(0, ep - abCost);
    if (hand === "w1") w1ReadyAt = time + ab.cooldown;
    else w2ReadyAt = time + ab.cooldown;
    lastCastHand = hand;
    lastCastTotal = ab.cooldown;

    hero.dir = face(mainTarget.x - hero.x, mainTarget.z - hero.z);
    hero.action = "attack1";
    hero.start = time;
    hero.next = Math.max(hero.next, time + 0.55);

    let dmg = Math.round((rollBasicAttackDamage(st) + arrowBonus) * ab.damageMult);
    let gsTriggered = false;
    if (goldShotsOn && getGold() >= goldShotCost()) {
      setGold(getGold() - goldShotCost());
      dmg *= 2;
      gsTriggered = true;
    }

    if (ab.kind !== "volley") {
      sfx.play("weapon_swoosh", 0.95);
    }
    if (ab.aoeRadius) {
      const hitList = living.filter(en => distTo(hero, en) <= ab.aoeRadius!);
      sfx.play(gsTriggered ? "goldshot_hit" : "special_slam");
      spawnWeaponSpecialVfx(ab, mainTarget, hitList, gsTriggered);
      for (const en of hitList) {
        applyDamage(hero, en, dmg, time, true, true);
      }
    } else if (ab.kind === "volley") {
      // Piercing Shot hits every living foe along the line through the main target.
      const ux0 = mainTarget.x - hero.x;
      const uz0 = (mainTarget.z - hero.z) * Math.SQRT1_2;
      const ul = Math.max(1, Math.hypot(ux0, uz0));
      const ux = ux0 / ul;
      const uz = uz0 / ul;
      const hitList = living.filter(en => {
        if (en === mainTarget) return true;
        const px = en.x - hero.x;
        const pz = (en.z - hero.z) * Math.SQRT1_2;
        const along = px * ux + pz * uz;
        return along > 0 && along <= ab.range + 40 && Math.abs(px * uz - pz * ux) <= 14;
      });
      sfx.play(gsTriggered ? "goldshot_hit" : "bow_shot");
      spawnWeaponSpecialVfx(ab, mainTarget, hitList, gsTriggered);
      for (const en of hitList) applyDamage(hero, en, dmg, time, true, true);
    } else {
      sfx.play(gsTriggered ? "goldshot_hit" : "special_slam");
      spawnWeaponSpecialVfx(ab, mainTarget, [mainTarget], gsTriggered);
      applyDamage(hero, mainTarget, dmg, time, true, true);
      if (ab.kind === "flurry") applyHasteBuff(3);
    }
    updateRunHud();
  }
  w1Btn.onclick = () => triggerWeaponSpecial("w1");
  w2Btn.onclick = () => triggerWeaponSpecial("w2");

  function draw(a: Actor, t: number, dtStep = 0) {
    const x = a.x;
    const z = a.z;
    const clip = a.spec.clips[a.action];
    if (a.action === "move" && dtStep > 0) {
      a.animPhase += dtStep * clip.fps * a.animScale;
    }
    // Disable far-offscreen actors with generous shadow margin so shadows never pop on camera.
    const inView = a === hero || Math.abs(z - lastCamZ) * Math.SQRT1_2 <= camera.orthoTop! + 260;
    if (!inView) {
      if (a.mesh.isEnabled()) {
        a.mesh.setEnabled(false);
        a.bar.setEnabled(false);
        a.fill.setEnabled(false);
      }
      return;
    }
    if (!a.mesh.isEnabled()) {
      a.mesh.setEnabled(true);
    }
    a.mesh.isVisible = a.hp > 0 || a.kind !== "chicken";
    const step = a.action === "move" ? Math.floor(a.animPhase) : Math.floor((t - a.start) * clip.fps);
    const column = clip.column + (a.hp > 0 ? step % clip.count : Math.min(step, clip.count - 1));
    const row = directions.indexOf(a.dir);
    const cell = row * a.spec.cols + column;
    if (cell !== a.cell) {
      const uv = a.uvBuf;
      const base = a.baseUV;
      const cols = a.spec.cols;
      for (let i = 0; i < base.length; i++) {
        uv[i] = i % 2 ? (7 - row + base[i]) / 8 : (column + base[i]) / cols;
      }
      a.mesh.updateVerticesData(VertexBuffer.UVKind, uv);
      a.cell = cell;
    }
    const y = height(x, z);
    fire.tint(a.mat.emissiveColor, x, z);
    if (t < a.hitFlashUntil) {
      a.mat.emissiveColor.r = Math.min(1, a.mat.emissiveColor.r + 0.55);
      a.mat.emissiveColor.g *= 0.45;
      a.mat.emissiveColor.b *= 0.42;
    } else if (a === hero && goldShotsOn && a.hp > 0) {
      const glow = 0.18 + Math.sin(t * 10) * 0.08;
      a.mat.emissiveColor.r = Math.min(1, a.mat.emissiveColor.r + glow);
      a.mat.emissiveColor.g = Math.min(1, a.mat.emissiveColor.g + glow * 0.65);
      a.mat.emissiveColor.b = Math.max(0, a.mat.emissiveColor.b - glow * 0.45);
    }
    a.mesh.visibility = a === hero && t < invulnUntil ? (Math.floor(t * 14) % 2 === 0 ? 0.55 : 1) : 1;
    const extraLift =
      a.action === "death" ? (a.spec.deathLiftY ?? 0) : a.action === "attack2" ? (a.spec.atk2LiftY ?? 0) : 0;
    a.mesh.position.set(x, y + a.spec.footY + extraLift, z);
    const showBar = !a.friendly && a.hp > 0;
    if (a.bar.isEnabled() !== showBar) {
      a.bar.setEnabled(showBar);
      a.fill.setEnabled(showBar);
    }
    if (showBar) {
      a.bar.position.set(x, y + a.spec.barY, z - 0.8);
      a.fill.position.copyFrom(a.bar.position);
      a.fill.position.z -= 0.1;
      a.fill.scaling.x = Math.max(0, a.hp / a.maxHp);
      a.fill.position.x -= 12 * (1 - a.fill.scaling.x);
      a.bar.isVisible = a.fill.isVisible = true;
    }
  }

  // Pre-warm initial scenery instances, campfire lights, actor poses, and GPU shaders before revealing gameplay.
  setLoadProgress(0.88, "Warming up shaders & lighting…");
  await new Promise(r => requestAnimationFrame(r));
  {
    const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const initCx = camera.orthoRight! >= 320 ? 320 : limit(hero.x, camera.orthoRight!, 640 - camera.orthoRight!);
    const initCz =
      camera.orthoTop! * Math.SQRT2 >= maxWorldZ / 2
        ? maxWorldZ / 2
        : limit(hero.z, camera.orthoTop! * Math.SQRT2, maxWorldZ - camera.orthoTop! * Math.SQRT2);
    lastCamX = initCx;
    lastCamZ = initCz;
    followCamera(initCx, initCz);
    trackSun(initCx, initCz);
    animateScenery(0, initCx, initCz, hero.x, hero.z);
    draw(hero, 0);
    draw(goblinTrader, 0);
    draw(traderMule, 0);
    for (const en of enemies) draw(en, 0);
    const initSky = fire.getSkyState();
    const initWeather = weather.update({
      dt: 0,
      time: 0,
      camX: initCx,
      camZ: initCz,
      heroX: hero.x,
      heroZ: hero.z,
      viewHalfW: camera.orthoRight!,
      viewHalfH: camera.orthoTop!,
      nightFactor: initSky.nightFactor,
      duskFactor: initSky.duskFactor,
      dawnFactor: initSky.dawnFactor,
      fogScale: 1.0,
      nearestFire: null,
      brightFlash: null,
    });
    fire.update(0, initWeather);
    updateRunHud();
    // Pre-warm 1 pooled instance of combat text, flash, and swoosh so the first combat hit never hitches on shader compile.
    const warmText = acquireCombatText();
    warmText.mesh.position.set(hero.x, 30, hero.z);
    warmText.mat.alpha = 0.01;
    const warmFlash = acquireFlash();
    warmFlash.mesh.position.set(hero.x, 20, hero.z);
    warmFlash.mat.alpha = 0.01;
    const warmSwoosh = acquireSwoosh();
    warmSwoosh.mesh.position.set(hero.x, 20, hero.z);
    warmSwoosh.mat.alpha = 0.01;
    await Promise.race([scene.whenReadyAsync(), new Promise(r => window.setTimeout(r, 4000))]);
    // Render 2 warm-up frames while covered so WebGL finishes pipeline compilation with zero visible hitch.
    scene.render();
    await new Promise(r => requestAnimationFrame(r));
    scene.render();
    warmText.mesh.isVisible = false;
    combatTextPool.push(warmText);
    warmFlash.mesh.isVisible = false;
    flashPool.push(warmFlash);
    warmSwoosh.mesh.isVisible = false;
    swooshPool.push(warmSwoosh);
  }
  setLoadProgress(1, "Ready!");
  await new Promise(r => window.setTimeout(r, 120));
  hideLoadingScreen();
  syncHudOffset();

  output.hidden = true;

  let lastFpsUpdate = 0;
  let perfFrames = 0;
  let perfSim = 0;
  let perfScenery = 0;
  let perfHud = 0;
  let perfFire = 0;
  let perfFog = 0;
  let perfRender = 0;
  let perfTotal = 0;
  let perfMaxFrame = 0;

  engine.runRenderLoop(() => {
    const t0 = performance.now();
    const rawDt = Math.min(desktopPointer.matches ? 0.15 : 0.07, engine.getDeltaTime() / 1000);
    const dt = paused ? 0 : rawDt;
    time += dt;

    const distTo = (a: Actor, b: Actor) => Math.hypot(a.x - b.x, (a.z - b.z) * Math.SQRT1_2);
    const heroBowArmed = isBow(hero.equipped.weapon1) && countArrows(bag) > 0;
    const heroRange = heroBowArmed ? getBowTiming(hero.equipped.weapon1).range : 24;
    const engageRange = Math.max(108, heroRange + 15);

    if (priorityTarget && priorityTarget.hp <= 0) priorityTarget = null;
    if (pendingSpecial && (pendingSpecial.target.hp <= 0 || hero.hp <= 0)) {
      pendingSpecial = null;
    }
    if (pendingSpecial && !handAbility(pendingSpecial.hand)) pendingSpecial = null;
    if (!paused && dt > 0) tickBowShot();

    // Sprint whenever any living creature is in aggro/engage range or chasing a queued weapon special; otherwise travel at half-speed Jog.
    // Both Jog and Sprint scale cleanly with the SPD stat and haste.
    let heroThreatNearby = false;
    if (hero.hp > 0 && !atCamp) {
      if (pendingSpecial || (priorityTarget && distTo(hero, priorityTarget) <= 180)) {
        heroThreatNearby = true;
      } else {
        for (const en of enemies) {
          if (en.hp <= 0) continue;
          const d = distTo(hero, en);
          if (d <= engageRange || d <= en.aggro) {
            heroThreatNearby = true;
            break;
          }
        }
      }
    }
    const liveStats = getLiveHeroStats();
    const heroSprintSpeed = liveStats.moveSpeed;
    const heroJogSpeed = liveStats.moveSpeed * 0.6;
    hero.sprinting = heroThreatNearby;
    const heroSpeed = hero.sprinting ? heroSprintSpeed : heroJogSpeed;
    hero.animScale = hero.sprinting
      ? Math.min(1.45, heroSprintSpeed / 92)
      : Math.min(1.15, (heroJogSpeed / 92) * 1.25);

    let heroRunning = false;
    let combatTarget: Actor | null = null;

    if (!paused && dt > 0) {
      const extinguished = tickCampfires(dt);
      if (atCamp && activeCampFire && extinguished.includes(activeCampFire)) {
        atCamp = false;
        campTarget = null;
        activeCampFire = null;
        closeCookingUI();
        if (firePopOpen) renderFireUI();
        showToast("The campfire burned out! Add Firewood & Kindling to relight.", 2.6, SPRITE_FIRE_COLD);
      }
    }

    const invOpen = inventory.isOpen();
    if (!invOpen) tradingWithGoblin = false;
    if (!paused) crafting.tick(dt);
    if (cookOpen && cookSizzling && !paused) {
      cookPos += dt * cookSpeed;
      if (cookPos >= 1) {
        resolveCookAttempt(1);
      } else {
        cookCursorEl.style.left = `${(cookPos * 100).toFixed(1)}%`;
      }
    }

    bowKiteHold = false;
    if (hero.hp > 0 && !paused) {
      // Play mode: a hostile closing in while the Bot is still only aiming makes it drop the aim and back off first.
      if (
        mode !== "dev" && !atCamp && !pendingSpecial && !steerTarget && heroBowArmed &&
        bowShot && bowShot.phase === "aim" && !bowShot.special && !bowKite && bowKiteShot !== bowShotCount &&
        nearestBowThreat(80)
      ) {
        priorityTarget = bowShot.target;
        bowShot = null;
      }
      if (atCamp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.25 * dt);
        ep = Math.min(maxEp, ep + maxEp * 0.3 * dt);
        if (!invOpen && !cookOpen && !firePopOpen && !crafting.isOpen() && campTarget) {
          heroRunning = move(hero, campTarget.x, campTarget.z, heroSpeed, dt);
          if (!heroRunning) campTarget = null;
        }
        const fireAnchor = activeCampFire ?? nearestCampfireDist().spot;
        const distFromCamp = fireAnchor
          ? Math.hypot(hero.x - fireAnchor.x, (hero.z - depth(fireAnchor.row)) * Math.SQRT1_2)
          : Infinity;
        if (!fireAnchor || fireAnchor.burnRemaining <= 0 || distFromCamp > 128) {
          atCamp = false;
          campTarget = null;
          activeCampFire = null;
          closeCookingUI();
          closeFireUI();
          const fireOut = Boolean(fireAnchor && fireAnchor.burnRemaining <= 0);
          showToast(
            fireOut ? "Campfire went out!" : "Left camp · Continuing run!",
            1.8,
            fireOut ? SPRITE_FIRE_COLD : undefined
          );
        }
      } else if (cookOpen || firePopOpen || crafting.isOpen() || tradingWithGoblin || (invOpen && nearestCampfireDist().dist < 110)) {
        // Cooking, Fire Lighting, Trading, or managing gear inside a camp pauses the Bot in place; regular Bag on the road stays live!
        heroRunning = false;
      } else if (bowShot && bowShot.phase !== "recover") {
        // Stop to shoot: the Bot stands still while aiming and drawing, stepping in only if the target is out of reach.
        combatTarget = bowShot.target;
        const reach = bowShotRange(bowShot);
        heroRunning =
          distTo(hero, bowShot.target) > reach
            ? move(hero, bowShot.target.x, bowShot.target.z, heroSpeed * 0.6, dt)
            : false;
        if (heroRunning) hero.dir = face(bowShot.target.x - hero.x, bowShot.target.z - hero.z);
      } else if (pendingSpecial) {
        // Auto-chase queued weapon special target until within cast range, then fire immediately.
        const pAb = handAbility(pendingSpecial.hand);
        if (!pAb) {
          pendingSpecial = null;
        } else {
          combatTarget = pendingSpecial.target;
          const d = distTo(hero, pendingSpecial.target);
          if (d <= pAb.range) {
            triggerWeaponSpecial(pendingSpecial.hand);
          } else {
            heroRunning = move(hero, pendingSpecial.target.x, pendingSpecial.target.z, heroSpeed, dt);
          }
        }
      } else if (mode === "dev") {
        heroRunning = Boolean(devTarget && move(hero, devTarget.x, devTarget.z, heroSpeed, dt));
        if (!heroRunning) devTarget = null;
      } else {
        if (steerTarget) {
          const dSteer = Math.hypot(hero.x - steerTarget.x, (hero.z - steerTarget.z) * Math.SQRT1_2);
          if (time >= steerUntil || dSteer < 8) {
            steerTarget = null;
          } else {
            heroRunning = move(hero, steerTarget.x, steerTarget.z, heroSpeed, dt);
          }
        }

        if (!steerTarget) {
          if (priorityTarget && distTo(hero, priorityTarget) <= 180) {
            combatTarget = priorityTarget;
          } else {
            let bestD = engageRange;
            for (const en of enemies) {
              if (en.hp <= 0) continue;
              const d = distTo(hero, en);
              if (d <= bestD) {
                bestD = d;
                combatTarget = en;
              }
            }
          }

          // Bow kiting (Play mode): whenever a hostile mob is too close and the Bot isn't mid-draw, commit to one
          // clear retreat to a fixed spot (once per shot, so it always alternates shoot / back off), then draw again.
          let kiting = false;
          const heroAtkClip = hero.spec.clips[hero.action];
          const heroAtkDone = !isAttack(hero.action) || time - hero.start >= heroAtkClip.count / heroAtkClip.fps;
          const threat =
            heroBowArmed && !bowShot && !bowKite && bowKiteShot !== bowShotCount ? nearestBowThreat(110) : null;
          if (threat && !heroAtkDone) {
            // Let the release animation finish before running (no flailing), and don't start a new draw meanwhile.
            bowKiteHold = true;
            kiting = true;
          } else if (threat) {
            bowKiteShot = bowShotCount;
            // Back off along the road (ahead or behind, whichever ends farther from the mob), drifting toward its middle.
            const runDist = 95;
            const heroRow = 3648 - hero.z * Math.SQRT1_2;
            const sideOffset = (hero.x - road(heroRow)) * 0.5;
            let best: { x: number; z: number } | null = null;
            let bestD = -1;
            for (const dir of [-1, 1]) {
              const row = Math.max(MAP_MIN_ROW + 40, Math.min(3648 - 40, heroRow + dir * runDist));
              const x = Math.max(40, Math.min(600, road(row) + sideOffset));
              const z = Math.max(36, Math.min(maxWorldZ - 36, depth(row)));
              const dd = Math.hypot(x - threat.x, (z - threat.z) * Math.SQRT1_2);
              if (dd > bestD) {
                bestD = dd;
                best = { x, z };
              }
            }
            bowKite = { x: best!.x, z: best!.z, until: time + 1.4 };
            // Hold the next shot until the retreat is done.
            bowReadyAt = Math.max(bowReadyAt, bowKite.until);
          }
          if (bowKite) {
            const arrived = !move(hero, bowKite.x, bowKite.z, heroSpeed, dt);
            if (arrived || time >= bowKite.until || !heroBowArmed) {
              bowKite = null;
              bowReadyAt = Math.min(bowReadyAt, time + 0.05);
            } else {
              heroRunning = true;
              kiting = true;
            }
          }
          // Bow kills drop loot far away: prefer walking over to nearby drops instead of opening on a passive animal.
          const lootRadius = heroBowArmed ? 230 : 54;
          let bowLoot: { x: number; z: number } | null = null;
          if (!kiting && heroBowArmed && combatTarget && combatTarget !== priorityTarget) {
            const hostile = distTo(hero, combatTarget) <= combatTarget.aggro || time < combatTarget.provokedUntil;
            if (!hostile) bowLoot = findNearestDrop(lootRadius);
          }
          if (kiting) {
            // backing off this frame
          } else if (bowLoot) {
            heroRunning = move(hero, bowLoot.x, bowLoot.z, heroSpeed, dt);
          } else if (combatTarget) {
            const d = distTo(hero, combatTarget);
            if (d > heroRange - 2) {
              heroRunning = move(hero, combatTarget.x, combatTarget.z, heroSpeed, dt);
            }
          } else {
            let dropX = 0;
            let dropZ = 0;
            let hasDrop = false;
            let bestDropD = lootRadius;
            const scanDrops = (arr: { mesh: Mesh; guardUntil?: number }[]) => {
              for (let i = 0; i < arr.length; i++) {
                const entry = arr[i];
                if (entry.guardUntil && time < entry.guardUntil) continue;
                const pos = entry.mesh.position;
                const dist = Math.hypot(hero.x - pos.x, (hero.z - pos.z) * Math.SQRT1_2);
                if (dist < bestDropD) {
                  bestDropD = dist;
                  dropX = pos.x;
                  dropZ = pos.z;
                  hasDrop = true;
                }
              }
            };
            scanDrops(itemDrops);
            scanDrops(chestDrops);
            scanDrops(goldDrops);
            if (hasDrop) {
              heroRunning = move(hero, dropX, dropZ, heroSpeed, dt);
            } else {
              const curRow = 3648 - hero.z * Math.SQRT1_2;
              if (curRow <= MAP_MIN_ROW + 220) {
                stretch++;
                clearDrops();
                randomizeCampfires();
                spawnGoblinTrader(time);
                hero.x = road(3420);
                hero.z = depth(3420);
                lastRow = 3420;
                priorityTarget = null;
                respawnAllEnemies(stretch);
                ep = Math.min(maxEp, ep + 15);
                const bearCount = enemies.filter(e => e.kind === "bear").length;
                showToast(`Stretch ${stretch} · ${enemies.length} foes ahead (${bearCount} Bears)!`, 2.8);
              } else {
                const nextRow = Math.max(MAP_MIN_ROW + 180, curRow - 64);
                heroRunning = move(hero, road(nextRow), depth(nextRow), heroSpeed, dt);
              }
            }
          }
        }
      }
    }

    const heroRow = 3648 - hero.z * Math.SQRT1_2;
    if (mode === "play" && heroRow < lastRow) {
      distanceMeters += (lastRow - heroRow) / 16;
      lastRow = heroRow;
    } else if (heroRow > lastRow + 400) {
      lastRow = heroRow;
    }

    const { dist: campDist, spot: nearestFireSpot } = nearestCampfireDist();
    const fireSpotForCamp = activeCampFire ?? nearestFireSpot;
    const campLit = Boolean(fireSpotForCamp && fireSpotForCamp.burnRemaining > 0);
    const canCook = campLit && hasRawMeatInBag();
    const burnLabel = campLit && fireSpotForCamp ? formatBurnTime(fireSpotForCamp.burnRemaining) : "";
    const canEquipNow = mode === "dev" || atCamp || campDist < 110;
    inventory.setCanEquip(canEquipNow);

    // Update Wandering Goblin Trader + Pack Mule AI
    const traderDist = distTo(hero, goblinTrader);
    const nearTrader = traderDist < TRADER_INTERACT_DIST;
    const canTradeNow = mode === "dev" || nearTrader;
    inventory.setCanTrade(canTradeNow);
    if (!nearTrader && tradingWithGoblin && mode !== "dev") tradingWithGoblin = false;

    if (!paused) {
      let goblinMoving = false;
      if (nearTrader && invOpen) {
        // Politely pause and face the Bot while trading (also freeze departure timer)
        traderStayUntil += dt;
        goblinTrader.dir = face(hero.x - goblinTrader.x, hero.z - goblinTrader.z);
      } else if (traderState === "camp") {
        if (nearTrader) {
          goblinTrader.dir = face(hero.x - goblinTrader.x, hero.z - goblinTrader.z);
        }
        if (time >= traderStayUntil && fires.length > 1) {
          let nextIdx = Math.floor(Math.random() * fires.length);
          if (nextIdx === traderCampIdx) nextIdx = (nextIdx + 1) % fires.length;
          traderCampIdx = nextIdx;
          traderWaypoints = buildTraderPath(goblinTrader.x, goblinTrader.z, traderCampIdx);
          traderState = "travel";
        }
      } else {
        const wp = traderWaypoints[0];
        if (!wp) {
          traderState = "camp";
          traderStayUntil = time + TRADER_STAY_MIN + Math.random() * (TRADER_STAY_MAX - TRADER_STAY_MIN);
        } else {
          goblinTrader.animScale = 0.85;
          goblinMoving = move(goblinTrader, wp.x, wp.z, TRADER_WALK_SPEED, dt);
          if (!goblinMoving) {
            traderWaypoints.shift();
            if (traderWaypoints.length === 0) {
              traderState = "camp";
              traderStayUntil = time + TRADER_STAY_MIN + Math.random() * (TRADER_STAY_MAX - TRADER_STAY_MIN);
            }
          }
        }
      }
      pose(goblinTrader, goblinMoving ? "move" : "idle", time);

      // Pack Mule faithfully follows 28–34px behind the Goblin Trader
      const muleDist = distTo(goblinTrader, traderMule);
      let muleMoving = false;
      if (muleDist > 34) {
        traderMule.animScale = 0.88;
        muleMoving = move(traderMule, goblinTrader.x, goblinTrader.z, TRADER_WALK_SPEED * 1.06, dt);
      }
      pose(traderMule, muleMoving ? "move" : "idle", time);
    }
    draw(goblinTrader, time, dt);
    draw(traderMule, time, dt);

    const craftOpen = crafting.isOpen();
    const campBase =
      hero.hp > 0 && !invOpen && !firePopOpen && !cookOpen && !craftOpen
        ? campDist < 95 || atCamp
          ? !campLit
            ? "cold"
            : mode === "play"
              ? `${atCamp ? "play-rest" : "play-near"}:${canCook ? 1 : 0}:${burnLabel}`
              : `dev-lit:${canCook ? 1 : 0}`
          : "hide"
        : "hide";
    const showTradeBtn = hero.hp > 0 && !invOpen && !firePopOpen && !cookOpen && !craftOpen && nearTrader;
    const campState = `${campBase}|t:${showTradeBtn ? 1 : 0}`;
    if (hudChanged("campUI", campState)) {
      tradeBtn.hidden = !showTradeBtn;
      craftBtn.hidden = campBase === "hide";
      if (campBase === "cold") {
        campActionsEl.hidden = false;
        campBtn.hidden = true;
        cookBtn.hidden = true;
        fireBtn.hidden = false;
        fireBtnIcon.src = SPRITE_FIRE_ROARING;
        fireBtnLbl.textContent = "Light Fire";
      } else if (campBase.startsWith("play-rest")) {
        campActionsEl.hidden = false;
        campBtn.hidden = false;
        cookBtn.hidden = !canCook;
        fireBtn.hidden = true;
        campBtnLbl.textContent = `Continue ▶ (${burnLabel})`;
        campBtn.classList.add("resting");
      } else if (campBase.startsWith("play-near")) {
        campActionsEl.hidden = false;
        // When player has everything ready to cook at a lit fire, show only Cook (which auto-rests).
        campBtn.hidden = canCook;
        cookBtn.hidden = !canCook;
        fireBtn.hidden = true;
        campBtnLbl.textContent = `Rest (${burnLabel})`;
        campBtn.classList.remove("resting");
      } else if (campBase.startsWith("dev-lit")) {
        campActionsEl.hidden = false;
        campBtn.hidden = true;
        cookBtn.hidden = !canCook;
        fireBtn.hidden = true;
      } else {
        campBtn.hidden = true;
        cookBtn.hidden = true;
        fireBtn.hidden = true;
        campActionsEl.hidden = !showTradeBtn;
      }
      syncSmartUI();
    }
    if (cookOpen && (!canCook || (campBase === "hide" && campDist > 130))) closeCookingUI();
    if (firePopOpen && campDist > 130) closeFireUI();
    if (craftOpen && !atCamp && campDist > 130) crafting.close();

    let nearestInRange: Actor | null = null;
    let nearestDist = Infinity;
    for (const en of enemies) {
      if (!en.hp && en.respawnAt && time >= en.respawnAt) {
        const zoneHint = Math.max(0, Math.min(1, (3100 - en.spawnRow) / 10000));
        const st = buildEnemyStats(en.kind, zoneHint);
        en.danger = st.strength;
        en.baseHp = st.baseHp;
        en.baseDmg = st.baseDmg;
        en.baseSpeed = st.speed;
        en.aggro = st.aggro;
        en.xpReward = st.xp;
        en.equipped = en.kind === "human" ? rollNpcEquipment(st.strength) : {};
        en.equipStats = sumEquipmentStats(en.equipped);
        en.maxHp = st.baseHp + en.equipStats.hp;
        en.hp = en.maxHp;
        en.x = Math.max(40, Math.min(600, road(en.spawnRow) + en.offsetX));
        en.z = depth(en.spawnRow);
        en.dir = "south";
        en.action = "idle";
        en.start = time;
        en.next = time;
        en.respawnAt = 0;
        if (en.sheet) void en.sheet.compose(en.equipped);
      }

      const d = distTo(hero, en);
      const mobSprintSpeed = en.baseSpeed + en.equipStats.speed * 2;
      const mobJogSpeed = mobSprintSpeed * 0.6;
      const canAggro = en.hp > 0 && hero.hp > 0 && !paused && !atCamp;
      const inAggro = canAggro && (d <= en.aggro || (time < en.provokedUntil && d <= 320));
      let moving = false;
      if (inAggro) {
        en.sprinting = true;
        en.wandering = false;
        en.animScale = Math.min(1.4, mobSprintSpeed / Math.max(24, en.baseSpeed));
        moving = d > 22 && move(en, hero.x, hero.z, mobSprintSpeed, dt);
      } else {
        en.sprinting = false;
        en.animScale = 0.72 * Math.min(1.35, mobSprintSpeed / Math.max(24, en.baseSpeed));
        if (en.hp > 0 && !paused) {
          const homeX = Math.max(40, Math.min(600, road(en.spawnRow) + en.offsetX));
          const homeZ = depth(en.spawnRow);
          const homeDist = Math.hypot(en.x - homeX, (en.z - homeZ) * Math.SQRT1_2);
          if (homeDist > 38) {
            en.wanderX = homeX;
            en.wanderZ = homeZ;
            en.wandering = true;
          } else if (!en.wandering && time >= en.wanderNext) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 10 + Math.random() * 20;
            en.wanderX = Math.max(36, Math.min(604, homeX + Math.cos(ang) * rad));
            en.wanderZ = Math.max(36, Math.min(maxWorldZ - 36, homeZ + Math.sin(ang) * rad * Math.SQRT2));
            en.wandering = true;
          }
          if (en.wandering) {
            moving = move(en, en.wanderX, en.wanderZ, mobJogSpeed, dt);
            if (!moving) {
              en.wandering = false;
              en.wanderNext = time + 2.5 + Math.random() * 5.5;
            }
          }
        }
      }
      if (canAggro && d <= 24) {
        strike(en, hero, en.baseDmg, time);
      }
      if (en.hp > 0 && hero.hp > 0 && !atCamp && d <= heroRange) {
        const score = en === priorityTarget ? d - 500 : d;
        if (score < nearestDist) {
          nearestDist = score;
          nearestInRange = en;
        }
      }
      const clip = en.spec.clips[en.action];
      const attackDur = clip.count / clip.fps;
      if (en.hp > 0 && (!isAttack(en.action) || time - en.start >= attackDur)) {
        pose(en, moving ? "move" : "idle", time);
      }
      draw(en, time, dt);
    }

    if (hero.hp > 0 && !paused && !atCamp && !steerTarget && nearestInRange) {
      if (heroBowArmed) {
        const passiveTarget =
          nearestInRange !== priorityTarget &&
          distTo(hero, nearestInRange) > nearestInRange.aggro &&
          time >= nearestInRange.provokedUntil;
        // Collect nearby loot before opening fire on a passive animal.
        const lootFirst = mode === "play" && passiveTarget && findNearestDrop(230) !== null;
        if (!bowShot && !bowKite && !bowKiteHold && time >= bowReadyAt && !lootFirst) startBowShot(nearestInRange);
      } else {
        strike(hero, nearestInRange, hero.baseDmg, time);
      }
    }

    if (hero.hp > 0 && !paused) {
      const liveRegen = getLiveHeroStats();
      ep = Math.min(maxEp, ep + liveRegen.epRegen * dt);
      if (hero.hp < hero.maxHp && time - lastCombat >= 4) {
        hero.hp = Math.min(hero.maxHp, hero.hp + liveRegen.hpRegen * dt);
      }
    }

    const heroClip = hero.spec.clips[hero.action];
    const heroAttackDur = heroClip.count / heroClip.fps;
    if (hero.hp > 0 && (!isAttack(hero.action) || time - hero.start >= heroAttackDur)) {
      pose(hero, heroRunning ? "move" : "idle", time);
    }
    draw(hero, time, dt);
    updateShotBar();

    // Animate Gold Shots weapon halo & active multi-plane additive starbursts
    if (goldShotsOn && hero.hp > 0) {
      gsAuraRing.isVisible = true;
      gsAuraRing.position.set(hero.x, height(hero.x, hero.z) + 0.6, hero.z);
      const pulse = 0.92 + Math.sin(time * 12) * 0.14;
      gsAuraRing.scaling.set(pulse, pulse, pulse);
    } else {
      gsAuraRing.isVisible = false;
    }

    for (let i = activeFlashes.length - 1; i >= 0; i--) {
      const fl = activeFlashes[i];
      if (time < fl.born) {
        fl.mesh.isVisible = false;
        continue;
      }
      fl.mesh.isVisible = true;
      const age = (time - fl.born) / fl.dur;
      if (age >= 1) {
        fl.mesh.isVisible = false;
        flashPool.push({ mesh: fl.mesh, mat: fl.mat });
        activeFlashes.splice(i, 1);
      } else {
        const s = fl.baseSize * (0.55 + age * fl.maxScale);
        fl.mesh.scaling.set(s, s, 1);
        fl.mesh.rotation.z += fl.rotSpeed * dt;
        fl.mat.alpha = Math.max(0, 1 - age * age);
      }
    }

    for (let i = activeSwooshes.length - 1; i >= 0; i--) {
      const sw = activeSwooshes[i];
      if (time < sw.born) {
        sw.mesh.isVisible = false;
        continue;
      }
      sw.mesh.isVisible = true;
      const age = (time - sw.born) / sw.dur;
      if (age >= 1) {
        sw.mesh.isVisible = false;
        swooshPool.push({ mesh: sw.mesh, mat: sw.mat });
        activeSwooshes.splice(i, 1);
      } else {
        const s = sw.baseScale * (0.78 + age * 0.42);
        sw.mesh.scaling.x = s;
        sw.mesh.scaling.y = sw.flipY * s;
        sw.mesh.rotation.z += sw.spinSpeed * dt;
        sw.mat.alpha = Math.max(0, (1 - age) * (1 - age) * 0.92);
      }
    }

    // Animate pooled Expanding Shockwave Ground Rings (Crushing Blow, Whirlwind Cleave, Flurry Haste, Piercing Shot)
    for (let i = activeAbilityRings.length - 1; i >= 0; i--) {
      const rg = activeAbilityRings[i];
      if (time < rg.born) {
        rg.mesh.isVisible = false;
        continue;
      }
      rg.mesh.isVisible = true;
      const age = (time - rg.born) / rg.dur;
      if (age >= 1) {
        rg.mesh.isVisible = false;
        abilityRingPool.push({ mesh: rg.mesh, mat: rg.mat });
        activeAbilityRings.splice(i, 1);
      } else {
        const easeOut = 1 - (1 - age) * (1 - age);
        const s = rg.startSize + (rg.endSize - rg.startSize) * easeOut;
        rg.mesh.scaling.set(s, s, 1);
        rg.mesh.rotation.y += rg.spinSpeed * dt;
        rg.mat.alpha = Math.max(0, (1 - age * age) * rg.peakAlpha);
      }
    }

    // Animate pooled Slash / Piercing Arrow Streaks
    for (let i = activeStreaks.length - 1; i >= 0; i--) {
      const st = activeStreaks[i];
      if (time < st.born) {
        st.mesh.isVisible = false;
        continue;
      }
      st.mesh.isVisible = true;
      const age = (time - st.born) / st.dur;
      if (age >= 1) {
        st.mesh.isVisible = false;
        streakPool.push({ mesh: st.mesh, mat: st.mat });
        activeStreaks.splice(i, 1);
      } else {
        const moveK = 1 - Math.pow(1 - age, 1.5);
        st.mesh.position.set(st.x0 + st.dx * moveK, st.y0 + st.dy * moveK, st.z0 + st.dz * moveK);
        const lenScale = 1 + age * st.growLength;
        const thickScale = Math.max(0.25, 1.15 - age * 0.85);
        st.mesh.scaling.set(st.length * lenScale, st.thickness * thickScale, 1);
        st.mat.alpha = Math.max(0, (1 - age * age) * st.peakAlpha);
      }
    }

    // Animate 3D Arcing Combat Text (ballistic 3D arcs around target with elastic pop-in!)
    for (let i = activeCombatTexts.length - 1; i >= 0; i--) {
      const ct = activeCombatTexts[i];
      const age = (time - ct.born) / ct.dur;
      if (age >= 1) {
        ct.mesh.isVisible = false;
        combatTextPool.push({ mesh: ct.mesh, mat: ct.mat, tex: ct.tex });
        activeCombatTexts.splice(i, 1);
      } else {
        ct.vy += ct.gravity * dt;
        ct.x += ct.vx * dt;
        ct.y += ct.vy * dt;
        ct.z += ct.vz * dt;
        ct.mesh.position.set(ct.x, ct.y, ct.z);
        // Elastic pop-in overshoot (0..0.16), settle (0.16..0.34), fade out (0.72..1.0)
        let s = 1;
        if (age < 0.16) {
          const k = age / 0.16;
          s = 0.4 + k * (ct.peakScale - 0.4);
        } else if (age < 0.34) {
          const k = (age - 0.16) / 0.18;
          s = ct.peakScale - k * (ct.peakScale - 1.0);
        } else {
          s = 1.0 - Math.max(0, (age - 0.72) / 0.28) * 0.16;
        }
        const scaled = s * ct.sizeMult;
        ct.mesh.scaling.set(scaled, scaled, 1);
        ct.mesh.rotation.z = ct.tilt * Math.max(0, 1 - age * 1.4);
        ct.mat.alpha = age > 0.7 ? Math.max(0, 1 - (age - 0.7) / 0.3) : Math.min(1, age * 10);
      }
    }

    // Fire staggered Level-Up pillars (once per level reached!)
    for (let i = scheduledLvlCasts.length - 1; i >= 0; i--) {
      if (time >= scheduledLvlCasts[i].at) {
        const sc = scheduledLvlCasts[i];
        scheduledLvlCasts.splice(i, 1);
        spawnOneLevelUpPillar(sc.ox, sc.oz, sc.index);
      }
    }

    // Animate 3× compact, 33% softer 3D Volumetric Divine Level-Up Pillars (zero top cutoff!)
    for (let i = activeLvlPillars.length - 1; i >= 0; i--) {
      const p = activeLvlPillars[i];
      const age = (time - p.born) / p.dur;
      const px = hero.x + p.ox;
      const pz = hero.z + p.oz;
      const hy = height(px, pz);
      if (age >= 1) {
        disposeLvlPillar(p);
        activeLvlPillars.splice(i, 1);
      } else {
        const impactT = 0.18;
        if (age < impactT) {
          const dropK = age / impactT;
          const baseLift = (1 - dropK) * 135;
          p.outerCyl.position.set(px, hy + 320 + baseLift, pz);
          p.coreCyl.position.set(px, hy + 320 + baseLift, pz);
          p.outerCyl.scaling.set(0.32 + dropK * 0.48, 1, 0.32 + dropK * 0.48);
          p.coreCyl.scaling.set(0.28 + dropK * 0.52, 1, 0.28 + dropK * 0.52);
          p.outerCyl.rotation.y += 1.6 * dt;
          p.coreCyl.rotation.y -= 2.4 * dt;
          p.outerMat.alpha = Math.min(0.55, dropK * 0.74); // 33% reduced opacity
          p.coreMat.alpha = Math.min(0.64, dropK * 0.85);
        } else {
          if (!p.impacted) {
            p.impacted = true;
            shakeMag = Math.max(shakeMag, 2.2);
            // Compact rising divine sparks + 3× smaller ground shockwave burst
            const rise = new ParticleSystem("LvlRiseSparks", 24, scene);
            rise.particleTexture = glint;
            rise.emitter = new V(px, hy + 3, pz);
            rise.minEmitBox = new V(-6, 0, -5);
            rise.maxEmitBox = new V(6, 10, 5);
            rise.direction1 = new V(-5, 48, -5);
            rise.direction2 = new V(5, 92, 5);
            rise.minEmitPower = 0.85;
            rise.maxEmitPower = 1.45;
            rise.gravity = V.Zero();
            rise.minSize = 1.4;
            rise.maxSize = 3.2;
            rise.minLifeTime = 0.38;
            rise.maxLifeTime = 0.85;
            rise.color1 = new Color4(1, 0.92, 0.38, 0.72);
            rise.color2 = new Color4(1, 1, 0.96, 0.72);
            rise.colorDead = new Color4(1, 0.78, 0.15, 0);
            rise.blendMode = ParticleSystem.BLENDMODE_ADD;
            startOneShotParticles(rise, 24);
            spawnBurst(px, pz, new Color4(1, 0.88, 0.32, 0.67), 16, 11, new Color4(1, 1, 1, 0.67));
            spawnFlashCard(px, hy + 1.2, pz, 14, 0.55, "#ffd54a", 2.1, 0, 1.4, true);
          }
          const expK = (age - impactT) / (1 - impactT);
          const easeOut = 1 - Math.pow(1 - expK, 2);
          const fade = Math.max(0, 1 - expK * expK);

          p.flareCone.isVisible = true;
          p.outerCyl.position.set(px, hy + 320, pz);
          p.coreCyl.position.set(px, hy + 320, pz);
          p.flareCone.position.set(px, hy + 7, pz);

          const outerR = 0.8 + easeOut * 1.35;
          const coreR = 0.8 + easeOut * 0.8;
          const flareR = 0.55 + easeOut * 2.0;
          p.outerCyl.scaling.set(outerR, 1, outerR);
          p.coreCyl.scaling.set(coreR, 1, coreR);
          p.flareCone.scaling.set(flareR, 1.0 + easeOut * 0.45, flareR);
          p.outerCyl.rotation.y += 1.5 * dt;
          p.coreCyl.rotation.y -= 2.3 * dt;
          p.flareCone.rotation.y += 2.0 * dt;
          p.outerMat.alpha = fade * 0.55; // 33% reduced opacity
          p.coreMat.alpha = Math.max(0, 1 - expK * 1.35) * 0.64;
          p.flareMat.alpha = fade * 0.59;

          p.ring1.isVisible = true;
          p.ring1.position.set(px, hy + 1.0, pz);
          const ringS = 0.6 + easeOut * 2.6;
          p.ring1.scaling.set(ringS, ringS, ringS);
          (p.ring1.material as StandardMaterial).alpha = fade * 0.67;

          p.ring2.isVisible = true;
          p.ring2.position.set(px, hy + 1.3, pz);
          const ring2S = 0.4 + Math.max(0, easeOut - 0.12) * 2.2;
          p.ring2.scaling.set(ring2S, ring2S, ring2S);
          (p.ring2.material as StandardMaterial).alpha = Math.max(0, 1 - expK * 1.15) * 0.67;
        }
      }
    }

    // Animate Crimson-Red Grace VFX + gracefully falling feather sprite onto the Bot!
    if (graceAnim) {
      const age = (time - graceAnim.born) / graceAnim.dur;
      const hy = height(hero.x, hero.z);
      if (age >= 1) {
        graceRedRing.isVisible = false;
        graceFeatherEl.hidden = true;
        graceAnim = null;
      } else {
        graceRedRing.isVisible = true;
        graceRedRing.position.set(hero.x, hy + 1.0, hero.z);
        const rScale = 0.65 + age * 2.3;
        graceRedRing.scaling.set(rScale, rScale, rScale);
        (graceRedRing.material as StandardMaterial).alpha = Math.max(0, 1 - age);

        // Project Bot screen coordinates so the Grace feather drifts down gracefully onto them
        const rect = viewport.getBoundingClientRect();
        const dx = hero.x - lastCamX;
        const dy = (hero.z - lastCamZ) * Math.SQRT1_2 + 28 * Math.SQRT1_2;
        const u = 0.5 + dx / (2 * camera.orthoRight!);
        const v = 0.5 - dy / (2 * camera.orthoTop!);
        const fallK = Math.min(1, age / 0.82);
        const easeFall = 1 - Math.pow(1 - fallK, 2);
        const swayX = Math.sin(age * 11) * 19 * (1 - easeFall * 0.65);
        const rotDeg = Math.cos(age * 11) * 26 * (1 - easeFall * 0.55);
        const startOffsetY = -118 * (1 - easeFall);
        graceFeatherEl.hidden = false;
        graceFeatherEl.style.left = `${Math.round(u * rect.width + swayX)}px`;
        graceFeatherEl.style.top = `${Math.round(v * rect.height + startOffsetY)}px`;
        graceFeatherEl.style.transform = `translate(-50%,-50%) rotate(${rotDeg.toFixed(1)}deg) scale(${(1.15 - easeFall * 0.18).toFixed(2)})`;
        graceFeatherEl.style.opacity = age > 0.82 ? `${Math.max(0, 1 - (age - 0.82) / 0.18)}` : `${Math.min(1, age * 5)}`;

        if (fallK >= 1 && !graceAnim.landed) {
          graceAnim.landed = true;
          spawnBurst(hero.x, hero.z, new Color4(1, 0.2, 0.2, 1), 28, 18, new Color4(1, 0.65, 0.55, 1));
        }
      }
    }

    // Ground rings for steer / free camp movement & priority target
    const moveRingPos = atCamp ? campTarget : steerTarget;
    if (moveRingPos && mode === "play" && hero.hp > 0) {
      steerRing.isVisible = true;
      steerRing.position.set(moveRingPos.x, height(moveRingPos.x, moveRingPos.z) + 0.5, moveRingPos.z);
      const pulse = 0.85 + Math.sin(time * 10) * 0.12;
      steerRing.scaling.set(pulse, pulse, pulse);
    } else {
      steerRing.isVisible = false;
    }

    if (priorityTarget && priorityTarget.hp > 0) {
      focusRing.isVisible = true;
      focusRing.position.set(priorityTarget.x, height(priorityTarget.x, priorityTarget.z) + 0.5, priorityTarget.z);
      const pulse = 0.92 + Math.sin(time * 8) * 0.1;
      focusRing.scaling.set(pulse, pulse, pulse);
    } else {
      focusRing.isVisible = false;
    }

    const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    let cx = camera.orthoRight! >= 320 ? 320 : limit(hero.x, camera.orthoRight!, 640 - camera.orthoRight!);
    let cz =
      camera.orthoTop! * Math.SQRT2 >= maxWorldZ / 2
        ? maxWorldZ / 2
        : limit(hero.z, camera.orthoTop! * Math.SQRT2, maxWorldZ - camera.orthoTop! * Math.SQRT2);
    lastCamX = cx;
    lastCamZ = cz;
    if (shakeMag > 0.05 && !paused) {
      cx += (Math.random() * 2 - 1) * shakeMag;
      cz += (Math.random() * 2 - 1) * shakeMag;
      shakeMag = Math.max(0, shakeMag - rawDt * 22);
    }
    const tScenery0 = performance.now();
    followCamera(cx, cz);
    trackSun(cx, cz);
    animateScenery(time, cx, cz, hero.x, hero.z);
    const tScenery1 = performance.now();

    const coinFrame = Math.min(8, Math.floor(time * 8) % 34);
    if (coinFrame !== lastCoin) {
      icon.src = coinFrames[coinFrame].src;
      lastCoin = coinFrame;
    }

    const dropCullZ = camera.orthoTop! + 200;
    for (let i = goldDrops.length - 1; i >= 0; i--) {
      const d = goldDrops[i];
      const inView = Math.abs(d.mesh.position.z - lastCamZ) * Math.SQRT1_2 <= dropCullZ;
      if (d.mesh.isEnabled() !== inView) {
        d.mesh.setEnabled(inView);
        d.shine.emitRate = inView ? d.baseRate : 0;
      }
      if (Math.hypot(hero.x - d.mesh.position.x, (hero.z - d.mesh.position.z) * Math.SQRT1_2) < 16) {
        setGold(getGold() + d.value);
        sfx.play("coin_pickup");
        d.shine.dispose(false);
        d.mesh.dispose();
        goldDrops.splice(i, 1);
      }
    }

    for (let i = itemDrops.length - 1; i >= 0; i--) {
      const g = itemDrops[i];
      const inView = Math.abs(g.mesh.position.z - lastCamZ) * Math.SQRT1_2 <= dropCullZ;
      if (g.mesh.isEnabled() !== inView) {
        g.mesh.setEnabled(inView);
        g.shine.emitRate = inView ? g.baseRate : 0;
      }
      if (time < g.guardUntil) continue;
      if (Math.hypot(hero.x - g.mesh.position.x, (hero.z - g.mesh.position.z) * Math.SQRT1_2) < 18) {
        if (inventory.addItem(g.itemId)) {
          const loot = LOOT[g.itemId];
          sfx.play(loot?.unlockAbility || loot?.grantGrace ? "combine_upgrade" : "equip_gear", 0.72);
          updateBagLabel();
          const lootIco = getItemIcon(g.itemId);
          if (lootIco) showLootToast(lootIco, loot?.unlockAbility || loot?.grantGrace ? 2.0 : 1.4);
          g.shine.dispose(false);
          g.mesh.dispose();
          g.mat.dispose();
          g.tex.dispose();
          itemDrops.splice(i, 1);
        }
      }
    }

    const chestSpin = Math.floor(time * 5.5) % 8;
    for (const [cid, cMat] of chestDropMatCache) {
      const tex = chestTextures[cid]?.[chestSpin];
      if (tex && cMat.diffuseTexture !== tex) cMat.diffuseTexture = tex;
    }
    for (let i = chestDrops.length - 1; i >= 0; i--) {
      const c = chestDrops[i];
      const inView = Math.abs(c.mesh.position.z - lastCamZ) * Math.SQRT1_2 <= dropCullZ;
      if (c.mesh.isEnabled() !== inView) {
        c.mesh.setEnabled(inView);
      }
      if (time < c.guardUntil) continue;
      if (Math.hypot(hero.x - c.mesh.position.x, (hero.z - c.mesh.position.z) * Math.SQRT1_2) < 18) {
        if (inventory.addItem(c.chestId)) {
          sfx.play("coin_pickup", 0.9);
          updateBagLabel();
          showLootToast(CHESTS[c.chestId].frames[0], 1.5);
          uncast(c.mesh);
          c.mesh.dispose();
          chestDrops.splice(i, 1);
        }
      }
    }

    const skyState = fire.getSkyState();
    const tFog0 = performance.now();
    // True 3D World-Space Fog + Cozy Weather System (Clear / Cloudy / Drizzle / Rain / Storm)
    // Blue-white daytime fog appears ONLY on cloudy/rainy days; Night/Dusk/Dawn fog carves around campfires & VFX.
    const fogScale = fogModeIdx === 0 ? 0 : fogModeIdx === 1 ? 0.55 : fogModeIdx === 2 ? 1.0 : 1.35;
    let nearestFogFire: { x: number; z: number; range: number; embers: boolean } | null = null;
    let nearestFogFireD = Infinity;
    for (const f of skyState.activeFires) {
      const fd = Math.hypot(f.x - hero.x, (f.z - hero.z) * Math.SQRT1_2);
      if (fd < nearestFogFireD) {
        nearestFogFireD = fd;
        nearestFogFire = f;
      }
    }
    let brightFlash: { x: number; z: number; radius: number; strength: number } | null = null;
    const considerFlash = (x: number, z: number, radius: number, strength: number) => {
      if (strength > 0.04 && (!brightFlash || strength > brightFlash.strength)) {
        brightFlash = { x, z, radius, strength: Math.min(1, strength) };
      }
    };
    for (const p of activeLvlPillars) {
      considerFlash(hero.x + p.ox, hero.z + p.oz, 220, p.outerMat.alpha * 1.9);
    }
    if (graceAnim) {
      const gAge = (time - graceAnim.born) / graceAnim.dur;
      considerFlash(hero.x, hero.z, 200, Math.max(0, 1 - gAge * 0.9));
    }
    for (const fl of activeFlashes) {
      if (fl.mesh.isVisible) considerFlash(fl.mesh.position.x, fl.mesh.position.z, 110 + fl.baseSize * 2.2, fl.mat.alpha * 0.95);
    }
    for (const rg of activeAbilityRings) {
      if (rg.mesh.isVisible) considerFlash(rg.mesh.position.x, rg.mesh.position.z, 100 + rg.mesh.scaling.x * 1.2, rg.mat.alpha * 0.72);
    }
    for (const st of activeStreaks) {
      if (st.mesh.isVisible) considerFlash(st.mesh.position.x, st.mesh.position.z, 115, st.mat.alpha * 0.75);
    }

    const weatherState = weather.update({
      dt,
      time,
      camX: cx,
      camZ: cz,
      heroX: hero.x,
      heroZ: hero.z,
      viewHalfW: camera.orthoRight!,
      viewHalfH: camera.orthoTop!,
      nightFactor: skyState.nightFactor,
      duskFactor: skyState.duskFactor,
      dawnFactor: skyState.dawnFactor,
      fogScale,
      nearestFire: nearestFogFire,
      brightFlash,
    });
    const weatherLbl = weather.getButtonLabel();
    if (hudChanged("weatherLbl", weatherLbl)) weatherBtn.textContent = weatherLbl;
    const flashOpacity = weatherState.lightningFlash > 0.02 ? +(weatherState.lightningFlash * 0.36).toFixed(3) : 0;
    if (hudChanged("lightningOp", flashOpacity)) {
      lightningFlashEl.style.opacity = flashOpacity > 0 ? String(flashOpacity) : "0";
    }
    const tFog1 = performance.now();

    const litFireDist = nearestLitCampfireDist();
    sfx.update({
      dt: rawDt,
      isNight: skyState.nightFactor > 0.5,
      nightFactor: skyState.nightFactor,
      campfireDist: litFireDist,
      campfireLit: Number.isFinite(litFireDist),
      running: !paused && heroRunning && hero.hp > 0,
      sprint: hero.sprinting,
      alive: hero.hp > 0,
      rainIntensity: weatherState.rainIntensity,
      stormIntensity: weatherState.stormIntensity,
    });

    const tHud0 = performance.now();
    updateRunHud();
    if (toastUntil && time >= toastUntil) {
      output.hidden = true;
      lootStripItems = [];
      toastUntil = 0;
    } else if (!output.hidden && t0 - lastSmartUiAt >= 120) {
      lastSmartUiAt = t0;
      syncSmartUI();
    }
    const tFire0 = performance.now();
    fire.update(time, weatherState);
    const tRender0 = performance.now();
    scene.render();
    while (pendingParticleDispose.length) {
      pendingParticleDispose.pop()!.dispose(false);
    }
    const tEnd = performance.now();
    if (tEnd - lastFpsUpdate >= 450) {
      lastFpsUpdate = tEnd;
      const curFps = Math.round(engine.getFps());
      if (hudChanged("fps", curFps)) fpsEl.textContent = `${curFps} FPS`;
    }

    if (import.meta.env.DEV) {
      const frameMs = tEnd - t0;
      perfFrames++;
      perfSim += (tScenery0 - t0) + (tFog0 - tScenery1);
      perfScenery += tScenery1 - tScenery0;
      perfFog += tFog1 - tFog0;
      perfHud += tFire0 - tHud0;
      perfFire += tRender0 - tFire0;
      perfRender += tEnd - tRender0;
      perfTotal += frameMs;
      if (frameMs > perfMaxFrame) perfMaxFrame = frameMs;
      if (perfFrames >= 30) {
        const res = getResolutionInfo();
        const enabledLights = scene.lights.filter(l => l.isEnabled());
        const sunCasterList = sunShadows.getShadowMap()?.renderList ?? [];
        const shadowCasters = sunCasterList.filter(m => m.isEnabled() && m.isVisible).length;
        const perf = {
          fps: +engine.getFps().toFixed(1),
          avgFrameMs: +(perfTotal / perfFrames).toFixed(2),
          maxFrameMs: +perfMaxFrame.toFixed(2),
          simMs: +(perfSim / perfFrames).toFixed(2),
          sceneryMs: +(perfScenery / perfFrames).toFixed(2),
          fogMs: +(perfFog / perfFrames).toFixed(2),
          hudMs: +(perfHud / perfFrames).toFixed(2),
          fireMs: +(perfFire / perfFrames).toFixed(2),
          renderMs: +(perfRender / perfFrames).toFixed(2),
          activeMeshes: scene.getActiveMeshes().length,
          totalMeshes: scene.meshes.length,
          totalMaterials: scene.materials.length,
          enabledLights: enabledLights.length,
          shadowCasters,
          totalParticles: scene.particleSystems.length,
          renderW: res.renderWidth,
          renderH: res.renderHeight,
          artW: res.artWidth,
          artH: res.artHeight,
          scale: res.scale,
          pixelsPerUnit: res.pixelsPerUnit,
        };
        (window as unknown as Record<string, unknown>).__botrunPerf = perf;
        document.body.dataset.perf = JSON.stringify(perf);
        perfFrames = perfSim = perfScenery = perfFog = perfHud = perfFire = perfRender = perfTotal = perfMaxFrame = 0;
      }
    }
  });
}

// The map editor exists only on the dev server (?editor). Production builds drop it.
const start =
  import.meta.env.DEV && new URLSearchParams(location.search).has("editor")
    ? (hideLoadingScreen(), import("./editor").then(m => m.edit()))
    : play();
start.catch(e => {
  hideLoadingScreen();
  toastIcoEl.hidden = true;
  toastTxtEl.hidden = false;
  toastTxtEl.textContent = "Meadow could not load: " + e.message;
  output.classList.remove("icon-only");
  output.hidden = false;
  console.error(e);
});
