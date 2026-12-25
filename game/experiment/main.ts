import { moraleThreshold } from "./morale";
import { installPhoneControls } from "./phone-controls";
import { installWindowDragging, type WindowDragController } from "./window-drag";
import { getPublishableCamPresets } from "./dev-persp";
import "./phone-layout.css";
import { createLayout, onHudVariantChange } from "./hud-layout";
import { getQuality, qualityMult, arrowQualityBonus } from "./quality";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { sfx } from "./audio";
import type { ContainerParcel } from "./bag";
import { createCampSystem } from "./camp";
import { createCombatSystem } from "./combat";
import { baseSpecies } from "./data/creatures";
import { STRINGS, tm } from "./data/strings";
import {
  BIOME_LABELS,
  type BiomeId,
  type BranchKind,
  type ChunkPlan,
  type CrossroadLane,
  generateChunkPlan,
  resolveMainTrunkBoundaryX,
} from "./director";
import {
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  type EquippedMap,
  ITEMS,
  LOOT,
  getAxeWoodcuttingTier,
  getBestOwnedFishingRod,
  getBowTiming,
  getHammerMiningBonusTier,
  getItemIcon,
  hasBasicAttackAoe,
  isBow,
  isPickaxeTool,
  rollBaitVariant,
} from "./equipment";
import { campfire } from "./fire";
import { createFishingUI, getFishingSpotPopupInfo } from "./fishing";
import { type GroundPondMask, pathRadius, road } from "./ground";
import { createHeroPreviewRenderer } from "./hero-preview";
import { createHudSystem } from "./hud";
import { createInventoryUI } from "./inventory";
import { createProjectileSystem } from "./projectile";
import { createRunSeed, formatSeedHex, nextDistinctRunSeed } from "./rng";
import {
  type ActiveRunSaveV1,
  HEIRLOOM_STASH_CAPACITY,
  type SavedChunkSpec,
  applyLoadedRunToState,
  createHeirloomStashUI,
  loadActiveRunSave,
  loadHeirloomStash,
  saveActiveRun,
  serializeActiveRun,
  wipeActiveRunSave,
} from "./save";
import {
  TRADER_WALK_SPEED,
  actorCollisionRadius,
  createActorFactory,
  createSpawnerSystem,
  preloadActorAndDropTextures,
} from "./spawner";
import {
  type Actor,
  BUFF_DEFS,
  DEV_SANDBOX_DEFAULT,
  FLASK_COST_TIERS,
  FLASK_POTENCY_TIERS,
  FOOD_REGEN_DURATION_SEC,
  LANTERN_EFF_TIERS,
  LANTERN_RADIUS_TIERS,
  type NpcSpecialCast,
  PRAYER_BUFF_DURATION_SEC,
  PRAYER_BUFF_IDS,
  PRAYER_FORTUNE_XP_GOLD_MULT,
  STARTER_BAG,
  WELL_FED_DURATION_SEC,
  applyBuff,
  cancelEatingFood,
  clearAllBuffs,
  createRunState,
  distTo,
  face,
  getArrowBonusDmgById,
  getDiscoveryCtx,
  getEffectiveBagCapacity,
  getEquippedGatherBonus,
  getEquippedQuiver,
  getLiveHeroStats,
  getTotalArrowCount,
  handAbility,
  hasBuff,
  isAttack,
  lanternBurnDurationPerLard,
  lanternLightRadius,
  recalcHeroCaps,
  resetActorRuntimeState,
  resetHeroCombatTransientState,
} from "./state";
import { createEmptyAllocation } from "./stats";
import { createVfxSystem } from "./vfx";
import { createWeatherSystem } from "./weather";
import { createMiningUI } from "./mining";
import { createPrayerUI } from "./prayer";
import { createWoodcuttingUI } from "./woodcutting";
import {
  type HarvestKind,
  type HarvestNodeKey,
  type HarvestNodeView,
  FIRE_EMBERS_KEY,
  FIRE_LOW_EMBER_SEC,
  FIRE_ROARING_KEY,
  MAP_MIN_ROW,
  PLAY_CHUNK_HEIGHT,
  PLAY_CHUNK_WIDTH,
  camera,
  canvas,
  depleteHarvestNode,
  depth,
  desktopPointer,
  engine,
  fires,
  followCamera,
  getCreatureScaleInfo,
  getHarvestNode,
  getRenderPreset,
  getResolutionInfo,
  isDevPerspActive,
  projectArtPointToViewport,
  cameraGroundHeading,
  isEditorMode,
  isProceduralStreamerBusy,
  isWaterBlockedAt,
  listNearbyGatherNodes,
  mountProceduralChunk,
  randomizeCampfires,
  rebaseWorldZ,
  rechargeHarvestNode,
  resetChunkHarvestNodes,
  resetProceduralWorldOrigin,
  resize,
  rowFromZ,
  scene,
  setActiveCrossroadLaneForRoad,
  setupWorld,
  steerWaypointAroundWater,
  stepResolution,
  sunShadows,
  swapVeinToRubble,
  terrains,
  tickProceduralGroundPainter,
  toppleTreeNode,
  trackSun,
  waitForWorldReady,
} from "./world";

const viewport = document.querySelector("main")!;
const full = document.querySelector<HTMLButtonElement>("#fullscreen")!;
const resBtn = document.querySelector<HTMLButtonElement>("#res")!;
const weatherBtn = document.querySelector<HTMLButtonElement>("#weather")!;
const lightningFlashEl = document.querySelector<HTMLElement>("#lightning-flash")!;
const output = document.querySelector("output")!;
const toastIcoEl = output.querySelector<HTMLImageElement>(".toast-ico")!;
const toastTxtEl = output.querySelector<HTMLElement>(".toast-txt")!;

let layoutSyncHook: (() => void) | null = null;
let cachedVpRect: DOMRect | null = null;
function getCachedViewportRect(): DOMRect {
  if (!cachedVpRect || cachedVpRect.width <= 0 || cachedVpRect.height <= 0) {
    cachedVpRect = viewport.getBoundingClientRect();
  }
  return cachedVpRect;
}

function updateResButton() {
  cachedVpRect = viewport.getBoundingClientRect();
  const info = getResolutionInfo();
  if (info.renderPreset !== null) {
    const mode = info.renderPreset === 0 ? "Auto " : "";
    resBtn.textContent = `Render ${mode}${info.renderPercent}%\n${info.renderWidth}×${info.renderHeight}`;
    resBtn.title = "Tap to cycle Auto, 100%, 75% and 50% of native resolution";
  } else {
    resBtn.textContent = `Res ${info.artWidth}×${info.artHeight}`;
    resBtn.title = `Game ${info.artWidth}×${info.artHeight} (${info.scale}× integer pixel scale · buffer ${info.renderWidth}×${info.renderHeight})`;
  }
  layoutSyncHook?.();
}

function isStandaloneDisplayMode(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(
    window.matchMedia?.("(display-mode: fullscreen), (display-mode: standalone)").matches || nav.standalone === true
  );
}

function requestViewportFullscreen(): Promise<void> {
  if (viewport.requestFullscreen) {
    return Promise.resolve(viewport.requestFullscreen({ navigationUI: "hide" }))
      .catch(() => viewport.requestFullscreen())
      .catch(() => {});
  }
  const webkitReq = (viewport as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen;
  if (webkitReq) {
    return Promise.resolve(webkitReq.call(viewport)).catch(() => {});
  }
  if (document.documentElement.requestFullscreen) {
    return Promise.resolve(document.documentElement.requestFullscreen({ navigationUI: "hide" }))
      .catch(() => document.documentElement.requestFullscreen())
      .catch(() => {});
  }
  return Promise.resolve();
}

function updateFullscreen() {
  const active = isStandaloneDisplayMode() || !!document.fullscreenElement || viewport.classList.contains("expanded");
  full.textContent = active ? "Exit full screen" : "Full screen";
  full.setAttribute("aria-pressed", String(active));
  resize();
  updateResButton();
}

updateResButton();
window.addEventListener("resize", updateResButton);

// Mobile touch devices default to fullscreen (native when installed as Home Screen PWA; Fullscreen API in browser tabs).
let userExitedFullscreen = false;
if (!desktopPointer.matches) {
  viewport.classList.add("expanded");
  updateFullscreen();
  const tryMobileFullscreen = () => {
    if (isStandaloneDisplayMode() || userExitedFullscreen || document.fullscreenElement || document.hidden) return;
    void requestViewportFullscreen();
  };
  // Use bubble-phase `click` (never `touchend`) so button `onclick` runs before viewport fullscreen resize.
  window.addEventListener("click", tryMobileFullscreen);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      if (!userExitedFullscreen) viewport.classList.add("expanded");
      tryMobileFullscreen();
    }
  });
  window.addEventListener("focus", () => {
    if (!userExitedFullscreen) viewport.classList.add("expanded");
  });
}

// Keep mobile screens awake during long hands-off idle runs:
// Layer 1: Screen Wake Lock API (HTTPS / localhost) with 4s foreground heartbeat + fullscreen/visibility/gesture re-acquire.
// Layer 2: In-<main> 70%-viewport 3.2s H.264 + digital-zero AAC-LC NoSleep <video> (stays inside Fullscreen Top Layer,
//          exceeds Chromium's 20% area & 75% intersection thresholds, <5s so no OS media notification spawns, and satisfies WebKit).
type WakeLockSentinelLike = {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, fn: () => void) => void;
};
type WakeLockNav = Navigator & {
  wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
  mediaSession?: { metadata: unknown };
};
const NOSLEEP_VIDEO_URI =
  "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAZLbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAfQAAAZAAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAApV0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAXcAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAF3AAAAAAAABAAAAAAINbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAwABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABuG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAXhzdGJsAAAAuHN0c2QAAAAAAAAAAQAAAKhhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFExhdmM2My4xLjEwMiBsaWJ4MjY0AAAAAAAAAAAAAAAAGP//AAAALmF2Y0MBQsAe/+EAFmdCwB7ZHsBEAAADAAQAAAMAIDxYuSABAAVoy4CksgAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAAhiAAAAAAAAABhzdHRzAAAAAAAAAAEAAAAMAAAQAAAAABxzdHNjAAAAAAAAAAEAAAABAAAAAQAAAAEAAABEc3RzegAAAAAAAAAAAAAADAAAAoAAAAAPAAAADwAAAA8AAAAPAAAADwAAAA8AAAAPAAAADwAAAA8AAAAPAAAADwAAAEBzdGNvAAAAAAAAAAwAAAaOAAAJFgAACS0AAAlEAAAJWwAACXIAAAmJAAAJoAAACbcAAAnOAAAJ5QAACfwAAALhdHJhawAAAFx0a2hkAAAAAwAAAAAAAAAAAAAAAgAAAAAAAGQAAAAAAAAAAAAAAAABAQAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAJGVkdHMAAAAcZWxzdAAAAAAAAAABAABkAAAABAAAAQAAAAACWW1kaWEAAAAgbWRoZAAAAAAAAAAAAAAAAAAAH0AAAGgAVcQAAAAAAC1oZGxyAAAAAAAAAABzb3VuAAAAAAAAAAAAAAAAU291bmRIYW5kbGVyAAAAAgRtaW5mAAAAEHNtaGQAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAchzdGJsAAAAfnN0c2QAAAAAAAAAAQAAAG5tcDRhAAAAAAAAAAEAAAAAAAAAAAABABAAAAAAH0AAAAAAADZlc2RzAAAAAAOAgIAlAAIABICAgBdAFQAAAAAAPoAAAAEeBYCAgAUViFblAAaAgIABAgAAABRidHJ0AAAAAAAAPoAAAAEeAAAAGHN0dHMAAAAAAAAAAQAAABoAAAQAAAAANHN0c2MAAAAAAAAAAwAAAAEAAAABAAAAAQAAAAIAAAACAAAAAQAAAA0AAAADAAAAAQAAAHxzdHN6AAAAAAAAAAAAAAAaAAAAEwAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAABEc3RjbwAAAAAAAAANAAAGewAACQ4AAAklAAAJPAAACVMAAAlqAAAJgQAACZgAAAmvAAAJxgAACd0AAAn0AAAKCwAAABpzZ3BkAQAAAHJvbGwAAAACAAAAAf//AAAAHHNiZ3AAAAAAcm9sbAAAAAEAAAAaAAAAAQAAAGF1ZHRhAAAAWW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALGlsc3QAAAAkqXRvbwAAABxkYXRhAAAAAQAAAABMYXZmNjMuMS4xMDIAAAAIZnJlZQAAA6RtZGF03ABMYXZjNjMuMS4xMDIAAjBADgAAAm0GBf//adxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjUgcjMyMjMgMDQ4MGNiMCAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0wIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDE6MHgxMTEgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTAgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MCB3ZWlnaHRwPTAga2V5aW50PTQga2V5aW50X21pbj0xIHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NCByYz1jcmYgbWJ0cmVlPTEgY3JmPTM2LjAgcWNvbXA9MC42MCBxcG1pbj0wIHFwbWF4PTY5IHFwc3RlcD00IGlwX3JhdGlvPTEuNDAgYXE9MToxLjAwAIAAAAALZYiEBDyYoAAkq4ABGCAHARggBwAAAAtliIIBDyYoAAkl4AEYIAcBGCAHAAAAC2WIhAQ8mKAAJKuAARggBwEYIAcAAAALZYiCAQ8mKAAJJeABGCAHARggBwAAAAtliIQEPJigACSrgAEYIAcBGCAHAAAAC2WIggEPJigACSXgARggBwEYIAcAAAALZYiEBDyYoAAkq4ABGCAHARggBwAAAAtliIIBDyYoAAkl4AEYIAcBGCAHAAAAC2WIhAQ8mKAAJKuAARggBwEYIAcAAAALZYiCAQ8mKAAJJeABGCAHARggBwAAAAtliIQEPJigACSrgAEYIAcBGCAHAAAAC2WIggEPJigACSXgARggBwEYIAcBGCAH";

let screenWakeLock: WakeLockSentinelLike | null = null;
let wakeLockPending = false;
let noSleepVideo: HTMLVideoElement | null = null;
let noSleepUnmutedUnlocked = false;

function clearWakeMediaSession() {
  try {
    const ms = (navigator as WakeLockNav).mediaSession;
    if (ms && ms.metadata) ms.metadata = null;
  } catch {}
}

function ensureNoSleepVideo(): HTMLVideoElement | null {
  if (noSleepVideo) return noSleepVideo;
  if (typeof document === "undefined" || !viewport) return null;
  const v = document.createElement("video");
  v.src = NOSLEEP_VIDEO_URI;
  v.muted = true;
  v.defaultMuted = true;
  v.volume = 0.01;
  v.loop = true;
  v.playsInline = true;
  v.tabIndex = -1;
  v.preload = "auto";
  v.setAttribute("playsinline", "");
  v.setAttribute("webkit-playsinline", "");
  v.setAttribute("disablePictureInPicture", "");
  v.setAttribute("disableRemotePlayback", "");
  v.setAttribute("aria-hidden", "true");
  // Mount inside <main> at 70%x70% (49% viewport area) above <canvas> so it stays inside Fullscreen Top Layer
  // and passes Chromium VideoWakeLock (>=20% area, >=75% intersection) while remaining visually imperceptible.
  v.style.cssText =
    "position:absolute;left:15%;top:15%;width:70%;height:70%;opacity:0.002;pointer-events:none;z-index:1;";
  v.addEventListener("ended", () => {
    if (document.hidden) return;
    v.currentTime = 0;
    const p = v.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  });
  const hostCanvas = viewport.querySelector("canvas");
  viewport.insertBefore(v, hostCanvas ? hostCanvas.nextSibling : viewport.firstChild);
  noSleepVideo = v;
  return v;
}

function keepNoSleepVideoPlaying(fromUserGesture: boolean) {
  if (document.hidden) return;
  const isMobileTouch = !desktopPointer.matches;
  const hasNativeLock = Boolean(screenWakeLock && !screenWakeLock.released);
  if (!isMobileTouch && hasNativeLock) return;
  const v = ensureNoSleepVideo();
  if (!v) return;

  if (fromUserGesture && !noSleepUnmutedUnlocked) {
    // Synchronously unlock unmuted silent-AAC playback inside the user gesture (before any `await`).
    v.muted = false;
    v.defaultMuted = false;
    v.removeAttribute("muted");
    v.volume = 0.01;
    const p = v.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        noSleepUnmutedUnlocked = true;
        clearWakeMediaSession();
      }).catch(() => {
        v.muted = true;
        const p2 = v.play();
        if (p2 && typeof p2.catch === "function") p2.catch(() => {});
      });
    } else {
      noSleepUnmutedUnlocked = true;
      clearWakeMediaSession();
    }
    return;
  }

  if (v.paused) {
    v.muted = !noSleepUnmutedUnlocked;
    v.volume = 0.01;
    const p = v.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        if (!v.muted) {
          v.muted = true;
          const p2 = v.play();
          if (p2 && typeof p2.catch === "function") p2.catch(() => {});
        }
      });
    }
  }
}

function stopNoSleepFallback() {
  if (noSleepVideo && !noSleepVideo.paused) {
    try {
      noSleepVideo.pause();
    } catch {}
  }
}

function suspendScreenWakeLock() {
  stopNoSleepFallback();
  const lock = screenWakeLock;
  screenWakeLock = null;
  void lock?.release().catch(() => {});
}

async function requestScreenWakeLock(fromUserGesture = false) {
  if (document.hidden) return;
  // Run synchronous <video> keep-awake BEFORE any `await` so WebKit/Blink never loses user-gesture activation.
  keepNoSleepVideoPlaying(fromUserGesture);

  if (screenWakeLock && !screenWakeLock.released) {
    if (desktopPointer.matches) stopNoSleepFallback();
    return;
  }
  const api = (navigator as WakeLockNav).wakeLock;
  if (!api?.request) return;
  if (wakeLockPending) return;
  wakeLockPending = true;
  try {
    const sentinel = await api.request("screen");
    if (document.hidden) {
      void sentinel.release().catch(() => {});
      return;
    }
    screenWakeLock = sentinel;
    if (desktopPointer.matches) stopNoSleepFallback();
    sentinel.addEventListener?.("release", () => {
      if (screenWakeLock === sentinel) screenWakeLock = null;
    });
  } catch {
    keepNoSleepVideoPlaying(false);
  } finally {
    wakeLockPending = false;
  }
}

void requestScreenWakeLock(false);
const onWakeGesture = () => {
  void requestScreenWakeLock(true);
};
window.addEventListener("pointerdown", onWakeGesture, { passive: true });
window.addEventListener("pointerup", onWakeGesture, { passive: true });
window.addEventListener("touchend", onWakeGesture, { passive: true });
window.addEventListener("click", onWakeGesture, { passive: true });
window.addEventListener("keydown", onWakeGesture, { passive: true });
document.addEventListener("fullscreenchange", () => {
  if (!document.hidden) void requestScreenWakeLock(false);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspendScreenWakeLock();
  else void requestScreenWakeLock(false);
});
window.addEventListener("focus", () => {
  if (!document.hidden) void requestScreenWakeLock(false);
});
window.addEventListener("pagehide", () => {
  suspendScreenWakeLock();
});
window.setInterval(() => {
  if (!document.hidden) {
    void requestScreenWakeLock(false);
  }
}, 4_000);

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
    if (!isStandaloneDisplayMode()) {
      await requestViewportFullscreen();
      if (!document.fullscreenElement) viewport.classList.add("expanded");
    } else {
      viewport.classList.add("expanded");
    }
  }
  updateFullscreen();
};
document.addEventListener("fullscreenchange", updateFullscreen);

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
  const maxWorldZ = depth(MAP_MIN_ROW);
  const worldMaxX = isEditorMode ? 640 : PLAY_CHUNK_WIDTH;
  const worldCenterX = worldMaxX * 0.5;
  if (isEditorMode) randomizeCampfires();
  setLoadProgress(0.05, "Preparing Wildflower Meadow…");
  const animateScenery = await setupWorld(setLoadProgress);
  const entityTextures = await preloadActorAndDropTextures();
  await waitForWorldReady(setLoadProgress);

  const fire = campfire();
  const WEATHER_STORAGE_KEY = "botrun.weather.v1";
  const weather = createWeatherSystem(scene, {
    onThunder: power => sfx.playThunder(power),
  });
  try {
    const savedWeather = localStorage.getItem(WEATHER_STORAGE_KEY);
    if (savedWeather && ["auto", "clear", "cloudy", "drizzle", "rain", "storm"].includes(savedWeather)) {
      weather.setMode(savedWeather as Parameters<typeof weather.setMode>[0], 0);
    }
  } catch { /* ignore */ }

  const actorFactory = createActorFactory(entityTextures, (c, x, z) => fire.tint(c, x, z));
  const hero = actorFactory.makeActor({
    name: "Player",
    kind: "human",
    row: 3380,
    equipped: {},
    baseHp: 100,
    baseDmg: 13,
    speed: 92,
  });
  const goblinTrader = actorFactory.makeActor({
    name: "Goblin Trader",
    kind: "goblin_trader",
    row: 2805,
    offsetX: 34,
    speed: TRADER_WALK_SPEED,
    friendly: true,
  });
  const traderMule = actorFactory.makeActor({
    name: "Trader Mule",
    kind: "trader_mule",
    row: 2805,
    offsetX: 62,
    speed: TRADER_WALK_SPEED,
    friendly: true,
  });

  const state = createRunState(hero, goblinTrader, traderMule);
  const vfx = createVfxSystem(state);
  const spawner = createSpawnerSystem(state, vfx, actorFactory, entityTextures);
  const projectiles = createProjectileSystem({ state, spawner });

  const slotForChunk = (idx: number): 0 | 1 | 2 => (((idx % 3) + 3) % 3) as 0 | 1 | 2;
  const activeChunkPlans = new Map<number, ChunkPlan>();
  const chunkUnchosenExits = new Map<number, number[]>();
  let lastArmedLocationBranchId = "";
  let devBiomeOverride: BiomeId | null = null;
  const DEV_BIOME_CYCLE: readonly (BiomeId | null)[] = [null, "grasslands", "forest", "desert", "snow", "undead"];
  let inMainMenu = !isEditorMode;
  let hasStartedCurrentBot = isEditorMode;
  let botDirtyInLobby = false;
  let menuOriginRow = 3352;
  let mountedDeadEndOrigin = false;
  let menuCamBlend = inMainMenu ? 1 : 0;
  let menuExitTimer = 0;
  let pendingSaveTimer = 0;
  let lastAutoSaveAt = 0;
  let persistActiveRunImpl: ((immediate?: boolean) => void) | null = null;
  function requestSave(immediate = false) {
    persistActiveRunImpl?.(immediate);
  }

  function armLocationCue(branchId: string, title: string, kind: BranchKind) {
    if (lastArmedLocationBranchId === branchId) return;
    lastArmedLocationBranchId = branchId;
    state.pendingLocationCue = {
      branchId,
      title,
      kind,
      runSec: 0,
      revealed: false,
      musicStarted: false,
    };
  }

  function clampPlayZ(z: number, pad = 26): number {
    if (isEditorMode) return Math.max(pad, Math.min(maxWorldZ - pad, z));
    const minZ = depth(state.southClampRow + 40);
    return Math.max(minZ, z);
  }

  function clampCameraZ(targetZ: number): number {
    const viewHalfZ = (camera.orthoTop ?? 340) * Math.SQRT2;
    if (isEditorMode) {
      return viewHalfZ >= maxWorldZ / 2
        ? maxWorldZ / 2
        : Math.max(viewHalfZ, Math.min(maxWorldZ - viewHalfZ, targetZ));
    }
    const behindPlan = activeChunkPlans.get(state.currentChunkIndex - 1);
    const aheadPlan = activeChunkPlans.get(state.currentChunkIndex + 1);
    const minZ = behindPlan ? depth(behindPlan.southRow) + viewHalfZ : targetZ - 4096;
    const maxZ = aheadPlan ? depth(aheadPlan.northRow) - viewHalfZ : targetZ + 4096;
    if (minZ >= maxZ) return (minZ + maxZ) * 0.5;
    return Math.max(minZ, Math.min(maxZ, targetZ));
  }

  let precomputedAheadCache: { key: string; plan: ChunkPlan } | null = null;
  let pendingAheadEntityPlan: ChunkPlan | null = null;
  function makeAheadPlanKey(
    runSeed: number,
    chunkIndex: number,
    branchId: string,
    branchKind: BranchKind,
    entryX: number,
    unchosenForkExits: readonly number[],
    biomeOverride: BiomeId | null
  ): string {
    return `${runSeed}:${chunkIndex}:${branchId}:${branchKind}:${Math.round(entryX * 100)}:${unchosenForkExits.join(",")}:${biomeOverride ?? ""}`;
  }

  function mountInitialProceduralRoad(seed: number, saved?: ActiveRunSaveV1 | null) {
    const cleanSeed = (saved ? saved.runSeed : seed) >>> 0 || 1;
    precomputedAheadCache = null;
    pendingAheadEntityPlan = null;
    for (let i = 0; i < state.enemies.length; i++) {
      spawner.disposeActor(state.enemies[i]);
    }
    state.enemies.length = 0;
    state.overrunCampFire = null;
    state.overrunCampCleared = false;
    spawner.clearDrops();
    projectiles.clear();
    resetProceduralWorldOrigin();
    activeChunkPlans.clear();
    chunkUnchosenExits.clear();

    state.runSeed = cleanSeed;

    if (saved) {
      const k = Math.max(0, saved.currentChunkIndex);
      const isNewJourneyDeadEnd = saved.runStarted === false && k === 0;
      mountedDeadEndOrigin = isNewJourneyDeadEnd;
      state.currentChunkIndex = k;
      state.stretch = Math.max(1, saved.stretch);
      state.currentBranchId = saved.currentBranchId;
      state.currentBranchKind = saved.currentBranchKind;
      state.currentBranchLabel = saved.currentBranchLabel;
      state.chosenCrossroadLane = saved.chosenCrossroadLane;
      state.chosenCrossroadChunk = saved.chosenCrossroadChunk;
      state.pendingLocationCue = saved.pendingLocationCue ? { ...saved.pendingLocationCue } : null;
      lastArmedLocationBranchId = saved.pendingLocationCue?.branchId ?? "";
      setActiveCrossroadLaneForRoad(saved.chosenCrossroadChunk, saved.chosenCrossroadLane);

      // Pre-rebase zOriginRow before mounting chunks so deep-road resumes keep small WebGL Z precision immediately.
      const rawHeroZ = depth(saved.heroRow);
      if (rawHeroZ >= 20000) {
        const preShiftZ = -Math.floor((rawHeroZ - 6656) / 512) * 512;
        if (preShiftZ !== 0) rebaseWorldZ(preShiftZ);
      }

      const bSpec = saved.chunkSpecs.behind;
      const cSpec = saved.chunkSpecs.current;
      const aSpec = saved.chunkSpecs.ahead;

      const planBehind = generateChunkPlan({
        runSeed: cleanSeed,
        chunkIndex: k - 1,
        branchId: bSpec?.branchId,
        branchKind: bSpec?.branchKind,
        entryX: bSpec?.entryX ?? resolveMainTrunkBoundaryX(cleanSeed, k - 1),
        unchosenForkExits: bSpec?.unchosenForkExits,
        biomeOverride: devBiomeOverride,
        roadOriginDeadEnd: isNewJourneyDeadEnd,
      });
      const planCur = generateChunkPlan({
        runSeed: cleanSeed,
        chunkIndex: k,
        branchId: cSpec?.branchId ?? saved.currentBranchId,
        branchKind: cSpec?.branchKind ?? saved.currentBranchKind,
        entryX: cSpec?.entryX ?? planBehind.exitX,
        unchosenForkExits: cSpec?.unchosenForkExits,
        biomeOverride: devBiomeOverride,
        roadOriginDeadEnd: isNewJourneyDeadEnd,
      });
      const defaultNextLane: CrossroadLane =
        planCur.crossroads && saved.chosenCrossroadChunk === k
          ? saved.chosenCrossroadLane
          : (planCur.crossroads?.defaultLane ?? "main");
      const nextOpt = planCur.crossroads
        ? (planCur.crossroads.options.find(o => o.lane === defaultNextLane) ?? planCur.crossroads.options[0])
        : null;
      const fallbackUnchosen =
        planCur.crossroads && nextOpt
          ? planCur.crossroads.options.filter(o => o.lane !== nextOpt.lane).map(o => o.targetX)
          : [];
      const aheadUnchosen = aSpec?.unchosenForkExits ?? fallbackUnchosen;
      const planAhead = generateChunkPlan({
        runSeed: cleanSeed,
        chunkIndex: k + 1,
        branchId: aSpec?.branchId ?? (nextOpt ? nextOpt.branchId : "main"),
        branchKind: aSpec?.branchKind ?? (nextOpt ? nextOpt.kind : "main"),
        entryX: aSpec?.entryX ?? (nextOpt ? nextOpt.targetX : planCur.exitX),
        unchosenForkExits: aheadUnchosen,
        biomeOverride: devBiomeOverride,
      });

      activeChunkPlans.set(k - 1, planBehind);
      activeChunkPlans.set(k, planCur);
      activeChunkPlans.set(k + 1, planAhead);
      if (bSpec?.unchosenForkExits?.length) chunkUnchosenExits.set(k - 1, [...bSpec.unchosenForkExits]);
      if (cSpec?.unchosenForkExits?.length) chunkUnchosenExits.set(k, [...cSpec.unchosenForkExits]);
      if (aheadUnchosen.length) chunkUnchosenExits.set(k + 1, [...aheadUnchosen]);

      state.currentBiomeLabel = planCur.biomeLabel;
      state.southClampRow = isNewJourneyDeadEnd ? 3436 : Math.min(3616, planBehind.southRow - 160);

      mountProceduralChunk(slotForChunk(k - 1), planBehind, 0, true, planBehind.biome);
      mountProceduralChunk(slotForChunk(k), planCur, planBehind.forestShade, true, planBehind.biome);
      mountProceduralChunk(slotForChunk(k + 1), planAhead, planCur.forestShade, true, planCur.biome);

      const clampedRow = Math.max(planCur.northRow + 24, Math.min(planCur.southRow - 24, saved.heroRow));
      hero.x = Math.max(36, Math.min(worldMaxX - 36, saved.heroX));
      hero.z = depth(clampedRow);
      hero.wanderX = hero.x;
      hero.wanderZ = hero.z;
      state.lastRow = clampedRow;

      if (saved.atCamp) {
        let bestSpot: (typeof fires)[number] | null = null;
        let bestD = 140;
        for (let i = 0; i < fires.length; i++) {
          const f = fires[i];
          const d = Math.hypot(f.x - hero.x, f.row - clampedRow);
          if (d < bestD) {
            bestD = d;
            bestSpot = f;
          }
        }
        if (bestSpot) {
          const burn = Math.max(bestSpot.burnRemaining, saved.campFireBurnSec > 0 ? saved.campFireBurnSec : 160);
          bestSpot.burnRemaining = burn;
          bestSpot.visualState = burn <= FIRE_LOW_EMBER_SEC ? "embers" : "roaring";
          bestSpot.key = bestSpot.visualState === "embers" ? FIRE_EMBERS_KEY : FIRE_ROARING_KEY;
          state.atCamp = true;
          state.activeCampFire = bestSpot;
        }
      }

      fire.sync(fires);
      spawner.spawnGoblinTrader(state.time);
      spawner.spawnChunkEntities(planCur);
      spawner.spawnChunkEntities(planAhead);
      spawner.spawnTestDummy();

      // Clear hostile mobs already behind the saved Bot or within a safe 210px spawn bubble so resuming never ambushes.
      for (let i = state.enemies.length - 1; i >= 0; i--) {
        const en = state.enemies[i];
        if (en.friendly || en.isTestDummy) continue;
        if (en.spawnRow > clampedRow + 60 || distTo(hero, en) < 210) {
          spawner.disposeActor(en);
          state.enemies.splice(i, 1);
        }
      }
      return;
    }

    state.currentChunkIndex = 0;
    state.stretch = 1;
    state.currentBranchId = "main";
    state.currentBranchKind = "main";
    state.currentBranchLabel = "Main Road";
    state.chosenCrossroadLane = "main";
    state.chosenCrossroadChunk = -1;
    state.pendingLocationCue = null;
    lastArmedLocationBranchId = "";
    setActiveCrossroadLaneForRoad(-1, "main");

    mountedDeadEndOrigin = true;
    const c0EntryX = resolveMainTrunkBoundaryX(cleanSeed, 0);
    const planBehind = generateChunkPlan({
      runSeed: cleanSeed,
      chunkIndex: -1,
      entryX: c0EntryX,
      biomeOverride: devBiomeOverride,
      roadOriginDeadEnd: true,
    });
    const plan0 = generateChunkPlan({
      runSeed: cleanSeed,
      chunkIndex: 0,
      entryX: c0EntryX,
      biomeOverride: devBiomeOverride,
      roadOriginDeadEnd: true,
    });
    const plan1 = generateChunkPlan({ runSeed: cleanSeed, chunkIndex: 1, entryX: plan0.exitX, biomeOverride: devBiomeOverride });
    activeChunkPlans.set(-1, planBehind);
    activeChunkPlans.set(0, plan0);
    activeChunkPlans.set(1, plan1);

    state.currentBiomeLabel = plan0.biomeLabel;
    state.southClampRow = 3436;

    mountProceduralChunk(slotForChunk(-1), planBehind, 0, true, planBehind.biome);
    mountProceduralChunk(slotForChunk(0), plan0, planBehind.forestShade, true, planBehind.biome);
    mountProceduralChunk(slotForChunk(1), plan1, plan0.forestShade, true, plan0.biome);
    fire.sync(fires);

    const startRow = 3380;
    hero.x = plan0.evalRoadX(startRow);
    hero.z = depth(startRow);
    hero.wanderX = hero.x;
    hero.wanderZ = hero.z;
    state.lastRow = startRow;

    spawner.spawnGoblinTrader(state.time);
    spawner.spawnChunkEntities(plan0);
    spawner.spawnChunkEntities(plan1);
    spawner.spawnTestDummy();
  }

  let bootSave: ActiveRunSaveV1 | null = null;
  let bootMarkedUids: number[] = [];
  if (isEditorMode) {
    spawner.spawnGoblinTrader(0);
    spawner.spawnInitialEnemies();
    spawner.spawnTestDummy();
  } else {
    const urlSeedRaw = new URLSearchParams(location.search).get("seed");
    const parsedSeed = urlSeedRaw ? Number.parseInt(urlSeedRaw.replace(/^#/, ""), 16) : Number.NaN;
    const hasExplicitSeed = Number.isFinite(parsedSeed) && parsedSeed > 0;
    bootSave = hasExplicitSeed ? null : loadActiveRunSave();
    if (bootSave) {
      if (DEV_SANDBOX_DEFAULT && bootSave.mode === "dev") state.mode = "dev";
      else state.mode = "play";
      const restored = applyLoadedRunToState(state, bootSave);
      bootMarkedUids = restored.markedUids;
      hasStartedCurrentBot = bootSave.runStarted !== false;
      botDirtyInLobby = !hasStartedCurrentBot;
      mountInitialProceduralRoad(bootSave.runSeed, bootSave);
      menuOriginRow = !hasStartedCurrentBot
        ? 3352
        : state.atCamp && state.activeCampFire
          ? Math.min(rowFromZ(hero.z), state.activeCampFire.row)
          : rowFromZ(hero.z);
    } else {
      const initialSeed = hasExplicitSeed ? parsedSeed >>> 0 : createRunSeed();
      hasStartedCurrentBot = false;
      botDirtyInLobby = false;
      mountInitialProceduralRoad(initialSeed);
      menuOriginRow = 3352;
    }
    hero.dir = "south";
    hero.action = "idle";
  }
  // Test shrine auto-spawn removed for clean local/phone preview gameplay.

  setLoadProgress(0.74, "Dressing characters & gear…");
  await spawner.composeAllHumanSheets();

  const hud = createHudSystem(state, vfx);
  let editingHud = false;
  layoutSyncHook = () => {
    hud.syncHudOffset();
    hud.syncDevScaleUI();
    syncMainMenuUIRef?.();
  };
  hud.bindDevResChanged(updateResButton);
  hud.syncDevScaleUI();

  resBtn.onclick = () => {
    sfx.play("ui_click");
    const info = stepResolution();
    updateResButton();
    if (info.renderPreset === null) hud.showToast(`Res ${info.artWidth}×${info.artHeight} (${info.scale}×)`, 1.5);
  };

  weatherBtn.textContent = weather.getButtonLabel();
  weatherBtn.onclick = () => {
    const nextW = weather.stepMode(state.time);
    try { localStorage.setItem(WEATHER_STORAGE_KEY, nextW); } catch { /* ignore */ }
    const lbl = weather.getButtonLabel();
    weatherBtn.textContent = lbl;
    sfx.play("ui_click");
    hud.showToast(lbl, 1.8);
  };

  let syncMainMenuUIRef: (() => void) | null = null;
  const inventory = createInventoryUI({
    mount: viewport,
    equipped: hero.equipped,
    equippedEnchants: (hero.equippedEnchants ??= {}),
    equippedQualities: (hero.equippedQualities ??= {}),
    bag: state.bag,
    bagCapacity: state.bag.getCapacity(),
    sheet: hero.sheet!,
    getDiscoveryCtx: () => getDiscoveryCtx(state),
    getHeroStats: () => getLiveHeroStats(state),
    quiverState: {
      get: () => ({ arrows: state.quiverArrows, arrowId: state.quiverArrowId, quality: state.quiverQuality }),
      set: (arrows, arrowId, quality = 1) => {
        state.quiverQuality = quality;
        state.quiverArrows = Math.max(0, Math.floor(arrows));
        state.quiverArrowId = LOOT[arrowId]?.arrowStar !== undefined ? arrowId : "ammo-arrow-0";
      },
      loadFromBag: () => {
        const qDef = getEquippedQuiver(state);
        if (!qDef?.quiverCapacity) return { loaded: 0, arrowId: state.quiverArrowId };
        const cap = qDef.quiverCapacity;
        const room = Math.max(0, cap - state.quiverArrows);
        if (room <= 0) return { loaded: 0, arrowId: state.quiverArrowId };
        const candidates = state.bag.slots.filter(s => LOOT[s.id]?.arrowStar !== undefined &&
          (state.quiverArrows === 0 || (s.id === state.quiverArrowId && getQuality(s.meta) === state.quiverQuality)));
        candidates.sort((a,b) => getArrowBonusDmgById(b.id)+arrowQualityBonus(getQuality(b.meta))-getArrowBonusDmgById(a.id)-arrowQualityBonus(getQuality(a.meta)));
        const chosen = candidates[0];
        if (!chosen) return { loaded: 0, arrowId: state.quiverArrowId };
        const removed = state.bag.removeByUid(chosen.uid, Math.min(room, chosen.qty));
        if (removed > 0 && state.quiverArrows === 0) {
          state.quiverArrowId = chosen.id;
          state.quiverQuality = getQuality(chosen.meta);
        }
        state.quiverArrows += removed;
        return { loaded: removed, arrowId: state.quiverArrowId };
      },
    },
    onVisibilityChange: () => {
      syncMainMenuUIRef?.();
    },
    onChange: () => {
      recalcHeroCaps(state, true);
      hud.updateBagLabel();
      hud.updateRunHud();
      void hero.sheet!.compose(hero.equipped, 0, hero.equippedEnchants);
      requestSave(false);
    },
    onGoldChange: delta => {
      hud.setGold(state.gold + delta);
      hud.updateRunHud();
      requestSave(false);
    },
    onConsume: (lootId, slotUid) => {
      const res = hud.handleInventoryConsume(lootId, slotUid);
      requestSave(false);
      return res;
    },
    onDropItem: (itemId, count, parcels, meta) => {
      const label = ITEMS[itemId]?.name ?? CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
      spawner.spawnDropsAroundHero(itemId, count, 600, parcels, meta);
      sfx.play("equip_gear", 0.55);
      hud.showToast(`Dropped ${tm.esc(label)}${count > 1 ? ` ×${count}` : ""}`, 1.5, getItemIcon(itemId));
      requestSave(false);
    },
    onOverflowDrop: spawner.spillOverflowToGround,
    onOpenContainer: ({ items, gold, spilled }) => {
      if (gold > 0) {
        sfx.play("coin_pickup", 0.78);
        vfx.spawnFloatingText(hero.x, 44, hero.z, `+${gold}G`, "gold");
        hud.showLootToast("./meadow/woodland/73ebaa4f-d3db-4452-b3fe-d9ce727fa243-0.png", 1.65, gold);
      }
      for (let i = 0; i < items.length; i++) {
        const ico = getItemIcon(items[i].id);
        if (ico) hud.showLootToast(ico, 1.65, items[i].qty);
      }
      if (items.length === 0 && gold <= 0 && spilled === 0) {
        hud.showToast("Empty Chest", 1.3);
      }
      requestSave(false);
    },
    onBlockedAction: msg => hud.showToast(msg, 1.8),
    onAutoSell: (unitsSold, goldEarned) => {
      sfx.play("coin_pickup");
      vfx.spawnBurst(hero.x, hero.z, new Color4(1, 0.86, 0.28, 1), 22, 16, new Color4(1, 0.98, 0.78, 1));
      vfx.spawnBurst(goblinTrader.x, goblinTrader.z, new Color4(1, 0.86, 0.28, 1), 16, 14, new Color4(1, 0.98, 0.78, 1));
      vfx.spawnFloatingText(hero.x, 44, hero.z, `+${goldEarned}G`, "gold");
      hud.showToast(STRINGS.camp.autoSold(unitsSold, goldEarned), 2.6, "./hud/goblin-trader.png");
      requestSave(false);
    },
    getFlaskState: () => ({
      unlocked: state.unlockedAbilities.goldenPotion,
      potencyLvl: state.flaskPotencyLvl,
      costLvl: state.flaskCostLvl,
    }),
    onBuyFlaskUpgrade: kind => {
      if (!state.unlockedAbilities.goldenPotion) return false;
      if (kind === "potency") {
        if (state.flaskPotencyLvl >= FLASK_POTENCY_TIERS.length - 1) return false;
        state.flaskPotencyLvl++;
        requestSave(true);
        return true;
      }
      if (state.flaskCostLvl >= FLASK_COST_TIERS.length - 1) return false;
      state.flaskCostLvl++;
      requestSave(true);
      return true;
    },
    getLanternState: () => ({
      owned: state.bag.has("loot-lantern"),
      radiusLvl: state.lanternRadiusLvl,
      effLvl: state.lanternEffLvl,
      lit: state.lanternLit,
    }),
    onBuyLanternUpgrade: kind => {
      if (!state.bag.has("loot-lantern")) return false;
      if (kind === "radius") {
        if (state.lanternRadiusLvl >= LANTERN_RADIUS_TIERS.length - 1) return false;
        state.lanternRadiusLvl++;
        requestSave(true);
        return true;
      }
      if (state.lanternEffLvl >= LANTERN_EFF_TIERS.length - 1) return false;
      state.lanternEffLvl++;
      requestSave(true);
      return true;
    },
  });
  if (bootMarkedUids.length > 0) {
    inventory.setMarkedUids(bootMarkedUids);
  }
  const heroPreview = createHeroPreviewRenderer(
    inventory.getPreviewCanvas(),
    hero.sheet!,
    () => inventory.isPaperdollVisible()
  );
  spawner.setHeroPreview(heroPreview);

  let canModifyStashRef: () => boolean = () => true;
  const stashUI = createHeirloomStashUI({
    state,
    canModify: () => canModifyStashRef(),
    onChanged: () => {
      hud.updateBagLabel();
      hud.updateRunHud();
      if (inventory.isOpen()) inventory.refresh();
      syncMainMenuUIRef?.();
      requestSave(true);
    },
    onLayout: () => {
      hud.syncHudOffset();
      hud.syncSmartUI();
      syncMainMenuUIRef?.();
    },
    showToast: hud.showToast,
  });

  const camp = createCampSystem({
    state,
    vfx,
    inventory,
    spillOverflowToGround: spawner.spillOverflowToGround,
    onBagAndHudChanged: () => {
      hud.updateBagLabel();
      hud.updateRunHud();
      requestSave(false);
    },
    onCheckpoint: immediate => requestSave(Boolean(immediate)),
    isStashOpen: () => stashUI.isOpen(),
    onToggleStash: () => stashUI.toggle(),
    closeStash: () => stashUI.close(),
    closeStatPopups: hud.closeStatPopups,
    hideMenuPop: hud.hideMenuPop,
    syncHudOffset: hud.syncHudOffset,
    syncSmartUI: hud.syncSmartUI,
    showToast: hud.showToast,
  });
  // Both inventory and crafting mount their editable controls during setup.
  if (!isEditorMode) {
    const layout = createLayout(viewport, inventory.setGridGap, hud.syncHudOffset);
    onHudVariantChange(updateResButton);
    updateResButton();
    if (import.meta.env.DEV) {
      void import("./hud-editor").then(({ installHudEditor }) => {
        installHudEditor(viewport, layout, active => {
          editingHud = active;
          sfx.setPaused(active || state.paused);
        });
      });
    }
  }
  canModifyStashRef = () => {
    if (state.mode === "dev") return true;
    if (inMainMenu) return !hasStartedCurrentBot || state.atCamp;
    if (state.atCamp) return true;
    const near = camp.nearestCampfireDist();
    return Boolean(near.spot && camp.isInsideCampZone(near.spot, hero.x, hero.z, 12));
  };

  const combat = createCombatSystem({
    state,
    vfx,
    spawner,
    projectiles,
    inventory,
    setGold: hud.setGold,
    updateBagLabel: hud.updateBagLabel,
    updateRunHud: hud.updateRunHud,
    showToast: hud.showToast,
    openSpChoiceUI: hud.openSpChoiceUI,
    onLeaveCampForCombat: () => {
      if (state.atCamp) camp.leaveCampForAction();
      if (state.atPond) leavePondForAction(false);
    },
    onCheckpoint: immediate => requestSave(Boolean(immediate)),
    onPermadeath: () => {
      if (pendingSaveTimer) {
        window.clearTimeout(pendingSaveTimer);
        pendingSaveTimer = 0;
      }
      hasStartedCurrentBot = false;
      bootSave = null;
      wipeActiveRunSave();
      state.pendingLocationCue = null;
      hud.hideLocationReveal();
      woodcutting.close();
      mining.close();
      prayer.close();
      cancelGathering();
      camp.closeAllPopupsForce();
      inventory.close();
      hud.closeStatPopups();
      hud.showPermadeathModal(loadHeirloomStash().length);
    },
    isRunOver: hud.isRunOver,
  });

  // Extensible herb drop hook table (Dry Grass base + future alchemy herbs).
  const HERB_BONUS_HOOKS: readonly { id: string; chance: number }[] = [];

  const PACK_GATHER_BONUS_IDS = new Set<string>([
    "loot-dry-grass",
    "loot-firewood",
    "loot-wood-scraps",
    "loot-stone",
    "loot-coal",
    "loot-iron-ore",
    "loot-bronze",
    "loot-gold-ore",
    "loot-aether-quartz",
  ]);

  function grantGatheredLoot(itemId: string, qty: number) {
    const packBonus = PACK_GATHER_BONUS_IDS.has(itemId) ? getEquippedGatherBonus(hero.equipped) : 0;
    const totalQty = Math.max(1, qty + packBonus);
    const { added, spilled } = state.bag.addOrSpill(itemId, totalQty, spawner.spillOverflowToGround);
    if (added > 0) {
      const ico = getItemIcon(itemId);
      if (ico) {
        for (let i = 0; i < added; i++) hud.showLootToast(ico, 1.45);
      }
      hud.updateBagLabel();
      hud.updateRunHud();
      if (inventory.isOpen()) inventory.refresh();
      requestSave(false);
    } else if (spilled > 0) {
      hud.showToast(STRINGS.run.bagFull(state.bag.length, inventory.getBagCapacity()), 1.8);
    }
  }

  function getPlayerAxeStar(): number | null {
    let best = state.bag.snapshot().bestAxeStar;
    for (const id of [hero.equipped.weapon1, hero.equipped.weapon2]) {
      const st = getAxeWoodcuttingTier(id);
      if (st !== null && (best === null || st > best)) best = st;
    }
    return best;
  }
  const playerHasAxe = () => getPlayerAxeStar() !== null;

  function playerHasPickaxe(): boolean {
    if (isPickaxeTool(hero.equipped.weapon1) || isPickaxeTool(hero.equipped.weapon2)) return true;
    return state.bag.snapshot().hasPickaxe;
  }

  const getPlayerBestFishingRod = () =>
    getBestOwnedFishingRod(hero.equipped, hero.equippedEnchants, state.bag, hero.equippedQualities);
  const playerHasFishingRod = () => getPlayerBestFishingRod() !== null;

  const pendingFishingRespawns = new Map<
    string,
    { ref: HarvestNodeKey; readyAt: number; pondSize01: number; offRoad01: number }
  >();
  const fishingRespawnKey = (ref: HarvestNodeKey) => `${ref.chunkId}:${ref.localNodeIdx}`;
  const scheduleFishingSpotRespawn = (node: HarvestNodeView) => {
    const pondSize01 = Math.max(0, Math.min(1, node.pondSize01 ?? 0.35));
    const offRoad01 = Math.max(0, Math.min(1, node.offRoad01 ?? 0));
    // Small ponds refresh in ~7.5–10 min (450–600s); medium ~5–6.8 min; biggest lakes in ~2.5–3.6 min (150–215s)
    const minSec = 450 - pondSize01 * 300;
    const maxSec = 600 - pondSize01 * 385;
    const delaySec = minSec + Math.random() * Math.max(10, maxSec - minSec);
    pendingFishingRespawns.set(fishingRespawnKey(node.ref), {
      ref: node.ref,
      readyAt: state.time + delaySec,
      pondSize01,
      offRoad01,
    });
  };
  const tickFishingSpotRespawns = () => {
    if (pendingFishingRespawns.size === 0) return;
    for (const [key, entry] of pendingFishingRespawns) {
      if (state.time < entry.readyAt) continue;
      pendingFishingRespawns.delete(key);
      const richBias = 0.28 + entry.pondSize01 * 0.36 + entry.offRoad01 * 0.22;
      const freshCharges = Math.random() < richBias ? 3 : 2;
      const recharged = rechargeHarvestNode(entry.ref, freshCharges);
      if (recharged) {
        nextGatherScanAt = 0;
        vfx.spawnWaterSplash(recharged.x, recharged.z, 0.8);
      }
    }
  };

  const fishing = createFishingUI({
    host: viewport,
    state,
    bag: state.bag,
    vfx,
    getBestRod: getPlayerBestFishingRod,
    getRareFindMult: () => getLiveHeroStats(state).rareFindMult,
    isNodeAlive: ref => Boolean(getHarvestNode(ref)),
    onLayout: () => {
      hud.syncHudOffset();
      hud.syncSmartUI();
      syncMainMenuUIRef?.();
    },
    onLanded: out => {
      const after = depleteHarvestNode(out.node.ref, 1);
      nextGatherScanAt = 0;
      if (after && after.charges <= 0) {
        scheduleFishingSpotRespawn(out.node);
      }
      if (out.isPrimaryCrate) {
        const added = state.bag.addContainer(out.primaryId);
        if (!added) spawner.spillOverflowToGround(out.primaryId, 1);
        const cDef = CHESTS[out.primaryId];
        if (out.bonusGold > 0) hud.setGold(state.gold + out.bonusGold);
        hud.showToast(
          `${tm.gold(cDef?.name ?? "Sunken Crate")}${out.bonusGold > 0 ? ` ${tm.sep} ${tm.gold(`+${out.bonusGold}G`)}` : ""}`,
          2.2,
          cDef?.frames[0]
        );
      } else if (out.primaryId === "loot-seaweed") {
        grantGatheredLoot("loot-seaweed", 1);
        hud.showToast(`Snagged ${LOOT["loot-seaweed"]?.name ?? "River Seaweed"}!`, 1.7, LOOT["loot-seaweed"]?.icon);
      } else if (ITEMS[out.primaryId]) {
        const charmDef = ITEMS[out.primaryId];
        state.bag.addOrSpill(out.primaryId, 1, spawner.spillOverflowToGround);
        hud.showToast(
          `${tm.sp(`${charmDef.star}★`)} ${tm.gold(charmDef.name)} ${tm.sep} Hold in hand!`,
          2.2,
          charmDef.icon
        );
        if (out.bonusGold > 0) {
          hud.setGold(state.gold + out.bonusGold);
          hud.showToast(`${tm.gold(`+${out.bonusGold}G`)} Trophy Bonus`, 1.7, charmDef.icon);
        }
      } else {
        const packBonus = getEquippedGatherBonus(hero.equipped);
        const baseId = LOOT[out.primaryId]?.fishBaseId ?? out.primaryId;
        const isCommon =
          baseId === "loot-fish-trout" ||
          baseId === "loot-fish-carp" ||
          baseId === "loot-fish-pike" ||
          baseId === "loot-fish-eel";
        const qty = isCommon && packBonus > 0 && Math.random() < 0.45 ? 2 : 1;
        grantGatheredLoot(out.primaryId, qty);
        if (out.bonusGold > 0) {
          hud.setGold(state.gold + out.bonusGold);
          hud.showToast(`${tm.gold(`+${out.bonusGold}G`)} Trophy Bonus`, 1.7, LOOT[out.primaryId]?.icon);
        }
      }
      if (out.bonusCrateId) {
        const added = state.bag.addContainer(out.bonusCrateId);
        if (!added) spawner.spillOverflowToGround(out.bonusCrateId, 1);
        const bc = CHESTS[out.bonusCrateId];
        hud.showToast(`${tm.sp("Sunken Crate!")} ${tm.gold(bc?.name ?? "Crate")}`, 2.1, bc?.frames[0]);
      }
      hud.updateBagLabel();
      hud.updateRunHud();
      if (inventory.isOpen()) inventory.refresh();
      requestSave(false);
    },
    onEscaped: (node, _usedBaitId, consumedBait) => {
      const after = depleteHarvestNode(node.ref, 1);
      nextGatherScanAt = 0;
      if (after && after.charges <= 0) {
        scheduleFishingSpotRespawn(node);
      }
      if (consumedBait) {
        hud.updateBagLabel();
        if (inventory.isOpen()) inventory.refresh();
      }
    },
  });

  function getPlayerHammerStar(): 0 | 1 | 2 | 3 | null {
    let best = state.bag.snapshot().bestHammerStar;
    for (const id of [hero.equipped.weapon1, hero.equipped.weapon2]) {
      const st = getHammerMiningBonusTier(id);
      if (st !== null && (best === null || st > best)) best = st;
    }
    return best;
  }

  const mining = createMiningUI({
    host: viewport,
    getBestHammerStar: getPlayerHammerStar,
    getRareFindMult: () => getLiveHeroStats(state).rareFindMult,
    isNodeAlive: ref => Boolean(getHarvestNode(ref)),
    onLayout: () => {
      hud.syncHudOffset();
      hud.syncSmartUI();
      syncMainMenuUIRef?.();
    },
    onStrike: (node, quality) => {
      hero.dir = face(node.x - hero.x, node.z - hero.z);
      const eqPickW1 = isPickaxeTool(hero.equipped.weapon1) || Boolean(hero.equipped.weapon1?.startsWith("weapon-hammer-"));
      const eqPickW2 = isPickaxeTool(hero.equipped.weapon2) || Boolean(hero.equipped.weapon2?.startsWith("weapon-hammer-"));
      if (eqPickW1 || eqPickW2) {
        const pickHand: "w1" | "w2" = eqPickW1 ? "w1" : "w2";
        state.gatherToolSwing = null;
        hero.lastSwing = { hand: pickHand, kind: "slam", startedAt: state.time, duration: 0.3 };
        if (hero.action === "attack1" || hero.action === "attack2") hero.action = "idle";
      } else {
        state.gatherToolSwing = { itemId: "weapon-pickaxe", kind: "slam", startedAt: state.time, duration: 0.32 };
        if (hero.action === "attack1" || hero.action === "attack2") hero.action = "idle";
      }
      if (quality === "bounce") {
        sfx.play("hit_club", 0.65);
        vfx.spawnBurst(
          node.x,
          node.z,
          new Color4(0.95, 0.35, 0.3, 1),
          8,
          11,
          new Color4(0.75, 0.78, 0.82, 1)
        );
        state.shakeMag = Math.max(state.shakeMag, 1.2);
      } else {
        sfx.play("mine_pick", quality === "crit" ? 1.0 : 0.78);
        vfx.spawnBurst(
          node.x,
          node.z,
          quality === "crit" ? new Color4(1, 0.9, 0.38, 1) : new Color4(0.84, 0.88, 0.94, 1),
          quality === "crit" ? 16 : 9,
          14,
          new Color4(1, 0.96, 0.76, 1)
        );
        state.shakeMag = Math.max(state.shakeMag, quality === "crit" ? 1.7 : 0.9);
      }
    },
    onShattered: (node, veinType, rewards) => {
      swapVeinToRubble(node.ref);
      nextGatherScanAt = 0;
      sfx.play("vein_shatter", 0.95);
      state.shakeMag = Math.max(state.shakeMag, 3.0);
      const colA =
        veinType === "gold"
          ? new Color4(1, 0.88, 0.32, 1)
          : veinType === "bronze"
            ? new Color4(0.92, 0.62, 0.28, 1)
            : new Color4(0.76, 0.82, 0.9, 1);
      vfx.spawnBurst(node.x, node.z, colA, 26, 20, new Color4(0.68, 0.66, 0.62, 1));
      for (const rew of rewards) {
        grantGatheredLoot(rew.id, rew.qty);
      }
      if (Math.random() < 0.24) {
        grantGatheredLoot(rollBaitVariant("loot-bait-glowgrub"), 1);
      }
    },
  });

  const woodcutting = createWoodcuttingUI({
    host: viewport,
    getEquipped: () => hero.equipped,
    getBestAxeStar: getPlayerAxeStar,
    isNodeAlive: ref => Boolean(getHarvestNode(ref)),
    onLayout: () => {
      hud.syncHudOffset();
      hud.syncSmartUI();
      syncMainMenuUIRef?.();
    },
    onSwing: (node, quality) => {
      hero.dir = face(node.x - hero.x, node.z - hero.z);
      const eqAxeW1 = Boolean(hero.equipped.weapon1 && (hero.equipped.weapon1.startsWith("weapon-axe") || hero.equipped.weapon1 === "weapon-hatchet"));
      const eqAxeW2 = Boolean(hero.equipped.weapon2 && (hero.equipped.weapon2.startsWith("weapon-axe") || hero.equipped.weapon2 === "weapon-hatchet"));
      if (eqAxeW1 || eqAxeW2) {
        const axeHand: "w1" | "w2" = eqAxeW1 ? "w1" : "w2";
        state.gatherToolSwing = null;
        hero.lastSwing = { hand: axeHand, kind: "slash", startedAt: state.time, duration: 0.34 };
        if (hero.action === "attack1" || hero.action === "attack2") hero.action = "idle";
      } else {
        const bestAxe = getPlayerAxeStar();
        const toolId = bestAxe !== null && bestAxe >= 0 ? `weapon-axe-${bestAxe}` : "weapon-hatchet";
        state.gatherToolSwing = { itemId: toolId, kind: "slash", startedAt: state.time, duration: 0.34 };
        if (hero.action === "attack1" || hero.action === "attack2") hero.action = "idle";
      }
      sfx.play("weapon_swoosh", 0.52);
      sfx.play("wood_chop", quality === "clean" ? 1.0 : 0.76);
      vfx.spawnBurst(
        node.x,
        node.z,
        quality === "clean" ? new Color4(1, 0.88, 0.36, 1) : new Color4(0.82, 0.62, 0.36, 1),
        quality === "clean" ? 16 : 9,
        14,
        new Color4(0.95, 0.85, 0.62, 1)
      );
      state.shakeMag = Math.max(state.shakeMag, quality === "clean" ? 1.5 : 0.85);
    },
    onFelled: (node, fallDir, firewoodQty, scrapsQty) => {
      toppleTreeNode(node.ref, fallDir);
      sfx.play("tree_fall", 0.95);
      state.shakeMag = Math.max(state.shakeMag, 2.8);
      const crownOffsetX = fallDir * Math.min(68, node.size * 0.26);
      vfx.spawnBurst(
        node.x + crownOffsetX,
        node.z + 18,
        new Color4(0.36, 0.78, 0.28, 1),
        28,
        24,
        new Color4(0.76, 0.92, 0.42, 1)
      );
      vfx.spawnBurst(
        node.x + crownOffsetX * 0.45,
        node.z + 6,
        new Color4(0.86, 0.68, 0.38, 1),
        16,
        16,
        new Color4(1, 0.92, 0.68, 1)
      );
      grantGatheredLoot("loot-firewood", firewoodQty);
      grantGatheredLoot("loot-wood-scraps", scrapsQty);
    },
  });

  const getUnownedPrayerBuffs = (): ("prayer_ward" | "prayer_fortune" | "prayer_zeal")[] =>
    (PRAYER_BUFF_IDS as readonly ("prayer_ward" | "prayer_fortune" | "prayer_zeal")[]).filter(
      id => !hasBuff(state, id)
    );
  const getActivePrayerBuffCount = (): number => PRAYER_BUFF_IDS.length - getUnownedPrayerBuffs().length;

  const scheduleDevAltarRespawn = (ref: HarvestNodeKey) => {
    if (state.mode !== "dev") return;
    window.setTimeout(() => {
      if (state.mode !== "dev") return;
      const recharged = rechargeHarvestNode(ref);
      if (recharged) {
        nextGatherScanAt = 0;
        vfx.spawnBurst(
          recharged.x,
          recharged.z,
          new Color4(1.0, 0.88, 0.42, 1),
          12,
          14,
          new Color4(1.0, 0.98, 0.85, 1),
          true
        );
      }
    }, 1000);
  };

  const prayer = createPrayerUI({
    host: viewport,
    isNodeAlive: ref => Boolean(getHarvestNode(ref)),
    onLayout: () => {
      hud.syncHudOffset();
      hud.syncSmartUI();
      syncMainMenuUIRef?.();
    },
    onSignComplete: (node, signIdx) => {
      hero.dir = face(node.x - hero.x, node.z - hero.z);
      vfx.triggerShrineSignVfx(node.x, node.z, hero.x, hero.z, signIdx);
    },
    onSuccess: node => {
      const missing = getUnownedPrayerBuffs();
      if (missing.length === 0) {
        hud.showToast(tm.gold("All 3 Shrine Blessings Active"), 1.8);
        return;
      }
      const after = depleteHarvestNode(node.ref, 1);
      nextGatherScanAt = 0;
      if (!after) return;
      hero.dir = face(node.x - hero.x, node.z - hero.z);
      const pickedId = missing[Math.floor(Math.random() * missing.length)];
      const def = BUFF_DEFS[pickedId];
      applyBuff(state, pickedId, PRAYER_BUFF_DURATION_SEC);
      recalcHeroCaps(state, true);
      const shrineSfx =
        pickedId === "prayer_ward"
          ? "shrine_ward"
          : pickedId === "prayer_fortune"
            ? "shrine_fortune"
            : "shrine_zeal";
      sfx.play(shrineSfx, 0.96);
      vfx.triggerShrineBlessingVfx(node.x, node.z, hero.x, hero.z, pickedId);
      const ownedNow = getActivePrayerBuffCount();
      // Guaranteed Shrine prayer reward: 1–2× Raw Aether Quartz for crafting Magical Quivers & Gold Shots.
      const quartzQty = ownedNow >= 2 ? 2 : 1;
      grantGatheredLoot("loot-aether-quartz", quartzQty);
      hud.showToast(
        `${tm.gold(def.title)} ${tm.sep} ${tm.sp(`10m (${ownedNow}/3)`)} ${tm.sep} +${quartzQty} Aether Quartz`,
        2.8,
        def.icon
      );
      hud.updateRunHud();
      if (inventory.isOpen()) inventory.refresh();
      requestSave(false);
      scheduleDevAltarRespawn(node.ref);
    },
    onFail: (node, reason) => {
      depleteHarvestNode(node.ref, 1);
      nextGatherScanAt = 0;
      const activeCount = getActivePrayerBuffCount();
      const pct = activeCount >= 2 ? 0.25 : activeCount === 1 ? 0.2 : 0.15;
      const dmg = Math.max(6, Math.round(hero.maxHp * pct));
      hero.hp = Math.max(1, hero.hp - dmg);
      sfx.play("goldshot_hit", 0.95);
      vfx.spawnGoldShotImpactVfx(hero.x, hero.z);
      vfx.triggerShrineFailVfx(node.x, node.z);
      vfx.spawnFloatingText(hero.x, 42, hero.z, `-${dmg}`, "hurt", hero, dmg);
      state.shakeMag = Math.max(state.shakeMag, 2.8);
      const detail = reason === "missed" ? "Sign Missed" : "Sign Broken";
      hud.showToast(`${tm.cost("Prayer Failed")} ${tm.sep} ${detail} ${tm.cost(`(-${dmg} HP)`)}`, 2.4);
      hud.updateRunHud();
      requestSave(false);
      scheduleDevAltarRespawn(node.ref);
    },
  });

  type PendingGather = {
    ref: HarvestNodeKey;
    kind: HarvestKind;
    channelProgress: number;
    channeling: boolean;
  };
  let pendingGather: PendingGather | null = null;
  let steerCampTarget: ReturnType<typeof camp.findCampfireNear> = null;
  let leftCampBlockFire: ReturnType<typeof camp.findCampfireNear> = null;
  let steerPondTarget: GroundPondMask | null = null;
  let leftPondBlock: GroundPondMask | null = null;

  function isInsidePondRestZone(pond: GroundPondMask | null | undefined, wx: number, wz: number, extraPad = 0): boolean {
    if (!pond) return false;
    const dx = wx - pond.x;
    const dRow = (wz - depth(pond.row)) * Math.SQRT1_2;
    const rx = pond.rx + 46 + extraPad;
    const ry = pond.ry + 42 + extraPad;
    return (dx * dx) / (rx * rx) + (dRow * dRow) / (ry * ry) <= 1;
  }

  function findPondNear(wx: number, wz: number, extraPad = 14): GroundPondMask | null {
    let bestD = Infinity;
    let best: GroundPondMask | null = null;
    for (const plan of activeChunkPlans.values()) {
      for (let i = 0; i < plan.ponds.length; i++) {
        const pd = plan.ponds[i];
        if (!isInsidePondRestZone(pd, wx, wz, extraPad)) continue;
        const d = Math.hypot(wx - pd.x, (wz - depth(pd.row)) * Math.SQRT1_2);
        if (d < bestD) {
          bestD = d;
          best = pd;
        }
      }
    }
    return best;
  }

  function isPondContested(pond: GroundPondMask | null | undefined): boolean {
    if (!pond) return false;
    const pz = depth(pond.row);
    for (let i = 0; i < state.enemies.length; i++) {
      const en = state.enemies[i];
      if (en.hp <= 0 || en.friendly || en.isTestDummy) continue;
      const dPond = Math.hypot(en.x - pond.x, (en.z - pz) * Math.SQRT1_2);
      const dHero = distTo(hero, en);
      if (dPond <= Math.max(145, pond.rx + 42) || dHero <= Math.max(96, en.aggro)) return true;
    }
    return false;
  }

  function enterPondRest(quiet = false, pond?: GroundPondMask | null) {
    const targetPond = pond ?? findPondNear(hero.x, hero.z, 22);
    if (!targetPond) return;
    if (state.mode === "play" && isPondContested(targetPond)) return;
    const wasAtPond = state.atPond && state.activePond === targetPond;
    state.atPond = true;
    state.activePond = targetPond;
    state.steerTarget = null;
    steerPondTarget = null;
    if (!quiet && !wasAtPond) {
      hud.showToast("Resting by pond", 1.5, "./equipment/icons/weapon-rod-0.png");
    }
  }

  function leavePondForAction(blockCurrent = false) {
    if (blockCurrent && state.activePond) {
      leftPondBlock = state.activePond;
    }
    state.atPond = false;
    state.activePond = null;
    state.pondTarget = null;
  }

  const GATHER_META: Record<
    HarvestKind,
    {
      dur: number;
      icon: (node: HarvestNodeView) => string;
      col: string | ((node: HarvestNodeView) => string);
      liftPx: number;
      title: string | ((node: HarvestNodeView) => string);
    }
  > = {
    grass: {
      dur: 0.22,
      icon: () => "./equipment/icons/loot-dry-grass.png",
      col: "#f0c954",
      liftPx: 22,
      title: "Tap to gather Dry Grass",
    },
    herb: {
      dur: 0.24,
      icon: () => "./equipment/icons/loot-dry-grass.png",
      col: "#f0c954",
      liftPx: 22,
      title: "Tap to gather Dry Grass",
    },
    firewood: {
      dur: 0.26,
      icon: () => "./equipment/icons/loot-firewood.png",
      col: "#f5be58",
      liftPx: 24,
      title: "Tap to gather Firewood",
    },
    rock: {
      dur: 0.28,
      icon: () => LOOT["loot-stone"].icon,
      col: "#cfd8e3",
      liftPx: 18,
      title: "Tap to gather small Stones",
    },
    tree: {
      dur: 0,
      icon: () => "./equipment/icons/weapon-axe.png",
      col: "#ffd54a",
      liftPx: 34,
      title: "Tap to chop Tree",
    },
    hatchet: {
      dur: 0.28,
      icon: () => "./equipment/icons/weapon-hatchet.png",
      col: "#e8c474",
      liftPx: 22,
      title: "Tap to pull Woodcutter's Hatchet",
    },
    pickaxe: {
      dur: 0.28,
      icon: () => "./equipment/icons/weapon-pickaxe.png",
      col: "#d8c494",
      liftPx: 24,
      title: "Tap to pull Miner's Pickaxe",
    },
    ore_vein: {
      dur: 0,
      icon: node =>
        node.veinType === "gold"
          ? LOOT["loot-gold-ore"].icon
          : node.veinType === "bronze"
            ? LOOT["loot-bronze"].icon
            : LOOT["loot-iron-ore"].icon,
      col: node =>
        node.veinType === "gold"
          ? "#ffe055"
          : node.veinType === "bronze"
            ? "#e89854"
            : "#b8cde0",
      liftPx: 28,
      title: node =>
        node.veinType === "gold"
          ? "Tap to mine Gold Vein"
          : node.veinType === "bronze"
            ? "Tap to mine Bronze Vein"
            : "Tap to mine Iron Vein",
    },
    shrine: {
      dur: 0,
      icon: () => "./hud/gather-pray.png",
      col: "#ffe078",
      liftPx: 32,
      title: "Tap to pray at Altar",
    },
    fishing_rod: {
      dur: 0.26,
      icon: () => "./equipment/icons/weapon-rod-0.png",
      col: "#d4b474",
      liftPx: 24,
      title: "Tap to take Willow Fishing Rod",
    },
    fishing_spot: {
      dur: 0,
      icon: node => getFishingSpotPopupInfo(node).icon,
      col: node => getFishingSpotPopupInfo(node).col,
      liftPx: 20,
      title: node => getFishingSpotPopupInfo(node).title,
    },
  };

  let cachedNearbyGatherNodes: HarvestNodeView[] = [];
  let nextGatherScanAt = 0;
  let lastScanHadAxe = false;
  let lastScanHadPickaxe = false;
  let lastScanHadRod = false;

  function cancelGathering() {
    pendingGather = null;
    nextGatherScanAt = 0;
    hud.syncGatherPops([]);
  }

  function hasActiveHostileThreat(): boolean {
    if (hero.hp <= 0) return false;
    if (state.time - state.lastCombat < 1.35) return true;
    if (state.atCamp) return false;
    let hostile = false;
    spawner.forEachEnemyNearZ(hero.z, 175 * Math.SQRT2, en => {
      if (hostile || en.hp <= 0 || en.friendly || en.isTestDummy) return;
      const d = distTo(hero, en);
      const aggroTriggered = en.kind === "chicken" || en.kind === "speckled_hen" ? d <= 32 : d <= en.aggro;
      if (aggroTriggered || state.time < en.provokedUntil) {
        hostile = true;
      }
    });
    return hostile;
  }

  function gatherStandTarget(node: HarvestNodeView): { x: number; z: number; reach: number } {
    const side = hero.x <= node.x ? -1 : 1;
    if (node.kind === "tree") {
      return {
        x: Math.max(26, Math.min(worldMaxX - 26, node.x + side * 22)),
        z: clampPlayZ(node.z - 3, 26),
        reach: 16,
      };
    }
    if (node.kind === "ore_vein") {
      return {
        x: Math.max(26, Math.min(worldMaxX - 26, node.x + side * 20)),
        z: clampPlayZ(node.z - 4, 26),
        reach: 16,
      };
    }
    if (node.kind === "shrine") {
      return {
        x: Math.max(26, Math.min(worldMaxX - 26, node.x + side * 18)),
        z: clampPlayZ(node.z - 6, 26),
        reach: 16,
      };
    }
    if (node.kind === "fishing_spot") {
      // Walk to the nearest dry bank or wooden fishing dock point (or hover right beside the spot when wearing 2★–3★ flying wings!).
      const heroFlying = Boolean(hero.hp > 0 && hero.equipped.wings && (ITEMS[hero.equipped.wings]?.star ?? 0) >= 2);
      if (heroFlying) {
        const dx = hero.x - node.x;
        const dz = (hero.z - node.z) * Math.SQRT1_2;
        const len = Math.hypot(dx, dz) || 1;
        return {
          x: Math.max(26, Math.min(worldMaxX - 26, node.x + (dx / len) * 34)),
          z: clampPlayZ(node.z + (dz / len) * 34 * Math.SQRT2, 26),
          reach: 54,
        };
      }
      let bestX = node.x;
      let bestZ = node.z;
      let bestScore = Infinity;
      const radii = [32, 44, 56];
      for (let rIdx = 0; rIdx < radii.length; rIdx++) {
        const dist = radii[rIdx];
        for (let aIdx = 0; aIdx < 16; aIdx++) {
          const ang = (aIdx * Math.PI) / 8;
          const tx = Math.max(26, Math.min(worldMaxX - 26, node.x + Math.cos(ang) * dist));
          const tz = clampPlayZ(node.z + Math.sin(ang) * dist * Math.SQRT2, 26);
          if (isWaterBlockedAt(tx, tz)) continue;
          const dFromHero = Math.hypot(tx - hero.x, (tz - hero.z) * Math.SQRT1_2);
          const score = dFromHero + dist * 0.45;
          if (score < bestScore) {
            bestScore = score;
            bestX = tx;
            bestZ = tz;
          }
        }
      }
      if (bestScore < Infinity) {
        return { x: bestX, z: bestZ, reach: 44 };
      }
      return {
        x: Math.max(26, Math.min(worldMaxX - 26, node.x + side * 48)),
        z: clampPlayZ(node.z - 16, 26),
        reach: 64,
      };
    }
    return {
      x: Math.max(26, Math.min(worldMaxX - 26, node.x + side * 14)),
      z: clampPlayZ(node.z - 3, 26),
      reach: 14,
    };
  }

  function projectNodeToViewport(wx: number, wz: number, liftPx: number, lift3dPx = liftPx): { x: number; y: number } | null {
    if (!camera.orthoRight || !camera.orthoTop) return null;
    const vp = getCachedViewportRect();
    if (vp.width <= 0 || vp.height <= 0) return null;
    // Dev 3D camera: anchor the pop to the node's true 3D position (art-px height above its base).
    if (isDevPerspActive()) return projectArtPointToViewport(wx, lift3dPx, wz, vp.width, vp.height);
    const u = 0.5 + (wx - state.lastCamX) / (2 * camera.orthoRight);
    const dy = (wz - state.lastCamZ) * Math.SQRT1_2 + liftPx;
    const v = 0.5 - dy / (2 * camera.orthoTop);
    return { x: u * vp.width, y: v * vp.height };
  }

  hud.bindGatherPopTap((chunkId, localNodeIdx) => {
    if (state.paused || inventory.isOpen() || woodcutting.isOpen() || mining.isOpen() || fishing.isOpen() || prayer.isOpen() || hud.isRunOver() || !hero.hp) return;
    const node = getHarvestNode({ chunkId, localNodeIdx });
    if (!node) return;
    if (node.kind === "tree" && !playerHasAxe()) return;
    if (node.kind === "ore_vein" && !playerHasPickaxe()) return;
    if (node.kind === "fishing_spot" && !playerHasFishingRod()) return;
    if (node.kind === "shrine" && getActivePrayerBuffCount() >= PRAYER_BUFF_IDS.length) {
      sfx.play("ui_click", 0.45);
      hud.showToast(tm.gold("All 3 Shrine Blessings Active"), 1.6);
      return;
    }
    if (hasActiveHostileThreat()) {
      sfx.play("ui_click", 0.45);
      hud.showToast(STRINGS.gather.inCombat, 1.4);
      return;
    }
    camp.closeNonBusyPopups();
    cancelEatingFood(state);
    steerCampTarget = null;
    state.steerTarget = null;
    state.devTarget = null;
    state.campTarget = null;
    state.pendingSpecial = null;
    state.bowShot = null;
    state.pendingBowSpecial.hand = null;
    state.bowKite = null;
    pendingGather = {
      ref: node.ref,
      kind: node.kind,
      channelProgress: 0,
      channeling: false,
    };
    nextGatherScanAt = 0;
    sfx.play("ui_click", 0.65);
  });

  function completeHandGather(node: HarvestNodeView) {
    const after = depleteHarvestNode(node.ref, 1);
    nextGatherScanAt = 0;
    if (!after) return;
    hero.dir = face(node.x - hero.x, node.z - hero.z);
    if (node.kind === "grass" || node.kind === "herb") {
      const qty = 1 + (Math.random() < (node.kind === "herb" ? 0.55 : 0.35) ? 1 : 0);
      sfx.play("footstep", 1.1);
      sfx.play("equip_gear", 0.55);
      vfx.spawnBurst(
        node.x,
        node.z,
        new Color4(0.92, 0.78, 0.34, 1),
        12,
        12,
        new Color4(1.0, 0.93, 0.58, 1)
      );
      grantGatheredLoot("loot-dry-grass", qty);
      if (Math.random() < 0.24) grantGatheredLoot(rollBaitVariant("loot-bait-worm"), 1);
      else if (Math.random() < 0.14) grantGatheredLoot(rollBaitVariant("loot-bait-hopper"), 1);
      if (node.kind === "herb") {
        for (const hook of HERB_BONUS_HOOKS) {
          if (Math.random() < hook.chance) grantGatheredLoot(hook.id, 1);
        }
      }
      return;
    }
    if (node.kind === "firewood") {
      const qty = after.charges > 0 ? (Math.random() < 0.55 ? 2 : 1) : (Math.random() < 0.35 ? 2 : 1);
      sfx.play("hit_club", 0.55);
      sfx.play("equip_gear", 0.72);
      vfx.spawnBurst(
        node.x,
        node.z,
        new Color4(0.84, 0.62, 0.34, 1),
        14,
        13,
        new Color4(0.98, 0.86, 0.62, 1)
      );
      grantGatheredLoot("loot-firewood", qty);
      return;
    }
    if (node.kind === "rock") {
      const qty = 1 + (Math.random() < 0.4 ? 1 : 0);
      sfx.play("hit_club", 0.62);
      sfx.play("coin_pickup", 0.52);
      vfx.spawnBurst(
        node.x,
        node.z,
        new Color4(0.76, 0.79, 0.83, 1),
        15,
        14,
        new Color4(0.96, 0.95, 0.88, 1)
      );
      grantGatheredLoot("loot-stone", qty);
      if (Math.random() < 0.22) grantGatheredLoot(rollBaitVariant("loot-bait-worm"), 1);
      return;
    }
    if (node.kind === "hatchet") {
      const hadAxeBefore = playerHasAxe();
      sfx.play("hit_blade", 0.55);
      sfx.play("equip_gear", 0.85);
      vfx.spawnBurst(
        node.x,
        node.z,
        new Color4(0.86, 0.66, 0.36, 1),
        14,
        14,
        new Color4(0.96, 0.97, 1.0, 1)
      );
      const { added, spilled } = state.bag.addOrSpill("weapon-hatchet", 1, spawner.spillOverflowToGround);
      if (added > 0) {
        const msg = hadAxeBefore
          ? tm.gold("+1 Woodcutter's Hatchet")
          : `${tm.gold("Woodcutter's Hatchet")} ${tm.sep} ${tm.sp("Tree Chopping Unlocked")}`;
        hud.showToast(msg, 2.2, "./equipment/icons/weapon-hatchet.png");
        hud.updateBagLabel();
        hud.updateRunHud();
        if (inventory.isOpen()) inventory.refresh();
        requestSave(false);
      } else if (spilled > 0) {
        hud.showToast(STRINGS.run.bagFull(state.bag.length, inventory.getBagCapacity()), 1.8);
      }
      return;
    }
    if (node.kind === "pickaxe") {
      const hadPickBefore = playerHasPickaxe();
      sfx.play("mine_pick", 0.8);
      sfx.play("equip_gear", 0.85);
      vfx.spawnBurst(
        node.x,
        node.z,
        new Color4(0.84, 0.88, 0.94, 1),
        14,
        14,
        new Color4(1, 0.9, 0.56, 1)
      );
      const { added, spilled } = state.bag.addOrSpill("weapon-pickaxe", 1, spawner.spillOverflowToGround);
      if (added > 0) {
        const msg = hadPickBefore
          ? tm.gold("+1 Miner's Pickaxe")
          : `${tm.gold("Miner's Pickaxe")} ${tm.sep} ${tm.sp("Ore Mining Unlocked")}`;
        hud.showToast(msg, 2.2, "./equipment/icons/weapon-pickaxe.png");
        hud.updateBagLabel();
        hud.updateRunHud();
        if (inventory.isOpen()) inventory.refresh();
        requestSave(false);
      } else if (spilled > 0) {
        hud.showToast(STRINGS.run.bagFull(state.bag.length, inventory.getBagCapacity()), 1.8);
      }
      return;
    }
    if (node.kind === "fishing_rod") {
      const hadRodBefore = playerHasFishingRod();
      sfx.play("fish_cast", 0.72);
      sfx.play("equip_gear", 0.85);
      vfx.spawnBurst(
        node.x,
        node.z,
        new Color4(0.76, 0.88, 0.92, 1),
        14,
        14,
        new Color4(0.96, 0.9, 0.68, 1)
      );
      const { added, spilled } = state.bag.addOrSpill("weapon-rod-0", 1, spawner.spillOverflowToGround);
      if (added > 0) {
        const msg = hadRodBefore
          ? tm.gold("+1 Improvised Willow Rod")
          : `${tm.gold("Improvised Willow Rod")} ${tm.sep} ${tm.sp("Fishing Unlocked")}`;
        hud.showToast(msg, 2.3, "./equipment/icons/weapon-rod-0.png");
        hud.updateBagLabel();
        hud.updateRunHud();
        if (inventory.isOpen()) inventory.refresh();
        requestSave(false);
      } else if (spilled > 0) {
        hud.showToast(STRINGS.run.bagFull(state.bag.length, inventory.getBagCapacity()), 1.8);
      }
      return;
    }
  }

  hud.bindInteractiveSystems({
    inventory,
    camp,
    spawner,
    projectiles,
    onEnterDevMode: () => {},
  });

  const CROSSROAD_TOAST_STYLE: Record<BranchKind, { fmt: (v: string) => string; icon: string }> = {
    main: { fmt: tm.gold, icon: "./hud/stat-c-move.png" },
    safe: { fmt: tm.hp, icon: "./meadow/woodland/cf68a6a9-b59d-4559-a5da-219afad286e7.png" },
    elite: { fmt: tm.pwr, icon: "./hud/xr-skull.png" },
    mystery: { fmt: tm.grace, icon: "./hud/stat-c-rare.png" },
  };

  function formatCrossroadToast(lane: CrossroadLane, kind: BranchKind, label: string): { html: string; icon: string } {
    const meta = CROSSROAD_TOAST_STYLE[kind];
    const dirTxt = lane === "left" ? "◀ Left" : lane === "right" ? "Right ▶" : "▲ Straight";
    return {
      html: `${meta.fmt(dirTxt)} ${tm.sep} ${meta.fmt(label)}`,
      icon: meta.icon,
    };
  }

  function selectCrossroadLane(lane: CrossroadLane, announce = true) {
    if (isEditorMode) return;
    const curPlan = activeChunkPlans.get(state.currentChunkIndex);
    if (!curPlan?.crossroads) return;
    const opt = curPlan.crossroads.options.find(o => o.lane === lane);
    if (!opt) return;

    state.chosenCrossroadLane = opt.lane;
    state.chosenCrossroadChunk = curPlan.chunkIndex;
    setActiveCrossroadLaneForRoad(curPlan.chunkIndex, opt.lane);
    armLocationCue(opt.branchId, opt.revealTitle, opt.kind);

    const unchosenForkExits = curPlan.crossroads.options
      .filter(o => o.lane !== opt.lane)
      .map(o => o.targetX);

    const aheadIdx = curPlan.chunkIndex + 1;
    const curAhead = activeChunkPlans.get(aheadIdx);
    if (!curAhead || curAhead.branchId !== opt.branchId || curAhead.entryX !== opt.targetX) {
      if (pendingAheadEntityPlan?.chunkIndex === aheadIdx) {
        pendingAheadEntityPlan = null;
      }
      precomputedAheadCache = null;
      const nextAhead = generateChunkPlan({
        runSeed: state.runSeed,
        chunkIndex: aheadIdx,
        branchId: opt.branchId,
        branchKind: opt.kind,
        entryX: opt.targetX,
        unchosenForkExits,
        biomeOverride: devBiomeOverride,
      });
      activeChunkPlans.set(aheadIdx, nextAhead);
      if (unchosenForkExits.length) chunkUnchosenExits.set(aheadIdx, [...unchosenForkExits]);
      else chunkUnchosenExits.delete(aheadIdx);
      mountProceduralChunk(slotForChunk(aheadIdx), nextAhead, curPlan.forestShade, false, curPlan.biome);
      fire.sync(fires);
      spawner.spawnChunkEntities(nextAhead);
    }
    requestSave(false);
    if (announce) {
      const t = formatCrossroadToast(opt.lane, opt.kind, opt.label);
      hud.showToast(t.html, 1.5, t.icon);
    }
  }

  hud.bindCrossroadPick(lane => {
    selectCrossroadLane(lane, true);
  });

  hud.bindDevSeedReroll(() => {
    if (isEditorMode) return;
    hud.clearHordeStress();
    woodcutting.close();
    mining.close();
    prayer.close();
    cancelGathering();
    steerCampTarget = null;
    leftCampBlockFire = null;
    steerPondTarget = null;
    leftPondBlock = null;
    leavePondForAction(false);
    hud.setAutoRunPaused(false, true);
    camp.closeAllPopupsForce();
    resetHeroCombatTransientState(state);
    hud.hideLocationReveal();
    state.distanceMeters = 0;
    const nextSeed = nextDistinctRunSeed(state.runSeed);
    mountInitialProceduralRoad(nextSeed);
    hero.dir = "north";
    hero.action = "idle";
    hero.start = state.time;
    hero.next = state.time;
    void spawner.composeAllHumanSheets();
    hud.updateRunHud();
    hud.showToast(`Seed #${formatSeedHex(nextSeed)} ${tm.sep} ${tm.esc(state.currentBiomeLabel)}`, 2.0);
  });

  hud.bindDevBiomeStep(() => {
    const idx = DEV_BIOME_CYCLE.indexOf(devBiomeOverride);
    devBiomeOverride = DEV_BIOME_CYCLE[(idx + 1) % DEV_BIOME_CYCLE.length];
    const lbl = devBiomeOverride ? `Biome: ${BIOME_LABELS[devBiomeOverride]}` : "Biome: Auto";
    if (!isEditorMode) {
      hud.clearHordeStress();
      woodcutting.close();
      mining.close();
      prayer.close();
      cancelGathering();
      steerCampTarget = null;
      leftCampBlockFire = null;
      camp.closeAllPopupsForce();
      resetHeroCombatTransientState(state);
      hud.hideLocationReveal();
      mountInitialProceduralRoad(state.runSeed);
      hero.dir = "north";
      hero.action = "idle";
      hero.start = state.time;
      hero.next = state.time;
      void spawner.composeAllHumanSheets();
      hud.updateRunHud();
      hud.showToast(lbl, 1.8);
    }
    return lbl;
  });
  hud.setGold(state.gold);
  inventory.setLevel(state.level);
  inventory.setCanEquip(state.mode === "dev" || state.atCamp || !hasStartedCurrentBot);
  inventory.setCanTrade(state.mode === "dev");
  if (!bootSave) {
    recalcHeroCaps(state, false);
    hero.hp = hero.maxHp;
    state.ep = state.maxEp;
  }
  hud.updateBagLabel();
  hud.updateRunHud();

  function buildSavedChunkSpec(idx: number): SavedChunkSpec | undefined {
    const p = activeChunkPlans.get(idx);
    if (!p) return undefined;
    return {
      chunkIndex: p.chunkIndex,
      branchId: p.branchId,
      branchKind: p.branchKind,
      entryX: p.entryX,
      unchosenForkExits: chunkUnchosenExits.get(idx) ?? [],
    };
  }

  function flushActiveRunSaveNow(): boolean {
    if (isEditorMode || (!hasStartedCurrentBot && !botDirtyInLobby) || hero.hp <= 0 || hud.isRunOver()) return false;
    const curSpec = buildSavedChunkSpec(state.currentChunkIndex);
    if (!curSpec) return false;
    const payload = serializeActiveRun(state, {
      heroRow: rowFromZ(hero.z),
      chunkSpecs: {
        behind: buildSavedChunkSpec(state.currentChunkIndex - 1),
        current: curSpec,
        ahead: buildSavedChunkSpec(state.currentChunkIndex + 1),
      },
      markedUids: new Set<number>(inventory.getMarkedUids()),
      bagCapacity: inventory.getBagCapacity(),
      runStarted: hasStartedCurrentBot,
    });
    const ok = saveActiveRun(payload);
    if (ok) {
      bootSave = payload;
      lastAutoSaveAt = state.time;
    }
    return ok;
  }

  persistActiveRunImpl = (immediate = false) => {
    if (isEditorMode || hero.hp <= 0 || hud.isRunOver()) return;
    if (inMainMenu && !hasStartedCurrentBot) {
      botDirtyInLobby = true;
    }
    if (!hasStartedCurrentBot && !botDirtyInLobby) return;
    if (immediate) {
      if (pendingSaveTimer) {
        window.clearTimeout(pendingSaveTimer);
        pendingSaveTimer = 0;
      }
      flushActiveRunSaveNow();
      return;
    }
    if (pendingSaveTimer) return;
    pendingSaveTimer = window.setTimeout(() => {
      pendingSaveTimer = 0;
      flushActiveRunSaveNow();
    }, 260);
  };

  window.addEventListener("pagehide", () => flushActiveRunSaveNow());
  window.addEventListener("beforeunload", () => flushActiveRunSaveNow());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushActiveRunSaveNow();
  });

  // --- Seamless In-World Main Menu (Slice 9: zero loading screen transition) ---
  const mainMenuEl = document.querySelector<HTMLElement>("#main-menu")!;
  const mmSubEl = document.querySelector<HTMLElement>("#mm-sub")!;
  const mmConfirmEl = document.querySelector<HTMLElement>("#mm-confirm")!;
  const mmConfirmTxtEl = document.querySelector<HTMLElement>("#mm-confirm-txt")!;
  const mmConfirmCancelBtn = document.querySelector<HTMLButtonElement>("#mm-confirm-cancel")!;
  const mmConfirmYesBtn = document.querySelector<HTMLButtonElement>("#mm-confirm-yes")!;
  const mmSettingsPanelEl = document.querySelector<HTMLElement>("#mm-settings-panel")!;
  const mmSetAudioBtn = document.querySelector<HTMLButtonElement>("#mm-set-audio")!;
  const mmSetFogBtn = document.querySelector<HTMLButtonElement>("#mm-set-fog")!;
  const mmSetWeatherBtn = document.querySelector<HTMLButtonElement>("#mm-set-weather")!;
  const mmSetResBtn = document.querySelector<HTMLButtonElement>("#mm-set-res")!;
  const mmSetFullBtn = document.querySelector<HTMLButtonElement>("#mm-set-full")!;
  const mmSetModeBtn = document.querySelector<HTMLButtonElement>("#mm-set-mode")!;
  const mmSetGearBtn = document.querySelector<HTMLButtonElement>("#mm-set-gear")!;
  const mmSetHavenBtn = document.querySelector<HTMLButtonElement>("#mm-set-haven");
  const devHavenEdBtn = document.querySelector<HTMLButtonElement>("#dev-haven-ed");
  const mmPlayBtn = document.querySelector<HTMLButtonElement>("#mm-play-btn")!;
  const mmPlayVortexCanvas = document.querySelector<HTMLCanvasElement>("#mm-play-vortex");
  const mmPlayVortexCtx = mmPlayVortexCanvas?.getContext("2d") ?? null;
  const mmPlayVortexImg =
    mmPlayVortexCanvas && mmPlayVortexCtx
      ? mmPlayVortexCtx.createImageData(mmPlayVortexCanvas.width, mmPlayVortexCanvas.height)
      : null;
  let lastMmVortexMs = 0;
  function tickMainMenuVortex(nowMs: number) {
    if (mainMenuEl.hidden || !mmPlayVortexCanvas || !mmPlayVortexCtx || !mmPlayVortexImg) return;
    if (nowMs - lastMmVortexMs < 33) return;
    lastMmVortexMs = nowMs;
    const t = nowMs * 0.001;
    const pulse = 0.82 + 0.24 * Math.sin(t * 5.8);
    const w = mmPlayVortexCanvas.width;
    const h = mmPlayVortexCanvas.height;
    const d = mmPlayVortexImg.data;
    for (let y = 0; y < h; y++) {
      const py = (y + 0.5) / h - 0.5;
      for (let x = 0; x < w; x++) {
        const px = ((x + 0.5) / w - 0.5) * 1.15;
        const r = Math.hypot(px, py * 2.1);
        const ang = Math.atan2(py * 2.1, px);
        const spiral = 0.5 + 0.5 * Math.sin(ang * 3.0 - r * 16.0 + t * 4.8);
        const ring = Math.exp(-Math.pow((r - 0.28) * 7.5, 2.0));
        const core = Math.exp(-r * 4.2);
        const edgeFade = Math.max(0, Math.min(1, 1.0 - Math.max(Math.abs(px) * 1.85, Math.abs(py) * 2.15)));
        const cR = 0.76 + (1.0 - 0.76) * spiral;
        const cG = 0.14 + (0.20 - 0.14) * spiral;
        const cB = 0.96 + (0.56 - 0.96) * spiral;
        const wgt = (spiral * 0.48 + ring * 0.54) * pulse;
        const rVal = Math.min(1, (cR * wgt + 1.0 * core * 0.48) * (0.45 + 0.55 * edgeFade));
        const gVal = Math.min(1, (cG * wgt + 0.86 * core * 0.48) * (0.45 + 0.55 * edgeFade));
        const bVal = Math.min(1, (cB * wgt + 0.42 * core * 0.48) * (0.45 + 0.55 * edgeFade));
        const idx = (y * w + x) * 4;
        d[idx] = (rVal * 255) | 0;
        d[idx + 1] = (gVal * 255) | 0;
        d[idx + 2] = (bVal * 255) | 0;
        d[idx + 3] = Math.min(235, Math.round((0.35 + wgt * 0.55 + core * 0.35) * 255));
      }
    }
    mmPlayVortexCtx.putImageData(mmPlayVortexImg, 0, 0);
    for (let s = 0; s < 10; s++) {
      const life = (t * 0.58 + s * 0.173) % 1;
      const alpha = life < 0.25 ? life / 0.25 : 1 - (life - 0.25) / 0.75;
      if (alpha <= 0.06) continue;
      const sx = Math.round((((s * 0.103 + 0.06 + Math.sin(life * 5 + s) * 0.025) % 0.92) + 0.04) * w);
      const sy = Math.round((0.88 - life * 0.76) * h);
      mmPlayVortexCtx.fillStyle =
        s % 3 === 0
          ? `rgba(255,234,132,${(alpha * 0.95).toFixed(2)})`
          : `rgba(255,168,236,${(alpha * 0.9).toFixed(2)})`;
      mmPlayVortexCtx.fillRect(sx, sy, 2, 2);
    }
  }
  const mmPlayTitleEl = document.querySelector<HTMLElement>("#mm-play-title")!;
  const mmNewBtn = document.querySelector<HTMLButtonElement>("#mm-new-btn")!;
  const mmSettingsBtn = document.querySelector<HTMLButtonElement>("#mm-settings-btn")!;

  function syncMainMenuUI() {
    const hasSave = hasStartedCurrentBot && hero.hp > 0;
    viewport.classList.toggle("mm-new-bot", Boolean(inMainMenu && !hasSave && mmSettingsPanelEl.hidden && mmConfirmEl.hidden));
    mmPlayTitleEl.textContent = hasSave ? "CONTINUE" : "START RUN";
    mmSubEl.textContent = hasSave
      ? `${state.currentBiomeLabel.toUpperCase()} · ${state.grace} GRACE · ${state.gold}G`
      : "ENDLESS ROAD · PERMADEATH RPG";
    mmSettingsBtn.classList.toggle("active", !mmSettingsPanelEl.hidden);

    mmSetAudioBtn.textContent = hud.isMuted() ? "Audio: Off" : "Audio: On";
    mmSetFogBtn.textContent = hud.getFogLabel();
    mmSetWeatherBtn.textContent = weather.getButtonLabel().replace("Weather: ", "Wth: ");
    mmSetResBtn.disabled = resBtn.disabled;
    mmSetResBtn.textContent = resBtn.textContent;
    const fsOn = isStandaloneDisplayMode() || !!document.fullscreenElement || viewport.classList.contains("expanded");
    mmSetFullBtn.textContent = fsOn ? "Exit Full" : "Full screen";
    mmSetModeBtn.hidden = !DEV_SANDBOX_DEFAULT;
    mmSetModeBtn.textContent = state.mode === "dev" ? "Mode: Dev" : "Mode: Play";
    mmSetModeBtn.classList.toggle("active", state.mode === "dev");
    mmSetGearBtn.hidden = !(DEV_SANDBOX_DEFAULT && state.mode === "dev");
    const canOpenHavenEditor = import.meta.env.DEV && desktopPointer.matches;
    if (mmSetHavenBtn) mmSetHavenBtn.hidden = !canOpenHavenEditor;
    if (devHavenEdBtn) devHavenEdBtn.hidden = !(canOpenHavenEditor && state.mode === "dev");
    hud.syncHudOffset();
  }
  syncMainMenuUIRef = syncMainMenuUI;

  hud.bindSettingsMirror({
    onFog: syncMainMenuUI,
    onMute: syncMainMenuUI,
    onMode: () => {
      syncMainMenuUI();
      requestSave(false);
    },
    onStatSpent: () => {
      syncMainMenuUI();
      requestSave(false);
    },
  });

  function enterMainMenu(fromPermadeath = false) {
    if (isEditorMode) return;
    if (menuExitTimer) {
      window.clearTimeout(menuExitTimer);
      menuExitTimer = 0;
    }
    if (!fromPermadeath && hasStartedCurrentBot && hero.hp > 0) {
      flushActiveRunSaveNow();
    }
    woodcutting.close();
    mining.close();
    prayer.close();
    cancelGathering();
    camp.closeNonBusyPopups();
    inventory.close();
    hud.closeStatPopups();
    hud.hideMenuPop();
    hud.setPaused(false);
    mmConfirmEl.hidden = true;
    mmSettingsPanelEl.hidden = true;
    inMainMenu = true;
    state.steerTarget = null;
    state.campTarget = null;
    state.devTarget = null;
    if (!fromPermadeath && hasStartedCurrentBot && mountedDeadEndOrigin && state.currentChunkIndex <= 1) {
      mountedDeadEndOrigin = false;
      const c0EntryX = resolveMainTrunkBoundaryX(state.runSeed, 0);
      const oldBehind = activeChunkPlans.get(-1);
      const old0 = activeChunkPlans.get(0);
      if (oldBehind) {
        const contBehind = generateChunkPlan({
          runSeed: state.runSeed,
          chunkIndex: -1,
          entryX: c0EntryX,
          biomeOverride: devBiomeOverride,
          roadOriginDeadEnd: false,
        });
        activeChunkPlans.set(-1, contBehind);
        mountProceduralChunk(slotForChunk(-1), contBehind, 0, true, contBehind.biome);
      }
      if (old0) {
        const cont0 = generateChunkPlan({
          runSeed: state.runSeed,
          chunkIndex: 0,
          entryX: c0EntryX,
          biomeOverride: devBiomeOverride,
          roadOriginDeadEnd: false,
        });
        activeChunkPlans.set(0, cont0);
        const behindShade = activeChunkPlans.get(-1)?.forestShade ?? 0;
        const behindBiome = activeChunkPlans.get(-1)?.biome ?? cont0.biome;
        mountProceduralChunk(slotForChunk(0), cont0, behindShade, true, behindBiome);
        fire.sync(fires);
      }
      state.southClampRow = Math.min(3616, (activeChunkPlans.get(state.currentChunkIndex - 1)?.southRow ?? 5696) - 160);
    }
    menuOriginRow = !hasStartedCurrentBot
      ? 3352
      : state.atCamp && state.activeCampFire
        ? Math.min(rowFromZ(hero.z), state.activeCampFire.row)
        : rowFromZ(hero.z);
    hero.dir = "south";
    hero.action = "idle";
    hero.start = state.time;
    viewport.classList.add("in-main-menu");
    mainMenuEl.classList.add("mm-exit");
    mainMenuEl.hidden = false;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (inMainMenu) mainMenuEl.classList.remove("mm-exit");
      });
    });
    if (!hasStartedCurrentBot) {
      const havenFire = camp.findCampfireNear(hero.x, hero.z, 260);
      if (havenFire) camp.enterCampRest(true, havenFire);
    }
    stashUI.refresh();
    syncMainMenuUI();
  }

  function launchIntoRunFromMenu(fromWalkNorth = false) {
    if (!inMainMenu) return;
    if (!fromWalkNorth) inventory.close();
    stashUI.close();
    mmConfirmEl.hidden = true;
    mmSettingsPanelEl.hidden = true;
    inMainMenu = false;
    const wasStarted = hasStartedCurrentBot;
    hasStartedCurrentBot = true;
    botDirtyInLobby = false;
    if (!wasStarted) {
      state.lastRow = rowFromZ(hero.z);
    }
    viewport.classList.remove("in-main-menu", "mm-new-bot");
    mainMenuEl.classList.add("mm-exit");
    if (menuExitTimer) window.clearTimeout(menuExitTimer);
    menuExitTimer = window.setTimeout(() => {
      menuExitTimer = 0;
      if (!inMainMenu) mainMenuEl.hidden = true;
      mainMenuEl.classList.remove("mm-exit");
    }, viewport.classList.contains("landscape") ? 380 : 620);
    const starterBlock = state.activeCampFire ?? camp.findCampfireNear(hero.x, hero.z, 260) ?? camp.nearestCampfireDist().spot ?? null;
    const stayInStarterCamp =
      !fromWalkNorth &&
      !wasStarted &&
      Boolean(starterBlock && camp.isInsideCampZone(starterBlock, hero.x, hero.z, 18));
    if (stayInStarterCamp) {
      leftCampBlockFire = null;
      camp.enterCampRest(true, starterBlock!);
      leavePondForAction(true);
      state.steerTarget = null;
      state.campTarget = null;
      hero.dir = "north";
      hero.action = "idle";
      hero.start = state.time;
    } else if (!fromWalkNorth) {
      if (starterBlock) leftCampBlockFire = starterBlock;
      camp.leaveCampForAction();
      leavePondForAction(true);
      state.steerTarget = null;
      hero.dir = "north";
      hero.action = "idle";
      hero.start = state.time;
      if (state.mode === "dev" && !viewport.classList.contains("landscape")) {
        const curRow = rowFromZ(hero.z);
        const stepRow = curRow - 76;
        state.devTarget = { x: road(stepRow), z: depth(stepRow) };
      }
    } else if (state.atCamp) {
      if (starterBlock) leftCampBlockFire = starterBlock;
      camp.leaveCampForAction();
    }
    hud.syncHudOffset();
    hud.updateRunHud();
    requestSave(true);
  }

  mmPlayBtn.onclick = () => {
    sfx.play("ui_click");
    launchIntoRunFromMenu();
  };
  mmNewBtn.onclick = () => {
    sfx.play("ui_click");
    mmSettingsPanelEl.hidden = true;
    stashUI.close();
    inventory.close();
    const hasSave = hasStartedCurrentBot && hero.hp > 0;
    if (!hasSave && !botDirtyInLobby) {
      resetBotRun(false);
      hud.showToast("New Bot Ready", 1.4);
      return;
    }
    const stashCnt = stashUI.getCount();
    const headline = hasSave
      ? `Abandon Lv. ${state.level} Bot (${Math.floor(state.distanceMeters)}m)? Active run will be wiped.`
      : "Reset current Lobby Bot and roll a fresh Starter Haven?";
    mmConfirmTxtEl.innerHTML = `${headline}<small>${
      stashCnt > 0
        ? `Cross-Bot Heirloom Stash (${stashCnt}/${HEIRLOOM_STASH_CAPACITY}) stays safe.`
        : "Your Cross-Bot Heirloom Stash stays safe across Bots."
    }</small>`;
    mmConfirmEl.hidden = !mmConfirmEl.hidden;
  };
  mmConfirmCancelBtn.onclick = () => {
    sfx.play("ui_click");
    mmConfirmEl.hidden = true;
  };
  mmConfirmYesBtn.onclick = () => {
    sfx.play("ui_click");
    mmConfirmEl.hidden = true;
    wipeActiveRunSave();
    bootSave = null;
    resetBotRun(false);
    hud.showToast("New Bot Ready", 1.4);
  };
  const openHavenBuilder = () => {
    if (!import.meta.env.DEV || !desktopPointer.matches) return;
    sfx.play("ui_click");
    flushActiveRunSaveNow();
    location.search = "?editor=haven";
  };
  if (mmSetHavenBtn) mmSetHavenBtn.onclick = openHavenBuilder;
  if (devHavenEdBtn) devHavenEdBtn.onclick = openHavenBuilder;
  mmSettingsBtn.onclick = () => {
    sfx.play("ui_click");
    mmConfirmEl.hidden = true;
    stashUI.close();
    inventory.close();
    mmSettingsPanelEl.hidden = !mmSettingsPanelEl.hidden;
    syncMainMenuUI();
  };
  mmSetAudioBtn.onclick = () => {
    hud.toggleMute();
    syncMainMenuUI();
  };
  mmSetFogBtn.onclick = () => {
    hud.stepFogMode();
    syncMainMenuUI();
  };
  mmSetWeatherBtn.onclick = () => {
    weatherBtn.click();
    syncMainMenuUI();
  };
  document.getElementById("mm-cam-mode")!.onclick = () => document.getElementById("cam-mode")!.click();
  document.getElementById("mm-tuner")!.onclick = () => {
    mmSettingsPanelEl.hidden = true;
    syncMainMenuUI();
    document.getElementById("dev-persp")!.click();
  };
  mmSetResBtn.onclick = () => {
    resBtn.click();
    syncMainMenuUI();
  };
  mmSetFullBtn.onclick = () => {
    full.click();
    syncMainMenuUI();
  };
  mmSetModeBtn.onclick = () => {
    hud.setMode(state.mode === "play" ? "dev" : "play");
    syncMainMenuUI();
  };
  mmSetGearBtn.onclick = () => {
    document.querySelector<HTMLButtonElement>("#dev-gear")?.click();
    mmSettingsPanelEl.hidden = true;
    syncMainMenuUI();
  };

  let wasWellFed = hasBuff(state, "well_fed");

  function resetBotRun(startRunning = true) {
    if (pendingSaveTimer) {
      window.clearTimeout(pendingSaveTimer);
      pendingSaveTimer = 0;
    }
    wipeActiveRunSave();
    bootSave = null;
    hasStartedCurrentBot = startRunning;
    botDirtyInLobby = false;
    menuOriginRow = 3352;
    wasWellFed = false;
    state.pendingLocationCue = null;
    hud.hideLocationReveal();
    hud.hidePermadeathModal();
    hud.clearHordeStress();
    projectiles.clear();
    spawner.clearDrops();
    state.stretch = 1;
    state.distanceMeters = 0;
    state.lastRow = 3380;
    state.level = 1;
    state.xp = 0;
    state.grace = 0;
    state.kills = 0;
    state.unlockedAbilities.goldShots = false;
    state.unlockedAbilities.goldenPotion = false;
    state.unlockedAbilities.rescueStrike = false;
    state.seenTutorials.clear();
    hud.closeUnlockPopup();
    state.goldShotsOn = false;
    state.flaskPotencyLvl = 0;
    state.flaskCostLvl = 0;
    state.lanternLit = false;
    state.lanternBurnSec = 0;
    state.lanternRadiusLvl = 0;
    state.lanternEffLvl = 0;
    state.lanternWarnedNight = false;
    state.quiverArrows = 0;
    state.quiverArrowId = "ammo-arrow-0";
    state.quiverQuality = 1;
    state.tradingWithGoblin = false;
    woodcutting.close();
    mining.close();
    prayer.close();
    cancelGathering();
    steerCampTarget = null;
    leftCampBlockFire = null;
    steerPondTarget = null;
    leftPondBlock = null;
    leavePondForAction(false);
    hud.setAutoRunPaused(false, true);
    pendingFishingRespawns.clear();
    resetChunkHarvestNodes();
    inventory.clearMarkedForSale();
    camp.closeAllPopupsForce();
    inventory.close();
    inventory.setCanEquip(state.mode === "dev");
    inventory.setCanTrade(state.mode === "dev");
    inventory.restockShop();
    vfx.clearLevelUpVfx();
    vfx.clearGraceReviveVfx();
    resetHeroCombatTransientState(state);
    state.lastCombat = -99;
    state.shakeMag = 0;
    state.potionReadyAt = 0;
    state.w1ReadyAt = 0;
    state.w2ReadyAt = 0;
    clearAllBuffs(state);
    inventory.setBagCapacity(getEffectiveBagCapacity(hero.equipped));
    hud.setPaused(false);
    for (const k of Object.keys(hero.equipped) as (keyof EquippedMap)[]) delete hero.equipped[k];
    if (hero.equippedQualities) for (const k of Object.keys(hero.equippedQualities) as (keyof EquippedMap)[]) delete hero.equippedQualities[k];
    if (hero.equippedEnchants) {
      for (const k of Object.keys(hero.equippedEnchants) as (keyof EquippedMap)[]) delete hero.equippedEnchants[k];
    }
    state.bag.reset(STARTER_BAG);
    hud.setGold(25);
    state.unspentSP = 0;
    state.spPulseUntil = 0;
    state.allocatedStats = createEmptyAllocation();
    hud.closeStatPopups();
    inventory.setLevel(1);
    recalcHeroCaps(state, false);
    hero.hp = hero.maxHp;
    state.ep = state.maxEp;
    if (isEditorMode) {
      randomizeCampfires();
      spawner.spawnGoblinTrader(state.time);
      hero.x = road(3380);
      hero.z = depth(3380);
      spawner.respawnAllEnemies(1);
      spawner.spawnTestDummy();
    } else {
      // Clear any URL `?seed=` pin after death so every new Bot gets a fresh procedural road.
      if (location.search.includes("seed=")) {
        const cleanParams = new URLSearchParams(location.search);
        cleanParams.delete("seed");
        const qs = cleanParams.toString();
        history.replaceState(null, "", `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`);
      }
      mountInitialProceduralRoad(nextDistinctRunSeed(state.runSeed));
    }
    hero.dir = startRunning ? "north" : "south";
    hero.action = "idle";
    hero.start = state.time;
    hero.next = state.time;
    resetActorRuntimeState(state, hero);
    hud.updateBagLabel();
    hud.updateRunHud();
    inventory.refresh();
    stashUI.refresh();
    sfx.onNewRun();
    sfx.play("ui_click");
    void hero.sheet!.compose(hero.equipped, 0, hero.equippedEnchants);
    const havenFire = camp.findCampfireNear(hero.x, hero.z, 260);
    if (havenFire) camp.enterCampRest(true, havenFire);
    if (startRunning) {
      inMainMenu = false;
      viewport.classList.remove("in-main-menu", "mm-new-bot");
      mainMenuEl.hidden = true;
      hud.showToast(STRINGS.run.newBot);
      requestSave(true);
    }
    syncMainMenuUI();
  }
  hud.onNewBotClick(() => {
    resetBotRun(false);
    enterMainMenu(true);
    hud.showToast("Starter Camp · Prepare & Start Run", 1.8);
  });
  hud.onReturnToMainMenuClick(() => {
    if (hud.isRunOver() || hero.hp <= 0) {
      resetBotRun(false);
      enterMainMenu(true);
    } else {
      enterMainMenu(false);
    }
  });

  window.addEventListener("keydown", e => {
    if (e.key === "i" || e.key === "I" || e.key === "Tab") {
      e.preventDefault();
      sfx.play("ui_click");
      if (inMainMenu) {
        mmConfirmEl.hidden = true;
        mmSettingsPanelEl.hidden = true;
        stashUI.close();
        const canEquipMenu = !hasStartedCurrentBot || state.atCamp || state.mode === "dev";
        inventory.setCanEquip(canEquipMenu);
        inventory.setCanTrade(state.mode === "dev");
        inventory.toggle();
        syncMainMenuUI();
        return;
      }
      camp.closeNonBusyPopups();
      hud.closeStatPopups();
      hud.toggleBagWithContext();
    } else if (e.key === "p" || e.key === "P") {
      if (!inMainMenu && !inventory.isOpen() && !hud.isRunOver() && !hud.isUnlockPopupOpen()) {
        sfx.play("ui_click");
        state.unlockAutoPaused = false;
        hud.setPaused(!state.paused);
      }
    } else if (e.key === "Escape") {
      if (inMainMenu) {
        if (!mmConfirmEl.hidden) {
          mmConfirmEl.hidden = true;
          syncMainMenuUI();
          return;
        }
        if (!mmSettingsPanelEl.hidden) {
          mmSettingsPanelEl.hidden = true;
          syncMainMenuUI();
          return;
        }
        if (woodcutting.isOpen()) {
          woodcutting.close();
          return;
        }
        if (mining.isOpen()) {
          mining.close();
          return;
        }
        if (fishing.isOpen()) {
          fishing.close();
          return;
        }
        if (prayer.isOpen()) {
          prayer.close();
          return;
        }
        if (camp.handleEscapeKey()) {
          syncMainMenuUI();
          return;
        }
        if (inventory.isOpen()) {
          inventory.close();
          syncMainMenuUI();
          return;
        }
        return;
      }
      if (woodcutting.isOpen()) {
        woodcutting.close();
        return;
      }
      if (mining.isOpen()) {
        mining.close();
        return;
      }
      if (fishing.isOpen()) {
        fishing.close();
        return;
      }
      if (prayer.isOpen()) {
        prayer.close();
        return;
      }
      if (hud.handleEscapeKey()) return;
      if (camp.handleEscapeKey()) return;
      if (inventory.isOpen()) inventory.close();
    } else if (
      e.code === "Space" &&
      !inventory.isOpen() &&
      !woodcutting.isOpen() &&
      !mining.isOpen() &&
      !fishing.isOpen() &&
      !prayer.isOpen() &&
      !camp.isAnyPopupBlockingSpacebar() &&
      !state.paused &&
      !hud.isRunOver()
    ) {
      e.preventDefault();
      combat.triggerWeaponSpecial("w1");
    }
  });

  // Guardrail #2: Unified Canvas Gesture Router + Slice 3 Loot Pickup (`Both / Swipe / Tap`)
  // - short tap (< 16 px on pointerup) = container tap-pickup (in Both/Tap), else enemy target-lock or ground-steer
  // - drag (>= 12 px) = Loot Swipe sweep (in Both/Swipe), never steering the Bot or canceling Bow draw
  // - floating gather/woodcutting pop-ups handle single-tap walk-and-gather directly
  const TAP_SLOP_PX = 16;
  const SWIPE_SLOP_PX = 12;
  const TAP_LOOT_RADIUS_PX = 34;
  const SWIPE_LOOT_RADIUS_PX = 40;

  function pickTerrainPoint(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    const pick = scene.pick(clientX - rect.left, clientY - rect.top, m => terrains.includes(m as Mesh));
    return pick?.pickedPoint ? pick.pickedPoint.clone() : null;
  }

  function tryTapCollectLoot(clientX: number, clientY: number): boolean {
    if (state.lootPickupMode === "swipe") return false;
    return (
      spawner.collectDropsAtClient(
        clientX,
        clientY,
        getCachedViewportRect(),
        TAP_LOOT_RADIUS_PX,
        dropCallbacks
      ) > 0
    );
  }

  function handleCanvasLootSwipeSegment(x0: number, y0: number, x1: number, y1: number): boolean {
    if (state.lootPickupMode === "tap") return false;
    return (
      spawner.collectDropsAlongClientSegment(
        x0,
        y0,
        x1,
        y1,
        getCachedViewportRect(),
        SWIPE_LOOT_RADIUS_PX,
        dropCallbacks
      ) > 0
    );
  }

  const frameActiveEnemies: Actor[] = [];
  function pickEnemyBody(clientX: number, clientY: number) {
    const vp = getCachedViewportRect();
    const scale = getCreatureScaleInfo();
    let best: Actor | null = null, bestScore = Infinity;
    for (const en of frameActiveEnemies) {
      if (en.hp <= 0 || en.friendly) continue;
      const size = (en.visualScale ?? 1) * (en.kind !== "human" || scale.scope === "all" ? scale.scaleFactor : 1);
      const feet = projectArtPointToViewport(en.x, 0, en.z, vp.width, vp.height);
      const head = projectArtPointToViewport(en.x, en.spec.barY * Math.SQRT1_2 * size, en.z, vp.width, vp.height);
      if (!feet || !head) continue;
      const halfH = Math.max(2, (feet.y - head.y) / 2);
      const halfW = Math.max(2, halfH * (en.kind === "human" ? .55 : 1));
      const dx = Math.abs(clientX - vp.left - (head.x + feet.x) / 2);
      const dy = Math.abs(clientY - vp.top - (head.y + feet.y) / 2);
      if (dx > Math.max(22, halfW) || dy > Math.max(22, halfH)) continue;
      const score = dx <= halfW && dy <= halfH ? -vp.height - feet.y : Math.hypot(dx, dy);
      if (score < bestScore) { bestScore = score; best = en; }
    }
    return best;
  }
  function clearMoveTargets() {
    state.devTarget = state.steerTarget = state.campTarget = state.pondTarget = null;
    steerCampTarget = steerPondTarget = null;
    state.bowKite = null;
  }
  const saveUiDefaultBtn = document.querySelector<HTMLButtonElement>("#save-ui-default");
  const syncSaveUiDefaultBtn = () => {
    if (saveUiDefaultBtn) saveUiDefaultBtn.hidden = !import.meta.env.DEV;
  };
  let winDrag: WindowDragController | null = null;
  const phone = isEditorMode ? null : installPhoneControls(viewport, requestViewportFullscreen, () => {
    clearMoveTargets();
    resize();
    updateResButton();
    hud.syncAutoRunBtn();
    hud.syncHudOffset();
    winDrag?.sync();
    syncSaveUiDefaultBtn();
    inventory.syncMarkBarHost();
  });
  winDrag = isEditorMode ? null : installWindowDragging(viewport, () => viewport.classList.contains("landscape"));
  syncSaveUiDefaultBtn();
  if (saveUiDefaultBtn) {
    saveUiDefaultBtn.onclick = async () => {
      if (!winDrag) return;
      sfx.play("ui_click");
      const res = await winDrag.publishLandscapeDefaults({
        camPresets: getPublishableCamPresets(),
        renderPreset: getRenderPreset(),
      });
      hud.showToast(res.message, 3.0);
    };
  }
  let stickSteering = false;
  function handleCleanCanvasTap(clientX: number, clientY: number, fallbackPt: ReturnType<typeof pickTerrainPoint>) {
    if (state.paused || inventory.isOpen() || woodcutting.isOpen() || mining.isOpen() || fishing.isOpen() || prayer.isOpen() || hud.isRunOver() || !hero.hp) return;
    const p = pickTerrainPoint(clientX, clientY) ?? fallbackPt;
    let tappedEnemy = isDevPerspActive() ? pickEnemyBody(clientX, clientY) : null;
    if (!p && !tappedEnemy) return;

    const cScaleTap = getCreatureScaleInfo();
    let bestDist = 28 * Math.max(1, Math.min(2.2, cScaleTap.scaleFactor * 0.85));
    if (!isDevPerspActive() && p) spawner.forEachEnemyNearZ(p.z, 64, en => {
      if (en.hp <= 0 || en.friendly) return;
      const d = Math.hypot(en.x - p.x, (en.z - p.z) * Math.SQRT1_2);
      if (d < bestDist) {
        bestDist = d;
        tappedEnemy = en;
      }
    });

    if (phone?.analog && !tappedEnemy) return;
    cancelGathering();
    steerCampTarget = null;

    if (state.mode === "dev") {
      if (tappedEnemy) {
        if (state.eating) cancelEatingFood(state);
        state.priorityTarget = tappedEnemy;
        if (state.pendingSpecial) state.pendingSpecial.target = tappedEnemy;
        const bowNow = isBow(hero.equipped.weapon1) && getTotalArrowCount(state) > 0;
        const reachNow = bowNow
          ? getBowTiming(hero.equipped.weapon1).range
          : hasBasicAttackAoe(hero.equipped.weapon1)
            ? 28
            : 24;
        const curD = distTo(hero, tappedEnemy);
        if (!phone?.analog && curD > reachNow - 3) {
          const stopDist = Math.max(16, reachNow - 4);
          const dx = hero.x - tappedEnemy.x;
          const dzScr = (hero.z - tappedEnemy.z) * Math.SQRT1_2;
          const len = Math.hypot(dx, dzScr) || 1;
          state.devTarget = {
            x: Math.max(24, Math.min(worldMaxX - 24, tappedEnemy.x + (dx / len) * stopDist)),
            z: clampPlayZ(tappedEnemy.z + ((dzScr / len) * stopDist) * Math.SQRT2, 24),
          };
        } else {
          state.devTarget = null;
        }
        sfx.play("ui_click", 0.7);
        hud.showToast(STRINGS.combat.priorityTarget(tappedEnemy.name.replace(/\s+\d+$/, "")), 1.4);
      } else {
        state.priorityTarget = null;
        state.pendingSpecial = null;
        state.bowShot = null;
        state.pendingBowSpecial.hand = null;
        state.bowKite = null;
        state.devTarget = p;
      }
      return;
    }

    if (tappedEnemy) {
      if (state.eating) cancelEatingFood(state);
      if (state.atCamp) {
        leftCampBlockFire = state.activeCampFire ?? camp.nearestCampfireDist().spot ?? null;
        camp.leaveCampForAction();
      }
      if (state.atPond) {
        leavePondForAction(true);
      }
      state.priorityTarget = tappedEnemy;
      if (state.pendingSpecial) state.pendingSpecial.target = tappedEnemy;
      state.steerTarget = null;
      sfx.play("ui_click", 0.7);
      hud.showToast(STRINGS.combat.priorityTarget(tappedEnemy.name.replace(/\s+\d+$/, "")), 1.4);
      return;
    }

    if (!p || phone?.analog) return;
    if (state.eating) {
      if (state.eating.cancelTapAt > 0 && state.time - state.eating.cancelTapAt <= 2.4) {
        cancelEatingFood(state);
        sfx.play("ui_click", 0.65);
        hud.showToast("Stopped Eating", 1.2);
      } else {
        state.eating.cancelTapAt = state.time;
        sfx.play("ui_click", 0.45);
        hud.showToast("Eating… tap again to cancel & move", 1.5);
        return;
      }
    }

    if (state.atCamp) {
      // Allow walking freely anywhere (inside camp or straight onto the road); auto-run turns back on once outside camp radius.
      state.campTarget = p;
      return;
    }

    if (state.atPond) {
      state.pondTarget = p;
      return;
    }

    state.pendingSpecial = null;
    state.bowShot = null;
    state.pendingBowSpecial.hand = null;
    state.bowKite = null;

    if (!isEditorMode) {
      const curPlan = activeChunkPlans.get(state.currentChunkIndex);
      if (curPlan?.crossroads) {
        const tapRow = rowFromZ(p.z);
        if (tapRow <= curPlan.crossroads.entryRow + 60 && tapRow >= curPlan.northRow) {
          const currentLane =
            state.chosenCrossroadChunk === curPlan.chunkIndex
              ? state.chosenCrossroadLane
              : curPlan.crossroads.defaultLane;
          let nearestLane: CrossroadLane | null = null;
          let nearestDx = 110;
          for (let i = 0; i < curPlan.crossroads.options.length; i++) {
            const opt = curPlan.crossroads.options[i];
            const lx = curPlan.evalLaneX(opt.lane, tapRow);
            const dx = Math.abs(p.x - lx);
            if (dx < nearestDx) {
              nearestDx = dx;
              nearestLane = opt.lane;
            }
          }
          if (nearestLane && nearestLane !== currentLane) {
            selectCrossroadLane(nearestLane, true);
          }
        }
      }
    }

    state.steerTarget = p;
    const tappedCamp = camp.findCampfireNear(p.x, p.z, 148);
    const tappedPond = !tappedCamp ? findPondNear(p.x, p.z, 24) : null;
    const travelDist = Math.hypot(hero.x - p.x, (hero.z - p.z) * Math.SQRT1_2);
    if (tappedCamp) {
      leftCampBlockFire = null;
      steerCampTarget = tappedCamp;
      steerPondTarget = null;
      state.steerUntil = state.time + Math.max(inMainMenu ? 14 : 2.4, travelDist / 32 + 1.8);
    } else if (tappedPond) {
      leftPondBlock = null;
      steerPondTarget = tappedPond;
      state.steerUntil = state.time + Math.max(inMainMenu ? 14 : 2.8, travelDist / 28 + 2.2);
    } else if (state.autoRunPaused) {
      steerPondTarget = null;
      state.steerUntil = state.time + Math.max(4.0, travelDist / 28 + 2.0);
    } else {
      steerPondTarget = null;
      state.steerUntil = state.time + (inMainMenu ? 14 : 1.45);
    }
  }

  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (inMainMenu && (!mmSettingsPanelEl.hidden || !mmConfirmEl.hidden)) {
      mmSettingsPanelEl.hidden = true;
      mmConfirmEl.hidden = true;
      syncMainMenuUI();
      return;
    }
    if (woodcutting.isOpen()) {
      if (!woodcutting.isSwiping()) {
        sfx.play("ui_click", 0.55);
        woodcutting.close();
      }
      return;
    }
    if (mining.isOpen()) {
      sfx.play("ui_click", 0.55);
      mining.close();
      return;
    }
    if (fishing.isOpen()) {
      const fPhase = fishing.getPhase();
      if (fPhase === "bite") {
        fishing.triggerTapFromWorld();
        return;
      }
      if (fPhase === "reel") {
        const vpRect = viewport.getBoundingClientRect();
        if (Math.abs(e.clientX - (vpRect.left + vpRect.width * 0.5)) <= 165) {
          fishing.triggerTapFromWorld();
          return;
        }
        sfx.play("ui_click", 0.55);
        fishing.close();
        return;
      }
      if (fPhase === "cast") return;
      // Waiting on the pond: tapping ground cancels cast cleanly and falls through so the Bot walks away naturally.
      fishing.close();
    }
    if (prayer.isOpen()) {
      if (!prayer.isDrawing()) {
        sfx.play("ui_click", 0.55);
        prayer.close();
      }
      return;
    }
    if (hud.handleCanvasTapDismiss()) return;
    if (camp.handleCanvasTapDismiss()) {
      if (inMainMenu) syncMainMenuUI();
      return;
    }
    if (state.paused || inventory.isOpen() || hud.isRunOver() || !hero.hp) return;

    cachedVpRect = viewport.getBoundingClientRect();
    if (phone?.analog && (!phone.landscape || e.clientX < cachedVpRect.left + cachedVpRect.width * 0.52)) {
      phone.beginDynamic(e);
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const downPt = pickTerrainPoint(startX, startY);
      const onEnd = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        if (ev.type === "pointerup" && Math.hypot(ev.clientX - startX, ev.clientY - startY) < TAP_SLOP_PX) {
          if (state.lootPickupMode !== "swipe" && tryTapCollectLoot(ev.clientX, ev.clientY)) return;
          handleCleanCanvasTap(ev.clientX, ev.clientY, downPt);
        }
      };
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
      return;
    }
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    let prevX = startX;
    let prevY = startY;
    const downPt = pickTerrainPoint(startX, startY);
    let swiping = false;
    let collectedLoot = state.lootPickupMode === "both" && tryTapCollectLoot(startX, startY);

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const distPx = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!swiping && distPx >= SWIPE_SLOP_PX) {
        swiping = true;
      }
      if (swiping) {
        if (handleCanvasLootSwipeSegment(prevX, prevY, ev.clientX, ev.clientY)) {
          collectedLoot = true;
        }
        prevX = ev.clientX;
        prevY = ev.clientY;
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      const totalDist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (swiping || collectedLoot) return;
      if (totalDist < TAP_SLOP_PX && tryTapCollectLoot(ev.clientX, ev.clientY)) return;
      handleCleanCanvasTap(ev.clientX, ev.clientY, downPt);
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  });

  // Pre-warm initial scenery instances, campfire lights, actor poses, and GPU shaders before revealing gameplay.
  setLoadProgress(0.88, "Warming up shaders & lighting…");
  await new Promise(r => requestAnimationFrame(r));
  {
    const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const initCx =
      camera.orthoRight! >= worldCenterX
        ? worldCenterX
        : limit(hero.x, camera.orthoRight!, worldMaxX - camera.orthoRight!);
    const initCz = clampCameraZ(hero.z - 26 * menuCamBlend);
    state.lastCamX = initCx;
    state.lastCamZ = initCz;
    followCamera(initCx, initCz);
    trackSun(initCx, initCz);
    animateScenery(0, initCx, initCz, hero.x, hero.z);
    spawner.beginActorFrame();
    spawner.draw(hero, 0, state);
    spawner.draw(goblinTrader, 0, state);
    spawner.draw(traderMule, 0, state);
    for (const en of state.enemies) spawner.draw(en, 0, state);
    spawner.commitActorFrame(state);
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
    hud.updateRunHud();
    const releasePrewarm = vfx.prewarmVfx();
    await Promise.race([scene.whenReadyAsync(), new Promise(r => window.setTimeout(r, 4000))]);
    scene.render();
    await new Promise(r => requestAnimationFrame(r));
    scene.render();
    releasePrewarm();
  }
  setLoadProgress(1, "Ready!");
  await new Promise(r => window.setTimeout(r, 120));
  if (inMainMenu) {
    viewport.classList.add("in-main-menu");
    mainMenuEl.classList.remove("mm-exit");
    mainMenuEl.hidden = false;
    if (!hasStartedCurrentBot) {
      const havenFire = camp.findCampfireNear(hero.x, hero.z, 260);
      if (havenFire) camp.enterCampRest(true, havenFire);
    }
    syncMainMenuUI();
  }
  hideLoadingScreen();
  hud.syncHudOffset();
  hud.hideToastImmediate();

  let perfFrames = 0;
  let perfSim = 0;
  let perfScenery = 0;
  let perfHud = 0;
  let perfFire = 0;
  let perfFog = 0;
  let perfRender = 0;
  let perfTotal = 0;
  let perfMaxFrame = 0;

  const dropCallbacks = {
    addBagItem: (id: string, parcel?: ContainerParcel, meta?: Record<string, unknown>) => {
      const ok = inventory.addItem(id, parcel, meta);
      if (ok) requestSave(false);
      return ok;
    },
    getBagCapacity: () => inventory.getBagCapacity(),
    addGold: (delta: number) => {
      const bonus =
        delta > 0 && hasBuff(state, "prayer_fortune")
          ? Math.max(delta + 1, Math.round(delta * (1 + PRAYER_FORTUNE_XP_GOLD_MULT)))
          : delta;
      hud.setGold(state.gold + bonus);
      requestSave(false);
    },
    updateBagLabel: hud.updateBagLabel,
    showToast: hud.showToast,
    showLootToast: hud.showLootToast,
  };

  const activeNpcTelegraphs: { caster: Actor; cast: NpcSpecialCast }[] = [];
  const surroundInner = new Uint8Array(12);
  const surroundOuter = new Uint8Array(16);

  function moveHeroSmart(tx: number, tz: number, speed: number, stepDt: number): boolean {
    const canFly = Boolean(hero.hp > 0 && hero.equipped.wings && (ITEMS[hero.equipped.wings]?.star ?? 0) >= 2);
    if (canFly) return spawner.move(hero, tx, tz, speed, stepDt);
    const wp = steerWaypointAroundWater(hero.x, hero.z, tx, tz);
    return spawner.move(hero, wp.x, wp.z, speed, stepDt);
  }

  engine.runRenderLoop(() => {
    if (editingHud) { phone?.release(); return; }
    const t0 = performance.now();
    tickMainMenuVortex(t0);
    const rawDt = Math.min(desktopPointer.matches ? 0.15 : 0.07, engine.getDeltaTime() / 1000);
    const dt = state.paused ? 0 : rawDt;
    const worldActive = !state.paused;
    const worldDt = worldActive ? rawDt : 0;
    const runAutoActive = !state.paused && !inMainMenu;
    const runAutoDt = runAutoActive ? rawDt : 0;
    state.time += dt;
    const time = state.time;
    if (!state.paused && inMainMenu && dt > 0) {
      // Preserve long buffs (e.g. Shrine Blessings, Well Fed) and skill cooldowns in Lobby, while letting meal Food Regen tick.
      for (const b of state.buffs.values()) {
        if (b.id !== "food_regen") b.until += dt;
      }
      if (state.potionReadyAt > 0) state.potionReadyAt += dt;
      if (state.w1ReadyAt > 0) state.w1ReadyAt += dt;
      if (state.w2ReadyAt > 0) state.w2ReadyAt += dt;
    }
    const targetCamBlend = inMainMenu ? 1 : 0;
    if (Math.abs(menuCamBlend - targetCamBlend) > 0.002) {
      menuCamBlend += (targetCamBlend - menuCamBlend) * (1 - Math.exp(-8.5 * rawDt));
    } else {
      menuCamBlend = targetCamBlend;
    }
    if (runAutoActive && hasStartedCurrentBot && hero.hp > 0 && !hud.isRunOver() && time - lastAutoSaveAt >= 10) {
      flushActiveRunSaveNow();
    }

    tickProceduralGroundPainter();

    if (!isEditorMode) {
      let didHeavyChunkWork = false;
      if (pendingAheadEntityPlan) {
        const pending = pendingAheadEntityPlan;
        pendingAheadEntityPlan = null;
        if (activeChunkPlans.get(pending.chunkIndex) === pending) {
          spawner.spawnChunkEntities(pending);
          didHeavyChunkWork = true;
        }
      }

      const curPlan = activeChunkPlans.get(state.currentChunkIndex);
      const curHeroRow = rowFromZ(hero.z);
      if (curPlan && curHeroRow <= curPlan.northRow) {
        didHeavyChunkWork = true;
        const oldBehindIdx = state.currentChunkIndex - 1;
        state.currentChunkIndex += 1;
        state.stretch = 1 + Math.floor(state.currentChunkIndex / 3);
        activeChunkPlans.delete(oldBehindIdx);
        chunkUnchosenExits.delete(oldBehindIdx);

        const newBehind = curPlan;
        let newCur = activeChunkPlans.get(state.currentChunkIndex);
        if (!newCur) {
          newCur = generateChunkPlan({
            runSeed: state.runSeed,
            chunkIndex: state.currentChunkIndex,
            entryX: newBehind.exitX,
            biomeOverride: devBiomeOverride,
          });
          activeChunkPlans.set(state.currentChunkIndex, newCur);
          mountProceduralChunk(slotForChunk(state.currentChunkIndex), newCur, newBehind.forestShade, true, newBehind.biome);
          spawner.spawnChunkEntities(newCur);
        }

        state.currentBiomeLabel = newCur.biomeLabel;
        state.currentBranchId = newCur.branchId;
        state.currentBranchKind = newCur.branchKind;
        state.currentBranchLabel = newCur.branchLabel;
        const nextDefaultLane: CrossroadLane = newCur.crossroads ? newCur.crossroads.defaultLane : "main";
        state.chosenCrossroadLane = nextDefaultLane;
        state.chosenCrossroadChunk = newCur.crossroads ? newCur.chunkIndex : -1;
        setActiveCrossroadLaneForRoad(
          newCur.crossroads ? newCur.chunkIndex : -1,
          nextDefaultLane
        );
        state.southClampRow = Math.min(3616, newBehind.southRow - 160);

        spawner.evictEntitiesSouthOf(newBehind.southRow);
        spawner.recycleTraderIfFarSouth();

        const newAheadIdx = state.currentChunkIndex + 1;
        const defaultOpt = newCur.crossroads
          ? (newCur.crossroads.options.find(o => o.lane === nextDefaultLane) ?? newCur.crossroads.options[0])
          : null;
        const unchosenForkExits = newCur.crossroads && defaultOpt
          ? newCur.crossroads.options.filter(o => o.lane !== defaultOpt.lane).map(o => o.targetX)
          : [];
        const aheadBranchId = defaultOpt ? defaultOpt.branchId : "main";
        const aheadBranchKind: BranchKind = defaultOpt ? defaultOpt.kind : "main";
        const aheadEntryX = defaultOpt ? defaultOpt.targetX : newCur.exitX;
        const wantedKey = makeAheadPlanKey(
          state.runSeed,
          newAheadIdx,
          aheadBranchId,
          aheadBranchKind,
          aheadEntryX,
          unchosenForkExits,
          devBiomeOverride
        );
        let newAhead: ChunkPlan;
        if (precomputedAheadCache && precomputedAheadCache.key === wantedKey) {
          newAhead = precomputedAheadCache.plan;
          precomputedAheadCache = null;
        } else {
          newAhead = generateChunkPlan({
            runSeed: state.runSeed,
            chunkIndex: newAheadIdx,
            branchId: aheadBranchId,
            branchKind: aheadBranchKind,
            entryX: aheadEntryX,
            unchosenForkExits,
            biomeOverride: devBiomeOverride,
          });
        }
        activeChunkPlans.set(newAheadIdx, newAhead);
        if (unchosenForkExits.length) chunkUnchosenExits.set(newAheadIdx, [...unchosenForkExits]);
        else chunkUnchosenExits.delete(newAheadIdx);
        mountProceduralChunk(slotForChunk(newAheadIdx), newAhead, newCur.forestShade, false, newCur.biome);
        fire.sync(fires);
        pendingAheadEntityPlan = newAhead;
        requestSave(false);

        if (newCur.weirdEvent) {
          const meta = CROSSROAD_TOAST_STYLE.mystery;
          hud.showToast(meta.fmt(newCur.weirdEvent.title), 2.0, meta.icon);
        } else if (newCur.branchKind !== "main") {
          const meta = CROSSROAD_TOAST_STYLE[newCur.branchKind];
          hud.showToast(meta.fmt(newCur.branchLabel), 1.65, meta.icon);
        }
      } else if (!didHeavyChunkWork && curPlan && curHeroRow <= curPlan.southRow - 640 && !isProceduralStreamerBusy()) {
        // Quiet mid-chunk lookahead: pre-generate the next-ahead ChunkPlan on an idle frame (~10s before border crossing).
        const aheadPlan = activeChunkPlans.get(state.currentChunkIndex + 1);
        if (aheadPlan) {
          const nextNextIdx = state.currentChunkIndex + 2;
          const nextDefaultLane: CrossroadLane = aheadPlan.crossroads ? aheadPlan.crossroads.defaultLane : "main";
          const defaultOpt = aheadPlan.crossroads
            ? (aheadPlan.crossroads.options.find(o => o.lane === nextDefaultLane) ?? aheadPlan.crossroads.options[0])
            : null;
          const unchosenForkExits = aheadPlan.crossroads && defaultOpt
            ? aheadPlan.crossroads.options.filter(o => o.lane !== defaultOpt.lane).map(o => o.targetX)
            : [];
          const aheadBranchId = defaultOpt ? defaultOpt.branchId : "main";
          const aheadBranchKind: BranchKind = defaultOpt ? defaultOpt.kind : "main";
          const aheadEntryX = defaultOpt ? defaultOpt.targetX : aheadPlan.exitX;
          const wantedKey = makeAheadPlanKey(
            state.runSeed,
            nextNextIdx,
            aheadBranchId,
            aheadBranchKind,
            aheadEntryX,
            unchosenForkExits,
            devBiomeOverride
          );
          if (precomputedAheadCache?.key !== wantedKey) {
            precomputedAheadCache = {
              key: wantedKey,
              plan: generateChunkPlan({
                runSeed: state.runSeed,
                chunkIndex: nextNextIdx,
                branchId: aheadBranchId,
                branchKind: aheadBranchKind,
                entryX: aheadEntryX,
                unchosenForkExits,
                biomeOverride: devBiomeOverride,
              }),
            };
          }
        }
      }

      // Silent Z-coordinate rebase every ~20,000 units (exact multiple of BUCKET_Z = 512, zero visual jump).
      if (hero.z >= 20000 && !woodcutting.isOpen() && !mining.isOpen() && !fishing.isOpen() && !prayer.isOpen()) {
        const shiftZ = -Math.floor((hero.z - 6656) / 512) * 512;
        if (shiftZ !== 0) {
          rebaseWorldZ(shiftZ);
          fire.sync(fires);
          spawner.rebaseZ(shiftZ);
          projectiles.rebaseZ(shiftZ);
          vfx.rebaseZ(shiftZ);
          weather.rebaseZ(shiftZ);
          state.lastCamZ += shiftZ;
          if (state.steerTarget) state.steerTarget.z += shiftZ;
          if (state.campTarget) state.campTarget.z += shiftZ;
          if (state.devTarget) state.devTarget.z += shiftZ;
          if (state.bowKite) state.bowKite.z += shiftZ;
          if (state.eating) state.eating.startZ += shiftZ;
          nextGatherScanAt = 0;
        }
      }
    }

    const heroBowArmed = isBow(hero.equipped.weapon1) && getTotalArrowCount(state) > 0;
    const heroRange = heroBowArmed
      ? getBowTiming(hero.equipped.weapon1).range
      : hasBasicAttackAoe(hero.equipped.weapon1)
        ? 28
        : 24;
    const engageRange = Math.max(108, heroRange + 15);

    if (state.priorityTarget && state.priorityTarget.hp <= 0) state.priorityTarget = null;
    if (state.pendingSpecial && (state.pendingSpecial.target.hp <= 0 || hero.hp <= 0)) {
      state.pendingSpecial = null;
    }
    if (state.pendingSpecial && !handAbility(state, state.pendingSpecial.hand)) state.pendingSpecial = null;
    if (worldActive && worldDt > 0) {
      combat.tickBowShot();
      projectiles.tick(worldDt);
      hud.tickHordeStress(worldDt);
      if (hud.isHordeStressActive() && hero.hp > 0 && hero.hp < hero.maxHp * 0.35) {
        hero.hp = Math.round(hero.maxHp * 0.65);
        state.ep = Math.max(state.ep, Math.round(state.maxEp * 0.6));
      }
    }

    let heroThreatNearby = false;
    if (hero.hp > 0 && !state.atCamp && !inMainMenu) {
      if (state.pendingSpecial || (state.priorityTarget && distTo(hero, state.priorityTarget) <= 180)) {
        heroThreatNearby = true;
      } else {
        spawner.forEachEnemyNearZ(hero.z, Math.max(engageRange, 160) * Math.SQRT2 + 32, en => {
          if (heroThreatNearby || en.hp <= 0 || en.isTestDummy) return;
          const d = distTo(hero, en);
          if (d <= engageRange || d <= en.aggro) {
            heroThreatNearby = true;
          }
        });
      }
    }
    const liveStats = getLiveHeroStats(state);
    const heroSlowMult = time < hero.slowUntil ? hero.slowFactor : 1;
    const heroStunned = hero.hp > 0 && time < hero.stunUntil;
    if (
      state.parryQte &&
      (time >= state.parryQte.until ||
        hero.hp <= 0 ||
        (state.parryQte.target && (state.parryQte.target.hp <= 0 || state.parryQte.target.friendly)))
    ) {
      state.parryQte = null;
    }
    const heroSprintSpeed = liveStats.moveSpeed * heroSlowMult;
    const heroJogSpeed = heroSprintSpeed * 0.6;
    hero.sprinting = heroThreatNearby && !heroStunned;
    let heroSpeed = hero.sprinting ? heroSprintSpeed : heroJogSpeed;
    hero.animScale = hero.sprinting
      ? Math.min(1.45, heroSprintSpeed / 92)
      : Math.min(1.15, (heroJogSpeed / 92) * 1.25);

    const moveStartX = hero.x;
    const moveStartZ = hero.z;
    let heroRunning = false;
    let combatTarget = null as Actor | null;

    const invOpen = inventory.isOpen();
    if (phone?.analog) {
      const blocked = !worldActive || invOpen || !hero.hp || heroStunned || camp.isAnyPopupBlockingSpacebar()
        || !mmSettingsPanelEl.hidden || !mmConfirmEl.hidden || woodcutting.isOpen() || mining.isOpen()
        || fishing.isOpen() || prayer.isOpen() || stashUI.isOpen() || !document.getElementById("menu-pop")!.hidden
        || !document.getElementById("stats-sheet")!.hidden;
      if (blocked) phone.release();
      const force = Math.hypot(phone.x, phone.y);
      if (force > 0) {
        if (!stickSteering) { clearMoveTargets(); state.pendingSpecial = null; cancelGathering(); if (state.eating) cancelEatingFood(state); }
        const yaw = cameraGroundHeading(), c = Math.cos(yaw), s = Math.sin(yaw);
        const dx = (phone.x*c + phone.y*s)/force, dz = (phone.y*c - phone.x*s)/force;
        const target = { x: Math.max(24, Math.min(worldMaxX - 24, hero.x + dx*48)), z: clampPlayZ(hero.z + dz*48*Math.SQRT2, 24) };
        if (state.atCamp) state.campTarget = target;
        else if (state.atPond) state.pondTarget = target;
        else if (state.mode === "dev") state.devTarget = target;
        else { state.steerTarget = target; state.steerUntil = time + 1; }
        heroSpeed *= force;
      } else if (stickSteering) clearMoveTargets();
      stickSteering = force > 0;
    } else stickSteering = false;
    if (!invOpen) state.tradingWithGoblin = false;
    const hasAxeNow = playerHasAxe();
    const hasPickaxeNow = playerHasPickaxe();
    const hasRodNow = playerHasFishingRod();
    if (!hasAxeNow) {
      if (woodcutting.isOpen()) woodcutting.close();
      if (pendingGather?.kind === "tree") cancelGathering();
    }
    if (!hasPickaxeNow) {
      if (mining.isOpen()) mining.close();
      if (pendingGather?.kind === "ore_vein") cancelGathering();
    }
    if (!hasRodNow) {
      if (fishing.isOpen()) fishing.close();
      if (pendingGather?.kind === "fishing_spot") cancelGathering();
    }
    if (invOpen || camp.isAnyPopupBlockingSpacebar()) {
      if (woodcutting.isOpen()) woodcutting.close();
      if (mining.isOpen()) mining.close();
      if (fishing.isOpen()) fishing.close();
      if (prayer.isOpen()) prayer.close();
      if (pendingGather) cancelGathering();
    }
    const hostileThreat = runAutoActive && hero.hp > 0 ? hasActiveHostileThreat() : false;
    if (worldActive && worldDt > 0) {
      if (hostileThreat) {
        if (woodcutting.isOpen()) woodcutting.close();
        if (mining.isOpen()) mining.close();
        if (fishing.isOpen()) fishing.close();
        if (prayer.isOpen()) {
          prayer.close();
          hud.showToast("Prayer interrupted!", 1.4);
        }
        if (pendingGather) cancelGathering();
      }
      woodcutting.tick(worldDt);
      mining.tick(worldDt);
      fishing.tick(worldDt);
      tickFishingSpotRespawns();
      prayer.tick(worldDt);
    }
    camp.tickCampAndCooking(worldDt, hud.isRunOver(), inMainMenu);

    // Advance active single-tap walk-and-gather / tree woodcutting / ore mining / fishing / altar prayer before standard auto-run movement.
    let gatheringHandledMove = false;
    if (hero.hp > 0 && worldActive && !heroStunned) {
      if (woodcutting.isOpen() || mining.isOpen() || fishing.isOpen() || prayer.isOpen()) {
        gatheringHandledMove = true;
        heroRunning = false;
      } else if (pendingGather) {
        const node = getHarvestNode(pendingGather.ref);
        if (!node) {
          pendingGather = null;
        } else {
          gatheringHandledMove = true;
          const stand = gatherStandTarget(node);
          let arrived = pendingGather.channeling || distTo(hero, stand) <= stand.reach;
          if (!arrived) {
            heroRunning = moveHeroSmart(stand.x, stand.z, heroSpeed, dt);
            if (!heroRunning) arrived = true;
          }
          if (arrived) {
            hero.dir = face(node.x - hero.x, node.z - hero.z);
            if (node.kind === "tree") {
              pendingGather = null;
              cancelEatingFood(state);
              sfx.play("ui_click", 0.78);
              woodcutting.openForTree(node, hero.x);
            } else if (node.kind === "ore_vein") {
              pendingGather = null;
              cancelEatingFood(state);
              sfx.play("ui_click", 0.78);
              mining.openForVein(node);
            } else if (node.kind === "fishing_spot") {
              pendingGather = null;
              heroRunning = false;
              cancelEatingFood(state);
              camp.closeNonBusyPopups();
              const nearPond = findPondNear(node.x, node.z, 54) ?? findPondNear(hero.x, hero.z, 36);
              if (nearPond && state.mode === "play") {
                leftPondBlock = null;
                enterPondRest(true, nearPond);
              }
              sfx.play("ui_click", 0.65);
              fishing.openForSpot(node);
            } else if (node.kind === "shrine") {
              pendingGather = null;
              heroRunning = false;
              cancelEatingFood(state);
              const activeCount = getActivePrayerBuffCount();
              if (activeCount >= PRAYER_BUFF_IDS.length) {
                sfx.play("ui_click", 0.45);
                hud.showToast(tm.gold("All 3 Shrine Blessings Active"), 1.6);
              } else {
                sfx.play("ui_click", 0.65);
                prayer.openForAltar(node, activeCount);
              }
            } else {
              if (!pendingGather.channeling) {
                pendingGather.channeling = true;
                hero.action = "attack1";
                hero.start = state.time;
              }
              const dur = Math.max(0.16, GATHER_META[node.kind].dur);
              pendingGather.channelProgress += dt / dur;
              if (pendingGather.channelProgress >= 1) {
                pendingGather = null;
                completeHandGather(node);
              }
            }
          }
        }
      }
      // Keep Camp Rest radius boundary active even while walking to a nearby gather/chop spot.
      if (gatheringHandledMove && state.atCamp) {
        const fireAnchor = state.activeCampFire ?? camp.nearestCampfireDist().spot;
        if (!fireAnchor || !camp.isInsideCampZone(fireAnchor, hero.x, hero.z, 4)) {
          leftCampBlockFire = fireAnchor ?? null;
          camp.leaveCampForAction();
          hud.showToast(STRINGS.camp.leftCamp, 1.4);
        }
      }
    }

    if (leftCampBlockFire && !camp.isInsideCampZone(leftCampBlockFire, hero.x, hero.z, 10)) {
      leftCampBlockFire = null;
    }
    if (leftPondBlock && !isInsidePondRestZone(leftPondBlock, hero.x, hero.z, 18)) {
      leftPondBlock = null;
    }
    if (state.atPond && (state.mode === "dev" || hostileThreat || isPondContested(state.activePond))) {
      leavePondForAction(false);
    }

    state.bowKiteHold = false;
    if (hero.hp > 0 && worldActive && !gatheringHandledMove && !heroStunned) {
      if (
        !stickSteering && state.mode !== "dev" &&
        !state.atCamp &&
        !state.pendingSpecial &&
        !state.steerTarget &&
        heroBowArmed &&
        state.bowShot &&
        state.bowShot.phase === "aim" &&
        !state.bowShot.special &&
        !state.bowKite &&
        state.bowKiteShot !== state.bowShotCount &&
        combat.nearestBowThreat(80)
      ) {
        state.priorityTarget = state.bowShot.target;
        state.bowShot = null;
      }
      if (state.eating) {
        heroRunning = false;
      } else if (state.atCamp) {
        const fireAnchor = state.activeCampFire ?? camp.nearestCampfireDist().spot;
        if (camp.isCanMoveAtCamp(invOpen) && state.campTarget) {
          heroRunning = moveHeroSmart(state.campTarget.x, state.campTarget.z, heroSpeed, dt);
          if (!heroRunning) state.campTarget = null;
        }
        if (!fireAnchor || !camp.isInsideCampZone(fireAnchor, hero.x, hero.z, 4)) {
          const carriedDest = (inMainMenu || state.autoRunPaused) && !stickSteering ? state.campTarget : null;
          leftCampBlockFire = fireAnchor ?? null;
          camp.leaveCampForAction();
          if (carriedDest && distTo(hero, carriedDest) > 6) {
            state.steerTarget = carriedDest;
            state.steerUntil = time + 14;
          } else if (!inMainMenu) {
            hud.showToast(STRINGS.camp.leftCamp, 1.4);
          }
        }
      } else if (state.atPond) {
        if (state.pondTarget) {
          heroRunning = moveHeroSmart(state.pondTarget.x, state.pondTarget.z, heroSpeed, dt);
          if (!heroRunning) state.pondTarget = null;
        }
        const pondAnchor = state.activePond;
        if (!pondAnchor || !isInsidePondRestZone(pondAnchor, hero.x, hero.z, 10)) {
          const carriedDest = (inMainMenu || state.autoRunPaused) && !stickSteering ? state.pondTarget : null;
          leavePondForAction(true);
          if (carriedDest && distTo(hero, carriedDest) > 6) {
            state.steerTarget = carriedDest;
            state.steerUntil = time + 14;
          } else if (!inMainMenu && !state.autoRunPaused) {
            hud.showToast("Back on the road", 1.3);
          }
        }
      } else if (camp.hasCampUiHold(invOpen)) {
        heroRunning = false;
      } else if (!stickSteering && state.bowShot && state.bowShot.phase !== "recover" && !(state.mode === "dev" && state.devTarget !== null)) {
        combatTarget = state.bowShot.target;
        const reach = combat.bowShotRange(state.bowShot);
        heroRunning =
          distTo(hero, state.bowShot.target) > reach
            ? spawner.move(hero, state.bowShot.target.x, state.bowShot.target.z, heroSpeed * 0.6, dt)
            : false;
        if (heroRunning) hero.dir = face(state.bowShot.target.x - hero.x, state.bowShot.target.z - hero.z);
      } else if (state.pendingSpecial && (!stickSteering || distTo(hero, state.pendingSpecial.target) <= (handAbility(state, state.pendingSpecial.hand)?.range ?? 0))) {
        const pAb = handAbility(state, state.pendingSpecial.hand);
        if (!pAb) {
          state.pendingSpecial = null;
        } else {
          combatTarget = state.pendingSpecial.target;
          const d = distTo(hero, state.pendingSpecial.target);
          if (d <= pAb.range) {
            combat.triggerWeaponSpecial(state.pendingSpecial.hand);
          } else {
            heroRunning = moveHeroSmart(state.pendingSpecial.target.x, state.pendingSpecial.target.z, heroSpeed, dt);
          }
        }
      } else if (state.mode === "dev") {
        heroRunning = Boolean(state.devTarget && spawner.move(hero, state.devTarget.x, state.devTarget.z, heroSpeed, dt));
        if (!heroRunning) state.devTarget = null;
      } else {
        if (state.steerTarget) {
          const targetFire =
            steerCampTarget ??
            camp.findCampfireNear(state.steerTarget.x, state.steerTarget.z, 148) ??
            camp.findCampfireNear(hero.x, hero.z, 148);
          if (
            targetFire &&
            targetFire !== leftCampBlockFire &&
            !camp.isCampContested(targetFire) &&
            camp.isInsideCampZone(targetFire, hero.x, hero.z, 4) &&
            (!inMainMenu || camp.isInsideCampZone(targetFire, state.steerTarget.x, state.steerTarget.z, 18))
          ) {
            const dest = state.steerTarget;
            steerCampTarget = null;
            camp.enterCampRest(false, targetFire);
            if (distTo(hero, dest) > 8 && camp.isInsideCampZone(targetFire, dest.x, dest.z, 4)) {
              state.campTarget = dest;
              heroRunning = moveHeroSmart(dest.x, dest.z, heroSpeed, dt);
            }
          }
          if (state.steerTarget && !state.atCamp) {
            const st = state.steerTarget;
            const targetPond =
              steerPondTarget ??
              findPondNear(st.x, st.z, 18) ??
              findPondNear(hero.x, hero.z, 8);
            if (
              targetPond &&
              targetPond !== leftPondBlock &&
              !isPondContested(targetPond) &&
              isInsidePondRestZone(targetPond, hero.x, hero.z, 4) &&
              isInsidePondRestZone(targetPond, st.x, st.z, 24)
            ) {
              enterPondRest(false, targetPond);
              if (distTo(hero, st) > 8 && isInsidePondRestZone(targetPond, st.x, st.z, 12)) {
                state.pondTarget = st;
                heroRunning = moveHeroSmart(st.x, st.z, heroSpeed, dt);
              }
            }
          }
          if (state.steerTarget) {
            const dSteer = distTo(hero, state.steerTarget);
            if (time >= state.steerUntil || dSteer < 8) {
              state.steerTarget = null;
              steerCampTarget = null;
              steerPondTarget = null;
            } else {
              heroRunning = moveHeroSmart(state.steerTarget.x, state.steerTarget.z, heroSpeed, dt);
            }
          }
        }

        // Pause auto-run automatically when strolling off-road into an uncontested pond's bank apron.
        if (!state.steerTarget && !state.atCamp && !state.atPond && !inMainMenu && state.mode === "play") {
          const curRowNow = rowFromZ(hero.z);
          const offMainRoad = Math.abs(hero.x - road(curRowNow)) > pathRadius(curRowNow) + 14;
          if (offMainRoad) {
            const nearPond = findPondNear(hero.x, hero.z, 2);
            if (nearPond && nearPond !== leftPondBlock && !isPondContested(nearPond)) {
              enterPondRest(false, nearPond);
            }
          }
        }

        if (!stickSteering && !state.steerTarget && !state.atCamp && !state.atPond && !camp.hasCampUiHold(invOpen)) {
          if (state.priorityTarget && distTo(hero, state.priorityTarget) <= 180) {
            combatTarget = state.priorityTarget;
          } else if (!inMainMenu) {
            let bestD = engageRange;
            spawner.forEachEnemyNearZ(hero.z, engageRange * Math.SQRT2 + 32, en => {
              if (en.hp <= 0) return;
              const d = distTo(hero, en);
              if (d <= bestD) {
                bestD = d;
                combatTarget = en;
              }
            });
          }

          let kiting = false;
          const heroAtkClip = hero.spec.clips[hero.action];
          const heroAtkDone = !isAttack(hero.action) || time - hero.start >= heroAtkClip.count / heroAtkClip.fps;
          const threat =
            heroBowArmed && !state.bowShot && !state.bowKite && state.bowKiteShot !== state.bowShotCount
              ? combat.nearestBowThreat(110)
              : null;
          if (threat && !heroAtkDone) {
            state.bowKiteHold = true;
            kiting = true;
          } else if (threat) {
            state.bowKiteShot = state.bowShotCount;
            const runDist = 95;
            const heroRow = rowFromZ(hero.z);
            const sideOffset = (hero.x - road(heroRow)) * 0.5;
            let best: { x: number; z: number } | null = null;
            let bestD = -1;
            const aheadPlan = activeChunkPlans.get(state.currentChunkIndex + 1);
            const minKiteRow = isEditorMode
              ? MAP_MIN_ROW + 260
              : aheadPlan
                ? aheadPlan.northRow + 120
                : heroRow - PLAY_CHUNK_HEIGHT;
            const maxKiteRow = isEditorMode ? 3648 - 40 : state.southClampRow;
            for (const dir of [-1, 1]) {
              const row = Math.max(minKiteRow, Math.min(maxKiteRow, heroRow + dir * runDist));
              const x = Math.max(40, Math.min(worldMaxX - 40, road(row) + sideOffset));
              const z = clampPlayZ(depth(row), 36);
              const dd = Math.hypot(x - threat.x, (z - threat.z) * Math.SQRT1_2);
              if (dd > bestD) {
                bestD = dd;
                best = { x, z };
              }
            }
            state.bowKite = { x: best!.x, z: best!.z, until: time + 1.4 };
            state.bowReadyAt = Math.max(state.bowReadyAt, state.bowKite.until);
          }
          if (state.bowKite) {
            const arrived = !spawner.move(hero, state.bowKite.x, state.bowKite.z, heroSpeed, dt);
            if (arrived || time >= state.bowKite.until || !heroBowArmed) {
              state.bowKite = null;
              state.bowReadyAt = Math.min(state.bowReadyAt, time + 0.05);
            } else {
              heroRunning = true;
              kiting = true;
            }
          }

          const lootRadius = heroBowArmed ? 230 : 68;
          let bowLoot: { x: number; z: number } | null = null;
          if (!kiting && heroBowArmed && combatTarget && combatTarget !== state.priorityTarget) {
            const hostile = distTo(hero, combatTarget) <= combatTarget.aggro || time < combatTarget.provokedUntil;
            if (!hostile) bowLoot = spawner.findNearestDrop(lootRadius);
          }
          if (kiting) {
            // backing off this frame
          } else if (bowLoot) {
            heroRunning = spawner.move(hero, bowLoot.x, bowLoot.z, heroSpeed, dt);
          } else if (combatTarget) {
            const d = distTo(hero, combatTarget);
            const minContactDist = actorCollisionRadius(hero) + actorCollisionRadius(combatTarget);
            const effectiveHeroRange = heroBowArmed ? heroRange : Math.max(heroRange, minContactDist + 5);
            if (d > effectiveHeroRange - 1) {
              heroRunning = moveHeroSmart(combatTarget.x, combatTarget.z, heroSpeed, dt);
            } else if (!heroBowArmed && state.mode === "play" && !combatTarget.isTestDummy && heroAtkDone) {
              // Realistic melee duel footwork: occasionally sidestep/circle around target between swings, leaning away from nearby crowds.
              if (time >= (hero.nextFootworkAt ?? 0)) {
                hero.nextFootworkAt = time + 1.8 + Math.random() * 1.4;
                if (Math.random() < 0.42) {
                  let crowdSide = 0;
                  const baseAng = Math.atan2((hero.z - combatTarget.z) * Math.SQRT1_2, hero.x - combatTarget.x);
                  const tx = -Math.sin(baseAng);
                  const ty = Math.cos(baseAng);
                  spawner.forEachEnemyNearZ(hero.z, 86, other => {
                    if (other === combatTarget || other.hp <= 0 || other.isTestDummy) return;
                    const odx = other.x - hero.x;
                    const ody = (other.z - hero.z) * Math.SQRT1_2;
                    if (odx * odx + ody * ody < 4200) {
                      crowdSide += odx * tx + ody * ty;
                    }
                  });
                  const dirSign = Math.abs(crowdSide) > 6 ? (crowdSide > 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
                  hero.footworkAngOff = dirSign * (0.55 + Math.random() * 0.4);
                  hero.footworkRadOff = Math.random() * 3.0;
                  hero.footworkUntil = time + 0.30 + Math.random() * 0.22;
                }
              }
              if (time < (hero.footworkUntil ?? 0)) {
                const curAng = Math.atan2((hero.z - combatTarget.z) * Math.SQRT1_2, hero.x - combatTarget.x);
                const goalAng = curAng + (hero.footworkAngOff ?? 0) * Math.min(1, dt * 3.8 + 0.32);
                const orbitR = Math.max(minContactDist + 5, effectiveHeroRange + (hero.footworkRadOff ?? 0));
                const fx = Math.max(28, Math.min(worldMaxX - 28, combatTarget.x + Math.cos(goalAng) * orbitR));
                const fz = clampPlayZ(combatTarget.z + Math.sin(goalAng) * orbitR * Math.SQRT2, 28);
                heroRunning = moveHeroSmart(fx, fz, heroSpeed * 0.72, dt);
                hero.dir = face(combatTarget.x - hero.x, combatTarget.z - hero.z);
              }
            }
          } else if (inMainMenu) {
            // In the Main Menu Lobby, never auto-run north on its own; only step to a nearby ground drop right at our feet.
            const closeDrop = spawner.findNearestDrop(38);
            if (closeDrop) {
              heroRunning = spawner.move(hero, closeDrop.x, closeDrop.z, heroSpeed, dt);
            }
          } else if (state.autoRunPaused) {
            // Chill Mode: stay right here while combat, regen, gathering & fishing remain live; only pick up drops at feet.
            const closeDrop = spawner.findNearestDrop(42);
            if (closeDrop) {
              heroRunning = spawner.move(hero, closeDrop.x, closeDrop.z, heroSpeed, dt);
            }
          } else {
            const nearDrop = spawner.findNearestDrop(lootRadius);
            if (nearDrop) {
              heroRunning = spawner.move(hero, nearDrop.x, nearDrop.z, heroSpeed, dt);
            } else {
              const curRow = rowFromZ(hero.z);
              if (isEditorMode && curRow <= MAP_MIN_ROW + 220) {
                state.stretch++;
                hud.clearHordeStress();
                projectiles.clear();
                spawner.clearDrops();
                woodcutting.close();
                prayer.close();
                cancelGathering();
                steerCampTarget = null;
                pendingFishingRespawns.clear();
                resetChunkHarvestNodes();
                resetHeroCombatTransientState(state);
                randomizeCampfires();
                spawner.spawnGoblinTrader(time);
                hero.x = road(3420);
                hero.z = depth(3420);
                state.lastRow = 3420;
                spawner.respawnAllEnemies(state.stretch);
                spawner.spawnTestDummy();
                state.ep = Math.min(state.maxEp, state.ep + 15);
                const bearCount = state.enemies.filter(e => baseSpecies(e.kind) === "bear").length;
                hud.showToast(STRINGS.run.stretchAdvance(state.stretch, state.enemies.length, bearCount), 2.8);
              } else {
                const nextRow = isEditorMode ? Math.max(MAP_MIN_ROW + 180, curRow - 64) : curRow - 64;
                heroRunning = spawner.move(hero, road(nextRow), depth(nextRow), heroSpeed, dt);
              }
            }
          }
        }
      }
    }

    const runVelocityX = heroRunning && dt > 0 ? (hero.x - moveStartX) / dt : 0;
    const runVelocityZ = heroRunning && dt > 0 ? (hero.z - moveStartZ) / dt : 0;
    const heroRow = rowFromZ(hero.z);
    if (
      inMainMenu &&
      worldActive &&
      hero.hp > 0 &&
      !pendingGather &&
      !invOpen &&
      !stashUI.isOpen() &&
      !woodcutting.isOpen() &&
      !mining.isOpen() &&
      !fishing.isOpen() &&
      !prayer.isOpen() &&
      !camp.isAnyPopupBlockingSpacebar()
    ) {
      const menuFire = state.activeCampFire ?? camp.nearestCampfireDist().spot;
      const outsideCamp = !state.atCamp && (!menuFire || !camp.isInsideCampZone(menuFire, hero.x, hero.z, 4));
      const onRoadOutsideCamp =
        Boolean(phone?.landscape) &&
        outsideCamp &&
        Math.abs(hero.x - road(heroRow)) <= pathRadius(heroRow) + 42 &&
        (heroRow <= menuOriginRow - 84 || (hasStartedCurrentBot && Math.abs(heroRow - menuOriginRow) >= 84));
      const onNorthRoad = heroRow <= menuOriginRow - 136 && Math.abs(hero.x - road(heroRow)) <= pathRadius(heroRow) + 60;
      const farNorthOffroad = heroRow <= menuOriginRow - 172;
      if (onRoadOutsideCamp || onNorthRoad || farNorthOffroad) {
        launchIntoRunFromMenu(true);
      }
    }

    if (!inMainMenu && state.mode === "play" && heroRow < state.lastRow) {
      state.distanceMeters += (state.lastRow - heroRow) / 16;
      state.lastRow = heroRow;
    } else if (heroRow > state.lastRow + 400) {
      state.lastRow = heroRow;
    }

    const { dist: campDist, spot: nearestFireSpot } = camp.nearestCampfireDist();
    spawner.beginActorFrame();
    const nearTrader = spawner.tickGoblinTrader(worldDt, invOpen || (inMainMenu && !hasStartedCurrentBot));
    if (nearTrader && worldActive && hero.hp > 0) {
      inventory.tryAutoSellNearTrader();
    }
    const menuPopoverBlocking = inMainMenu && (!mmSettingsPanelEl.hidden || !mmConfirmEl.hidden);
    camp.syncCampBar(campDist, nearestFireSpot, nearTrader, invOpen || menuPopoverBlocking, hud.hudChanged);
    if (inMainMenu && !hasStartedCurrentBot && state.mode !== "dev") {
      inventory.setCanEquip(true);
    }

    const inColdCampMenu = camp.isInColdCampMenu(campDist, invOpen);
    surroundInner.fill(0);
    surroundOuter.fill(0);
    frameActiveEnemies.length = 0;
    let nearestInRange = null as Actor | null;
    let nearestDist = Infinity;
    activeNpcTelegraphs.length = 0;
    spawner.tickActiveEnemies(en => {
      if (!en.hp && en.respawnAt && worldActive && time >= en.respawnAt) {
        spawner.respawnDormantEnemy(en);
      }

      const d = distTo(hero, en);
      const minContactDist = actorCollisionRadius(hero) + actorCollisionRadius(en);
      const enEngageDist = Math.max(22, minContactDist + 3);
      const enStrikeReach = Math.max(24, minContactDist + 6);
      const heroTargetReach = heroBowArmed ? heroRange : Math.max(heroRange, minContactDist + 6);

      const mobSlowMult = time < en.slowUntil ? en.slowFactor : 1;
      const mobBaseMove = en.actorStats ? en.actorStats.moveSpeed : en.baseSpeed + en.equipStats.speed * 2;
      const mobSprintSpeed = mobBaseMove * mobSlowMult;
      const mobJogSpeed = mobSprintSpeed * 0.6;
      const lobbyEngaged = !inMainMenu || en === state.priorityTarget || time < en.provokedUntil;
      const canAggro = en.hp > 0 && hero.hp > 0 && worldActive && !state.atCamp && lobbyEngaged;
      const provokeRange = en.isStressMob ? 640 : 320;
      const inAggro =
        !en.isTestDummy &&
        canAggro &&
        ((!inColdCampMenu && d <= en.aggro) || (time < en.provokedUntil && d <= provokeRange));

      // A losing enemy makes one short, bounded escape attempt, then regains its nerve.
      if (inAggro && !en.friendly && !en.isBoss && !en.isTestDummy && !en.isStressMob && en.hp < en.maxHp && !en.fledOnce) {
        en.moraleThreshold ??= moraleThreshold(en.kind);
        if (en.hp / Math.max(1, en.maxHp) <= en.moraleThreshold) {
          en.fledOnce = true;
          en.fleeUntil = time + 1.25 + Math.random() * 0.9;
          en.specialCast = null;
        }
      }
      const fleeing = canAggro && time < (en.fleeUntil ?? 0);
      const enemyAct = worldActive
        ? combat.tickEnemyCombat(en, d, canAggro && !fleeing, inAggro && !fleeing, worldDt, activeNpcTelegraphs)
        : { blocksMove: true, blocksMelee: true };

      let moving = false;
      if (fleeing) {
        en.sprinting = true;
        en.wandering = false;
        en.animScale = Math.min(1.4, mobSprintSpeed / Math.max(24, en.baseSpeed));
        if (d < 108 && time >= en.stunUntil) {
          const angle = Math.atan2((en.z - hero.z) * Math.SQRT1_2, en.x - hero.x);
          const goalX = Math.max(28, Math.min(worldMaxX - 28, hero.x + Math.cos(angle) * 112));
          const goalZ = clampPlayZ(hero.z + Math.sin(angle) * 112 * Math.SQRT2, 28);
          const wp = steerWaypointAroundWater(en.x, en.z, goalX, goalZ);
          moving = spawner.move(en, wp.x, wp.z, mobSprintSpeed * 1.05, worldDt);
        }
        if (d >= 108) en.fleeUntil = Math.min(en.fleeUntil ?? time, time + 0.25);
      } else if (inAggro) {
        en.sprinting = !enemyAct.blocksMove;
        en.wandering = false;
        en.animScale = Math.min(1.4, mobSprintSpeed / Math.max(24, en.baseSpeed));
        if (!enemyAct.blocksMove) {
          // Universal StarCraft-style surround ring (12 inner + 16 outer sectors) + realistic duel footwork
          const rawAng = Math.atan2((en.z - hero.z) * Math.SQRT1_2, en.x - hero.x);
          const prefInner = ((Math.round((rawAng / (Math.PI * 2)) * 12) % 12) + 12) % 12;
          let chosenAng = rawAng;
          let chosenRad = enEngageDist + 2;
          let claimed = false;
          for (let off = 0; off <= 6; off++) {
            const idxA = (prefInner + off) % 12;
            if (surroundInner[idxA] === 0) {
              surroundInner[idxA] = 1;
              chosenAng = (idxA / 12) * Math.PI * 2;
              claimed = true;
              break;
            }
            if (off > 0 && off < 6) {
              const idxB = (prefInner - off + 12) % 12;
              if (surroundInner[idxB] === 0) {
                surroundInner[idxB] = 1;
                chosenAng = (idxB / 12) * Math.PI * 2;
                claimed = true;
                break;
              }
            }
          }
          if (!claimed) {
            const prefOuter = ((Math.round((rawAng / (Math.PI * 2)) * 16) % 16) + 16) % 16;
            chosenRad = enEngageDist + 24;
            for (let off = 0; off <= 8; off++) {
              const idxA = (prefOuter + off) % 16;
              if (surroundOuter[idxA] === 0) {
                surroundOuter[idxA] = 1;
                chosenAng = (idxA / 16) * Math.PI * 2;
                claimed = true;
                break;
              }
              if (off > 0 && off < 8) {
                const idxB = (prefOuter - off + 16) % 16;
                if (surroundOuter[idxB] === 0) {
                  surroundOuter[idxB] = 1;
                  chosenAng = (idxB / 16) * Math.PI * 2;
                  claimed = true;
                  break;
                }
              }
            }
            if (!claimed) {
              chosenAng = (en.uid * 2.39996323) % (Math.PI * 2);
              chosenRad = enEngageDist + 38 + (en.uid % 7) * 6;
            }
          }

          // Realistic combat footwork: especially agile on humans, modest on wolves/skeletons/beasts
          const enClip = en.spec.clips[en.action];
          const enAtkDone = !isAttack(en.action) || time - en.start >= enClip.count / enClip.fps;
          if (enAtkDone && d <= enEngageDist + 22) {
            if (time >= (en.nextFootworkAt ?? 0)) {
              const isHumanMob = en.kind === "human";
              const sp = baseSpecies(en.kind);
              const isHeavy = sp === "bear" || sp === "cow";
              const cadence = isHumanMob
                ? 0.85 + Math.random() * 0.7
                : isHeavy
                  ? 1.9 + Math.random() * 1.1
                  : 1.35 + Math.random() * 0.95;
              en.nextFootworkAt = time + cadence;
              const chance = isHumanMob ? 0.68 : isHeavy ? 0.22 : 0.42;
              if (Math.random() < chance) {
                const sign = Math.random() < 0.5 ? -1 : 1;
                en.footworkAngOff = sign * (isHumanMob ? 0.48 + Math.random() * 0.44 : 0.32 + Math.random() * 0.34);
                en.footworkRadOff = (Math.random() - 0.4) * (isHumanMob ? 5.5 : 3.5);
                en.footworkUntil = time + (isHumanMob ? 0.32 + Math.random() * 0.2 : 0.24 + Math.random() * 0.18);
              }
            }
            if (time < (en.footworkUntil ?? 0)) {
              chosenAng += en.footworkAngOff ?? 0;
              chosenRad = Math.max(minContactDist + 2, chosenRad + (en.footworkRadOff ?? 0));
            }
          }

          const goalX = Math.max(28, Math.min(worldMaxX - 28, hero.x + Math.cos(chosenAng) * chosenRad));
          const goalZ = clampPlayZ(hero.z + Math.sin(chosenAng) * chosenRad * Math.SQRT2, 28);
          const dGoal = Math.hypot(en.x - goalX, (en.z - goalZ) * Math.SQRT1_2);
          if (dGoal > 4.5) {
            const wp = dGoal > 36 ? steerWaypointAroundWater(en.x, en.z, goalX, goalZ) : { x: goalX, z: goalZ };
            const stepSpeed = time < (en.footworkUntil ?? 0) && d <= enEngageDist + 16 ? mobSprintSpeed * 0.78 : mobSprintSpeed;
            moving = spawner.move(en, wp.x, wp.z, stepSpeed, dt);
          }
          if (!moving || time < (en.footworkUntil ?? 0)) {
            en.dir = face(hero.x - en.x, hero.z - en.z);
          }
        }
      } else {
        en.sprinting = false;
        en.animScale = 0.72 * Math.min(1.35, mobSprintSpeed / Math.max(24, en.baseSpeed));
        if (en.hp > 0 && !state.paused && !enemyAct.blocksMove) {
          const homeX = Math.max(36, Math.min(worldMaxX - 36, road(en.spawnRow) + en.offsetX));
          const homeZ = depth(en.spawnRow);
          const homeDist = Math.hypot(en.x - homeX, (en.z - homeZ) * Math.SQRT1_2);
          if (homeDist > 38) {
            en.wanderX = homeX;
            en.wanderZ = homeZ;
            en.wandering = true;
          } else if (!en.wandering && time >= en.wanderNext) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 10 + Math.random() * 20;
            en.wanderX = Math.max(36, Math.min(worldMaxX - 36, homeX + Math.cos(ang) * rad));
            en.wanderZ = clampPlayZ(homeZ + Math.sin(ang) * rad * Math.SQRT2, 36);
            en.wandering = true;
          }
          if (en.wandering) {
            moving = spawner.move(en, en.wanderX, en.wanderZ, mobJogSpeed, dt);
            if (!moving) {
              en.wandering = false;
              en.wanderNext = time + 2.5 + Math.random() * 5.5;
            }
          }
        }
      }
      if (canAggro && !fleeing && !enemyAct.blocksMelee && d <= enStrikeReach) {
        combat.strike(en, hero, en.baseDmg, time);
      }
      if (en.hp > 0 && hero.hp > 0 && !state.atCamp && d <= heroTargetReach) {
        const score = en === state.priorityTarget ? d - 500 : d;
        if (score < nearestDist) {
          nearestDist = score;
          nearestInRange = en;
        }
      }
      const clip = en.spec.clips[en.action];
      const attackDur = clip.count / clip.fps;
      if (en.hp > 0 && (!isAttack(en.action) || time - en.start >= attackDur)) {
        spawner.pose(en, moving ? "move" : "idle", time);
      }
      frameActiveEnemies.push(en);
    });
    // Mob exclusion collision cages are [Deferred] / disabled for now; surround rings & duel footwork stay active.
    const ENABLE_ACTOR_EXCLUSION = false;
    if (ENABLE_ACTOR_EXCLUSION && worldActive && worldDt > 0) {
      spawner.resolveActorCollisions(worldDt);
    }
    for (let i = 0; i < frameActiveEnemies.length; i++) {
      spawner.draw(frameActiveEnemies[i], time, state, dt);
    }
    vfx.syncNpcTelegraphs(activeNpcTelegraphs);

    if (
      hero.hp > 0 &&
      worldActive &&
      !heroStunned &&
      !state.atCamp &&
      (!state.steerTarget || phone?.landscape) &&
      !gatheringHandledMove &&
      nearestInRange
    ) {
      if (heroBowArmed) {
        const devWalkSkip = !phone?.landscape && state.mode === "dev" && state.devTarget !== null;
        const devUntargetedDummy =
          (state.mode === "dev" || inMainMenu) &&
          Boolean(nearestInRange.isTestDummy) &&
          state.priorityTarget !== nearestInRange;
        const passiveTarget =
          nearestInRange !== state.priorityTarget &&
          distTo(hero, nearestInRange) > nearestInRange.aggro &&
          time >= nearestInRange.provokedUntil;
        const lootFirst = !stickSteering && state.mode === "play" && passiveTarget && spawner.findNearestDrop(230) !== null;
        const lobbyIdleSkip = inMainMenu && nearestInRange !== state.priorityTarget && time >= nearestInRange.provokedUntil;
        if (
          !devWalkSkip &&
          !devUntargetedDummy &&
          !lobbyIdleSkip &&
          !state.bowShot &&
          !state.bowKite &&
          !state.bowKiteHold &&
          time >= state.bowReadyAt &&
          !lootFirst
        ) {
          combat.startBowShot(nearestInRange);
        }
      } else if (!inMainMenu || nearestInRange === state.priorityTarget || time < nearestInRange.provokedUntil) {
        combat.strike(hero, nearestInRange, hero.baseDmg, time);
      }
    }

    if (hero.hp > 0 && worldActive) {
      combat.tickActorStatuses(hero, worldDt, time);
      if (hero.hp <= 0) {
        cancelEatingFood(state);
      }
    }

    if (hero.hp > 0 && worldActive) {
      const nowWellFed = hasBuff(state, "well_fed");
      if (nowWellFed !== wasWellFed) {
        wasWellFed = nowWellFed;
        recalcHeroCaps(state, true);
        if (invOpen) inventory.refresh();
      }

      if (dt > 0 && state.eating) {
        const eating = state.eating;
        const movedDist = Math.hypot(
          hero.x - eating.startX,
          (hero.z - eating.startZ) * Math.SQRT1_2
        );
        const leftCampInPlay =
          state.mode === "play" &&
          ((eating.startedAtCamp && !state.atCamp) || (!state.atCamp && campDist > 115));
        const interrupted =
          movedDist > 2.5 ||
          leftCampInPlay ||
          woodcutting.isOpen() ||
          mining.isOpen() ||
          fishing.isOpen() ||
          prayer.isOpen() ||
          camp.isAnyPopupBlockingSpacebar() ||
          pendingGather !== null ||
          state.bowShot !== null ||
          state.pendingSpecial !== null ||
          isAttack(hero.action) ||
          Boolean(hero.lastSwing && time - hero.lastSwing.startedAt < hero.lastSwing.duration);
        if (interrupted) {
          cancelEatingFood(state);
        } else {
          if (time >= eating.nextBiteAt) {
            sfx.playEatMunch(eating.biteStep++);
            eating.nextBiteAt = time + 0.26;
          }
          if (time - eating.startedAt >= eating.duration) {
            const itemId = eating.itemId;
            const slotUid = eating.slotUid;
            state.eating = null;
            sfx.playEatFinish();
            const def = LOOT[itemId];
            const foodSlot = (slotUid !== undefined ? state.bag.findByUid(slotUid) : undefined) ?? state.bag.slots.find(s => s.id === itemId);
            const foodQuality = qualityMult(getQuality(foodSlot?.meta));
            let removed = 0;
            if (slotUid !== undefined && state.bag.findByUid(slotUid)?.id === itemId) {
              removed = state.bag.removeByUid(slotUid, 1);
            }
            if (removed <= 0) {
              removed = state.bag.removeById(itemId, 1);
            }
            if (removed > 0 && def?.isFood) {
              const hpRate = (def.foodRegenHpPerSec ?? 0) * foodQuality;
              const epRate = (def.foodRegenEpPerSec ?? 0) * foodQuality;
              state.foodRegenHpRate = hpRate;
              state.foodRegenEpRate = epRate;
              state.foodRegenIcon = def.icon;
              applyBuff(state, "food_regen", FOOD_REGEN_DURATION_SEC);
              const grantedWellFed = Boolean(def.grantsWellFed);
              const grantedFishBuff = def.fishBuffId;
              if (grantedFishBuff) {
                applyBuff(state, grantedFishBuff, WELL_FED_DURATION_SEC);
              }
              if (grantedWellFed || grantedFishBuff) {
                if (grantedWellFed) {
                  applyBuff(state, "well_fed", WELL_FED_DURATION_SEC);
                  wasWellFed = true;
                }
                recalcHeroCaps(state, true);
                vfx.spawnBurst(
                  hero.x,
                  hero.z,
                  new Color4(1, 0.86, 0.32, 1),
                  20,
                  15,
                  new Color4(0.55, 1, 0.62, 1)
                );
              } else {
                vfx.spawnBurst(
                  hero.x,
                  hero.z,
                  new Color4(0.46, 0.94, 0.48, 0.95),
                  12,
                  11,
                  new Color4(1, 0.92, 0.55, 0.9)
                );
              }
              const fishBuffTitle = grantedFishBuff ? BUFF_DEFS[grantedFishBuff].title : null;
              hud.showToast(
                fishBuffTitle
                  ? `${tm.gold(fishBuffTitle)} ${tm.sep} ${STRINGS.camp.mealRegen(hpRate, epRate, grantedWellFed)}`
                  : STRINGS.camp.mealRegen(hpRate, epRate, grantedWellFed),
                grantedWellFed || fishBuffTitle ? 2.4 : 1.8,
                def.icon
              );
              hud.updateBagLabel();
              if (invOpen) inventory.refresh();
            }
          }
        }
      } else if (hero.hp <= 0 && state.eating) {
        cancelEatingFood(state);
      }

      if (hasBuff(state, "food_regen")) {
        if (state.foodRegenHpRate > 0) {
          hero.hp = Math.min(hero.maxHp, hero.hp + state.foodRegenHpRate * dt);
        }
        if (state.foodRegenEpRate > 0) {
          state.ep = Math.min(state.maxEp, state.ep + state.foodRegenEpRate * dt);
        }
      } else if (state.foodRegenHpRate !== 0 || state.foodRegenEpRate !== 0) {
        state.foodRegenHpRate = 0;
        state.foodRegenEpRate = 0;
      }

      const liveRegen = getLiveHeroStats(state);
      const campFireLit = Boolean(
        state.atCamp && state.activeCampFire && state.activeCampFire.burnRemaining > 0
      );
      // Camp Rest grants only a modest boost over natural regen (1.25x cold, 1.45x warm fire) so Food & Drink stay primary recovery.
      const campMult = state.atCamp ? (campFireLit ? 1.45 : 1.25) : 1;
      state.ep = Math.min(state.maxEp, state.ep + liveRegen.epRegen * campMult * dt);
      if (hero.hp < hero.maxHp && (state.atCamp || time - state.lastCombat >= 4)) {
        hero.hp = Math.min(hero.maxHp, hero.hp + liveRegen.hpRegen * campMult * dt);
      }
    } else if (hero.hp <= 0 && state.eating) {
      cancelEatingFood(state);
    }

    const heroClip = hero.spec.clips[hero.action];
    const heroAttackDur = heroClip.count / heroClip.fps;
    if (hero.hp > 0 && (!isAttack(hero.action) || time - hero.start >= heroAttackDur)) {
      spawner.pose(hero, heroRunning ? "move" : "idle", time);
    }
    spawner.draw(hero, time, state, dt);
    spawner.commitActorFrame(state);
    const hordeStats = spawner.getHordeStats();
    vfx.setCrowdCount(hordeStats.visibleMobs);
    combat.updateShotBar();
    vfx.tickVfx(dt);

    const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    let cx =
      camera.orthoRight! >= worldCenterX
        ? worldCenterX
        : limit(hero.x, camera.orthoRight!, worldMaxX - camera.orthoRight!);
    let cz = clampCameraZ(hero.z - 26 * menuCamBlend);
    state.lastCamX = cx;
    state.lastCamZ = cz;
    if (state.shakeMag > 0.05 && !state.paused) {
      cx += (Math.random() * 2 - 1) * state.shakeMag;
      cz += (Math.random() * 2 - 1) * state.shakeMag;
      state.shakeMag = Math.max(0, state.shakeMag - rawDt * 22);
    }
    const tScenery0 = performance.now();
    followCamera(cx, cz, hero.x, hero.z, runVelocityX, runVelocityZ);
    trackSun(cx, cz);
    animateScenery(time, cx, cz, hero.x, hero.z);
    const tScenery1 = performance.now();

    spawner.tickCoinHudIcon(time);
    if (worldActive) spawner.tickDrops(dropCallbacks);

    if (hero.hp > 0 && worldActive && !hud.isUnlockPopupOpen()) {
      if (state.bag.has("loot-lantern") && !state.seenTutorials.has("lantern")) {
        hud.maybeShowItemTutorial("loot-lantern");
      } else if (state.bag.has("loot-gold-shot") && !state.seenTutorials.has("goldShots")) {
        hud.maybeShowItemTutorial("loot-gold-shot");
      }
    }

    const skyState = fire.getSkyState();

    // Improvised Lantern: manual ON/OFF toggle in Inventory (no auto-ignition); burns Lard while lit
    // (pausing Lard burn while resting beside a lit campfire or idling on the Main Menu).
    if (runAutoActive && hero.hp > 0) {
      const ownsLantern = state.bag.has("loot-lantern");
      if (!ownsLantern) {
        if (state.lanternLit) state.lanternLit = false;
      } else if (state.lanternLit && dt > 0) {
        const restingAtLitCamp = Boolean(
          state.atCamp && state.activeCampFire && state.activeCampFire.burnRemaining > 0
        );
        if (!restingAtLitCamp) {
          if (!state.bag.has("loot-lard")) {
            state.lanternLit = false;
            hud.showToast("Lantern out of Lard", 2.0, "./equipment/icons/loot-lard.png");
            if (inventory.isOpen()) inventory.refresh();
          } else {
            const durPerLard = lanternBurnDurationPerLard(state);
            state.lanternBurnSec += dt;
            if (state.lanternBurnSec >= durPerLard) {
              state.lanternBurnSec -= durPerLard;
              state.bag.removeById("loot-lard", 1);
              if (inventory.isOpen()) inventory.refresh();
              hud.updateRunHud();
              if (!state.bag.has("loot-lard")) {
                state.lanternLit = false;
                hud.showToast("Lantern out of Lard", 2.0, "./equipment/icons/loot-lard.png");
                if (inventory.isOpen()) inventory.refresh();
              }
            }
          }
        }
      }
    }

    const tFog0 = performance.now();
    let nearestFogFire: { x: number; z: number; range: number; embers: boolean } | null = null;
    let nearestFogFireD = Infinity;
    for (const f of skyState.activeFires) {
      const fd = Math.hypot(f.x - hero.x, (f.z - hero.z) * Math.SQRT1_2);
      if (fd < nearestFogFireD) {
        nearestFogFireD = fd;
        nearestFogFire = f;
      }
    }
    const activeBiomeForWeather = !isEditorMode
      ? (activeChunkPlans.get(state.currentChunkIndex)?.biome ?? "grasslands")
      : "grasslands";
    const activeLanternRad =
      state.lanternLit && state.bag.has("loot-lantern") && hero.hp > 0 ? lanternLightRadius(state) : 0;
    const heroWingDef = hero.hp > 0 && hero.equipped.wings ? ITEMS[hero.equipped.wings] : undefined;
    const heroWingFloatStar = heroWingDef && heroWingDef.star >= 2 ? heroWingDef.star : 0;
    const activeWingGlowRad = heroWingFloatStar >= 3 ? 280 : heroWingFloatStar === 2 ? 196 : 0;
    const heroWingGlowRgb: readonly [number, number, number] =
      heroWingDef?.wingStyle === "seraph"
        ? (heroWingFloatStar >= 3 ? [1.0, 0.84, 0.34] : [0.96, 0.76, 0.36])
        : heroWingDef?.wingStyle === "abyss"
          ? (heroWingFloatStar >= 3 ? [1.0, 0.20, 0.30] : [0.68, 0.44, 0.94])
          : (heroWingFloatStar >= 3 ? [0.44, 0.62, 1.0] : [1.0, 0.52, 0.20]);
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
      fogScale: hud.getFogScale(),
      nearestFire: nearestFogFire,
      brightFlash: vfx.getBrightestFlash(),
      biome: activeBiomeForWeather,
      lanternRadius: Math.max(activeLanternRad, activeWingGlowRad),
    });
    const weatherLbl = weather.getButtonLabel();
    if (hud.hudChanged("weatherLbl", weatherLbl)) weatherBtn.textContent = weatherLbl;
    const flashOpacity = weatherState.lightningFlash > 0.02 ? +(weatherState.lightningFlash * 0.36).toFixed(3) : 0;
    if (hud.hudChanged("lightningOp", flashOpacity)) {
      lightningFlashEl.style.opacity = flashOpacity > 0 ? String(flashOpacity) : "0";
    }
    const tFog1 = performance.now();

    const litFireDist = camp.nearestLitCampfireDist();
    sfx.update({
      dt: rawDt,
      isNight: skyState.nightFactor > 0.5,
      nightFactor: skyState.nightFactor,
      campfireDist: litFireDist,
      campfireLit: Number.isFinite(litFireDist),
      running: !state.paused && heroRunning && hero.hp > 0,
      sprint: hero.sprinting,
      floating: heroWingFloatStar >= 2,
      alive: hero.hp > 0,
      rainIntensity: weatherState.rainIntensity,
      stormIntensity: weatherState.stormIntensity,
    });

    const tHud0 = performance.now();
    // Spawn sparse floating gather pop-ups over nearby curated props out of combat (<= 3 at once; Z-bucketed 10 Hz scan).
    if (
      hero.hp > 0 &&
      worldActive &&
      !invOpen &&
      !menuPopoverBlocking &&
      !stashUI.isOpen() &&
      !woodcutting.isOpen() &&
      !mining.isOpen() &&
      !fishing.isOpen() &&
      !prayer.isOpen() &&
      !camp.isAnyPopupBlockingSpacebar() &&
      !hud.isRunOver() &&
      !hostileThreat
    ) {
      if (hasAxeNow !== lastScanHadAxe || hasPickaxeNow !== lastScanHadPickaxe || hasRodNow !== lastScanHadRod) {
        lastScanHadAxe = hasAxeNow;
        lastScanHadPickaxe = hasPickaxeNow;
        lastScanHadRod = hasRodNow;
        nextGatherScanAt = 0;
      }
      if (time >= nextGatherScanAt) {
        nextGatherScanAt = time + 0.1;
        cachedNearbyGatherNodes = listNearbyGatherNodes(
          state.lastCamX,
          state.lastCamZ,
          camera.orthoRight ?? 180,
          camera.orthoTop ?? 340,
          hero.x,
          hero.z,
          3,
          pendingGather?.ref ?? null,
          hasAxeNow,
          hasPickaxeNow,
          hasRodNow
        );
      }
      const bob = Math.sin(time * 2.6) * 2.2;
      const pops = [];
      for (let i = 0; i < cachedNearbyGatherNodes.length; i++) {
        const node = cachedNearbyGatherNodes[i];
        const meta = GATHER_META[node.kind];
        const isActive = Boolean(
          pendingGather &&
            pendingGather.ref.chunkId === node.ref.chunkId &&
            pendingGather.ref.localNodeIdx === node.ref.localNodeIdx
        );
        const isChanneling = Boolean(isActive && pendingGather?.channeling);
        // 3D camera: trees anchor low on the trunk; other nodes keep their lift (top/centre of the prop).
        const pt = projectNodeToViewport(node.x, node.z, meta.liftPx, node.kind === "tree" ? 16 : meta.liftPx);
        if (!pt) continue;
        const dHero = Math.hypot(node.x - hero.x, (node.z - hero.z) * Math.SQRT1_2);
        const maxDist = node.kind === "tree" ? 285 : node.kind === "ore_vein" ? 265 : node.kind === "shrine" ? 175 : 245;
        const opacity = isActive
          ? 1
          : Math.max(0.36, Math.min(0.96, 1 - Math.max(0, dHero - (maxDist - 95)) / 100));
        pops.push({
          chunkId: node.ref.chunkId,
          localNodeIdx: node.ref.localNodeIdx,
          screenX: pt.x,
          screenY: pt.y + (isActive ? 0 : bob),
          iconUrl: meta.icon(node),
          opacity,
          active: isActive,
          channeling: isChanneling,
          progress: isChanneling && pendingGather ? pendingGather.channelProgress : 0,
          colorHex: typeof meta.col === "function" ? meta.col(node) : meta.col,
          title: typeof meta.title === "function" ? meta.title(node) : meta.title,
        });
      }
      hud.syncGatherPops(pops);
    } else {
      cachedNearbyGatherNodes.length = 0;
      nextGatherScanAt = 0;
      hud.syncGatherPops([]);
    }
    const activePlan = activeChunkPlans.get(state.currentChunkIndex);
    const xr = !isEditorMode ? (activePlan?.crossroads ?? null) : null;
    if (xr && activePlan && heroRow < xr.apexRow - 20) {
      const committedLane =
        state.chosenCrossroadChunk === activePlan.chunkIndex
          ? state.chosenCrossroadLane
          : xr.defaultLane;
      const committedOpt = xr.options.find(o => o.lane === committedLane);
      if (committedOpt) {
        armLocationCue(committedOpt.branchId, committedOpt.revealTitle, committedOpt.kind);
      }
    }
    if (!isEditorMode && state.pendingLocationCue && runAutoActive && hero.hp > 0 && heroRunning) {
      const cue = state.pendingLocationCue;
      cue.runSec += runAutoDt;
      if (!cue.revealed && cue.runSec >= 15.0) {
        cue.revealed = true;
        hud.triggerLocationReveal(cue.title, cue.kind);
        sfx.playLocationReveal(cue.kind);
      }
      if (cue.revealed && !cue.musicStarted && cue.runSec >= 27.5) {
        cue.musicStarted = true;
        sfx.playLocationMusic(cue.kind);
        state.pendingLocationCue = null;
      }
    }
    const showCrossroads = Boolean(
      !inMainMenu &&
        xr &&
        activePlan &&
        !state.atCamp &&
        !woodcutting.isOpen() &&
        !mining.isOpen() &&
        !fishing.isOpen() &&
        !prayer.isOpen() &&
        !camp.isAnyPopupBlockingSpacebar() &&
        heroRow <= xr.entryRow + 90 &&
        heroRow >= xr.apexRow - 260
    );
    hud.syncCrossroadsUI({
      visible: showCrossroads,
      selectedLane:
        activePlan && state.chosenCrossroadChunk === activePlan.chunkIndex
          ? state.chosenCrossroadLane
          : (xr?.defaultLane ?? "main"),
      options: xr?.options,
    });
    hud.updateRunHud();
    hud.tickToast(t0);
    const tFire0 = performance.now();
    fire.update(
      time,
      weatherState,
      {
        lit: state.lanternLit && state.bag.has("loot-lantern") && hero.hp > 0,
        x: hero.x,
        z: hero.z,
        radius: lanternLightRadius(state),
      },
      heroWingFloatStar >= 2
        ? {
            active: true,
            x: hero.x,
            z: hero.z,
            radius: activeWingGlowRad,
            rgb: heroWingGlowRgb,
            strength: heroWingFloatStar >= 3 ? 1.15 : 0.78,
          }
        : undefined
    );
    const tRender0 = performance.now();
    scene.render();
    vfx.flushDisposedParticles();
    const tEnd = performance.now();
    const activeProjectiles = projectiles.getActiveCount();
    hud.updateFpsReadout(tEnd, Math.round(engine.getFps()), hordeStats.visibleMobs, activeProjectiles);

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
          visibleMobs: hordeStats.visibleMobs,
          visibleHumans: hordeStats.visibleHumans,
          sunShadowActors: hordeStats.sunShadowCasters,
          contactShadowActors: hordeStats.contactShadows,
          hpBars: hordeStats.hpBars,
          activeProjectiles,
          floatingTexts: vfx.getActiveTextCount(),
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
