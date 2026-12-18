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
  getBowTiming,
  getHammerMiningBonusTier,
  getItemIcon,
  hasBasicAttackAoe,
  isBow,
  isPickaxeTool,
} from "./equipment";
import { campfire } from "./fire";
import { road } from "./ground";
import { createHudSystem } from "./hud";
import { createInventoryUI } from "./inventory";
import { createProjectileSystem } from "./projectile";
import { createRunSeed, formatSeedHex, nextDistinctRunSeed } from "./rng";
import {
  TRADER_WALK_SPEED,
  createActorFactory,
  createSpawnerSystem,
  preloadActorAndDropTextures,
} from "./spawner";
import {
  type Actor,
  BUFF_DEFS,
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
  getDiscoveryCtx,
  getLiveHeroStats,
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
  getResolutionInfo,
  isEditorMode,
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
  spawnDevAltarNear,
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
  resBtn.textContent = `Res ${info.artWidth}×${info.artHeight}`;
  resBtn.title = `Game ${info.artWidth}×${info.artHeight} (${info.scale}× integer pixel scale · buffer ${info.renderWidth}×${info.renderHeight})`;
  layoutSyncHook?.();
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

// Mobile touch devices default to fullscreen and re-enter after screen lock or app switch.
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
    try {
      await viewport.requestFullscreen();
    } catch {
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
  const weather = createWeatherSystem(scene, {
    onThunder: power => sfx.playThunder(power),
  });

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
  let lastArmedLocationBranchId = "";
  let devBiomeOverride: BiomeId | null = null;
  const DEV_BIOME_CYCLE: readonly (BiomeId | null)[] = [null, "grasslands", "forest", "desert", "snow", "undead"];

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

  function mountInitialProceduralRoad(seed: number) {
    const cleanSeed = seed >>> 0 || 1;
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

    state.runSeed = cleanSeed;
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

    const c0EntryX = resolveMainTrunkBoundaryX(cleanSeed, 0);
    const planBehind = generateChunkPlan({ runSeed: cleanSeed, chunkIndex: -1, entryX: c0EntryX, biomeOverride: devBiomeOverride });
    const plan0 = generateChunkPlan({ runSeed: cleanSeed, chunkIndex: 0, entryX: c0EntryX, biomeOverride: devBiomeOverride });
    const plan1 = generateChunkPlan({ runSeed: cleanSeed, chunkIndex: 1, entryX: plan0.exitX, biomeOverride: devBiomeOverride });
    activeChunkPlans.set(-1, planBehind);
    activeChunkPlans.set(0, plan0);
    activeChunkPlans.set(1, plan1);

    state.currentBiomeLabel = plan0.biomeLabel;
    state.southClampRow = Math.min(3616, planBehind.southRow - 160);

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

  if (isEditorMode) {
    spawner.spawnGoblinTrader(0);
    spawner.spawnInitialEnemies();
    spawner.spawnTestDummy();
  } else {
    const urlSeedRaw = new URLSearchParams(location.search).get("seed");
    const parsedSeed = urlSeedRaw ? Number.parseInt(urlSeedRaw.replace(/^#/, ""), 16) : Number.NaN;
    const initialSeed = Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed >>> 0 : createRunSeed();
    mountInitialProceduralRoad(initialSeed);
  }
  if (state.mode === "dev") {
    const side = hero.x > worldMaxX - 120 ? -56 : 56;
    spawnDevAltarNear(hero.x + side, hero.z + 26);
  }

  setLoadProgress(0.74, "Dressing characters & gear…");
  await spawner.composeAllHumanSheets();

  const hud = createHudSystem(state, vfx);
  layoutSyncHook = () => {
    hud.syncHudOffset();
    hud.syncDevScaleUI();
  };
  hud.bindDevResChanged(updateResButton);
  hud.syncDevScaleUI();

  resBtn.onclick = () => {
    sfx.play("ui_click");
    const info = stepResolution();
    updateResButton();
    hud.showToast(`Res ${info.artWidth}×${info.artHeight} (${info.scale}×)`, 1.5);
  };

  weatherBtn.textContent = weather.getButtonLabel();
  weatherBtn.onclick = () => {
    weather.stepMode(state.time);
    const lbl = weather.getButtonLabel();
    weatherBtn.textContent = lbl;
    sfx.play("ui_click");
    hud.showToast(lbl, 1.8);
  };

  const inventory = createInventoryUI({
    mount: viewport,
    equipped: hero.equipped,
    equippedEnchants: (hero.equippedEnchants ??= {}),
    bag: state.bag,
    sheet: hero.sheet!,
    getDiscoveryCtx: () => getDiscoveryCtx(state),
    getHeroStats: () => getLiveHeroStats(state),
    onChange: () => {
      recalcHeroCaps(state, true);
      hud.updateBagLabel();
      hud.updateRunHud();
      void hero.sheet!.compose(hero.equipped, 0, hero.equippedEnchants);
    },
    onGoldChange: delta => {
      hud.setGold(state.gold + delta);
      hud.updateRunHud();
    },
    onConsume: hud.handleInventoryConsume,
    onDropItem: (itemId, count, parcels, meta) => {
      const label = ITEMS[itemId]?.name ?? CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
      spawner.spawnDropsAroundHero(itemId, count, 600, parcels, meta);
      sfx.play("equip_gear", 0.55);
      hud.showToast(`Dropped ${tm.esc(label)}${count > 1 ? ` ×${count}` : ""}`, 1.5, getItemIcon(itemId));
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
    },
    onBlockedAction: msg => hud.showToast(msg, 1.8),
    onAutoSell: (unitsSold, goldEarned) => {
      sfx.play("coin_pickup");
      vfx.spawnBurst(hero.x, hero.z, new Color4(1, 0.86, 0.28, 1), 22, 16, new Color4(1, 0.98, 0.78, 1));
      vfx.spawnBurst(goblinTrader.x, goblinTrader.z, new Color4(1, 0.86, 0.28, 1), 16, 14, new Color4(1, 0.98, 0.78, 1));
      vfx.spawnFloatingText(hero.x, 44, hero.z, `+${goldEarned}G`, "gold");
      hud.showToast(STRINGS.camp.autoSold(unitsSold, goldEarned), 2.6, "./hud/goblin-trader.png");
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
        return true;
      }
      if (state.flaskCostLvl >= FLASK_COST_TIERS.length - 1) return false;
      state.flaskCostLvl++;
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
        return true;
      }
      if (state.lanternEffLvl >= LANTERN_EFF_TIERS.length - 1) return false;
      state.lanternEffLvl++;
      return true;
    },
  });

  const camp = createCampSystem({
    state,
    vfx,
    inventory,
    spillOverflowToGround: spawner.spillOverflowToGround,
    onBagAndHudChanged: () => {
      hud.updateBagLabel();
      hud.updateRunHud();
    },
    closeStatPopups: hud.closeStatPopups,
    hideMenuPop: hud.hideMenuPop,
    syncHudOffset: hud.syncHudOffset,
    syncSmartUI: hud.syncSmartUI,
    showToast: hud.showToast,
  });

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
    onLeaveCampForCombat: camp.leaveCampForAction,
    onPermadeath: () => {
      state.pendingLocationCue = null;
      hud.hideLocationReveal();
      woodcutting.close();
      mining.close();
      prayer.close();
      cancelGathering();
      camp.closeAllPopupsForce();
      inventory.close();
      hud.closeStatPopups();
      hud.showPermadeathModal();
    },
    isRunOver: hud.isRunOver,
  });

  // Extensible herb drop hook table (Dry Grass base + future alchemy herbs).
  const HERB_BONUS_HOOKS: readonly { id: string; chance: number }[] = [];

  function grantGatheredLoot(itemId: string, qty: number) {
    const { added, spilled } = state.bag.addOrSpill(itemId, qty, spawner.spillOverflowToGround);
    if (added > 0) {
      const ico = getItemIcon(itemId);
      if (ico) {
        for (let i = 0; i < added; i++) hud.showLootToast(ico, 1.45);
      }
      hud.updateBagLabel();
      hud.updateRunHud();
      if (inventory.isOpen()) inventory.refresh();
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
    },
    onStrike: (node, quality) => {
      hero.dir = face(node.x - hero.x, node.z - hero.z);
      if (hero.equipped.weapon1 || hero.equipped.weapon2) {
        const pickHand: "w1" | "w2" =
          isPickaxeTool(hero.equipped.weapon1) ? "w1" : isPickaxeTool(hero.equipped.weapon2) ? "w2" : "w1";
        hero.lastSwing = { hand: pickHand, kind: "slam", startedAt: state.time, duration: 0.3 };
        if (hero.action === "attack1" || hero.action === "attack2") hero.action = "idle";
      } else {
        hero.action = "attack1";
        hero.start = state.time;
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
    },
    onSwing: (node, quality) => {
      hero.dir = face(node.x - hero.x, node.z - hero.z);
      if (hero.equipped.weapon1 || hero.equipped.weapon2) {
        const axeHand: "w1" | "w2" =
          hero.equipped.weapon1 && (hero.equipped.weapon1.startsWith("weapon-axe") || hero.equipped.weapon1 === "weapon-hatchet")
            ? "w1"
            : hero.equipped.weapon2
              ? "w2"
              : "w1";
        hero.lastSwing = { hand: axeHand, kind: "slash", startedAt: state.time, duration: 0.34 };
        if (hero.action === "attack1" || hero.action === "attack2") hero.action = "idle";
      } else {
        hero.action = "attack1";
        hero.start = state.time;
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
      hud.showToast(`${tm.gold(def.title)} ${tm.sep} ${tm.sp(`10m (${ownedNow}/3)`)}`, 2.8, def.icon);
      hud.updateRunHud();
      if (inventory.isOpen()) inventory.refresh();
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

  const GATHER_META: Record<HarvestKind, { dur: number; icon: () => string; col: string; liftPx: number; title: string }> = {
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
      icon: () => "./equipment/icons/weapon-pickaxe.png",
      col: "#ffcf58",
      liftPx: 28,
      title: "Tap to mine Ore Vein",
    },
    shrine: {
      dur: 0,
      icon: () => "./hud/gather-pray.png",
      col: "#ffe078",
      liftPx: 32,
      title: "Tap to pray at Altar",
    },
  };

  let cachedNearbyGatherNodes: HarvestNodeView[] = [];
  let nextGatherScanAt = 0;
  let lastScanHadAxe = false;
  let lastScanHadPickaxe = false;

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
    return {
      x: Math.max(26, Math.min(worldMaxX - 26, node.x + side * 14)),
      z: clampPlayZ(node.z - 3, 26),
      reach: 14,
    };
  }

  function projectNodeToViewport(wx: number, wz: number, liftPx: number): { x: number; y: number } | null {
    if (!camera.orthoRight || !camera.orthoTop) return null;
    const vp = getCachedViewportRect();
    if (vp.width <= 0 || vp.height <= 0) return null;
    const u = 0.5 + (wx - state.lastCamX) / (2 * camera.orthoRight);
    const dy = (wz - state.lastCamZ) * Math.SQRT1_2 + liftPx;
    const v = 0.5 - dy / (2 * camera.orthoTop);
    return { x: u * vp.width, y: v * vp.height };
  }

  hud.bindGatherPopTap((chunkId, localNodeIdx) => {
    if (state.paused || inventory.isOpen() || woodcutting.isOpen() || mining.isOpen() || prayer.isOpen() || hud.isRunOver() || !hero.hp) return;
    const node = getHarvestNode({ chunkId, localNodeIdx });
    if (!node) return;
    if (node.kind === "tree" && !playerHasAxe()) return;
    if (node.kind === "ore_vein" && !playerHasPickaxe()) return;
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
    onEnterDevMode: () => {
      const side = hero.x > worldMaxX - 120 ? -56 : 56;
      const altar = spawnDevAltarNear(hero.x + side, hero.z + 26);
      if (altar) {
        nextGatherScanAt = 0;
        vfx.spawnBurst(
          altar.x,
          altar.z,
          new Color4(1.0, 0.88, 0.42, 1),
          18,
          16,
          new Color4(1.0, 0.98, 0.85, 1),
          true
        );
      }
    },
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
      mountProceduralChunk(slotForChunk(aheadIdx), nextAhead, curPlan.forestShade, false, curPlan.biome);
      fire.sync(fires);
      spawner.spawnChunkEntities(nextAhead);
    }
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
  hud.setGold(25);
  inventory.setLevel(state.level);
  inventory.setCanEquip(state.mode === "dev");
  inventory.setCanTrade(state.mode === "dev");
  recalcHeroCaps(state, false);
  hero.hp = hero.maxHp;
  state.ep = state.maxEp;
  hud.updateBagLabel();
  hud.updateRunHud();

  let wasWellFed = false;

  function resetBotRun() {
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
    state.tradingWithGoblin = false;
    woodcutting.close();
    mining.close();
    prayer.close();
    cancelGathering();
    steerCampTarget = null;
    leftCampBlockFire = null;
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
    inventory.setBagCapacity(DEFAULT_BAG_CAPACITY);
    hud.setPaused(false);
    for (const k of Object.keys(hero.equipped) as (keyof EquippedMap)[]) delete hero.equipped[k];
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
    hero.dir = "north";
    hero.action = "idle";
    hero.start = state.time;
    hero.next = state.time;
    resetActorRuntimeState(state, hero);
    hud.updateBagLabel();
    hud.updateRunHud();
    inventory.refresh();
    sfx.onNewRun();
    sfx.play("ui_click");
    void hero.sheet!.compose(hero.equipped, 0, hero.equippedEnchants);
    hud.showToast(STRINGS.run.newBot);
  }
  hud.onNewBotClick(resetBotRun);

  window.addEventListener("keydown", e => {
    if (e.key === "i" || e.key === "I" || e.key === "Tab") {
      e.preventDefault();
      sfx.play("ui_click");
      camp.closeNonBusyPopups();
      hud.closeStatPopups();
      hud.toggleBagWithContext();
    } else if (e.key === "p" || e.key === "P") {
      if (!inventory.isOpen() && !hud.isRunOver() && !hud.isUnlockPopupOpen()) {
        sfx.play("ui_click");
        state.unlockAutoPaused = false;
        hud.setPaused(!state.paused);
      }
    } else if (e.key === "Escape") {
      if (woodcutting.isOpen()) {
        woodcutting.close();
        return;
      }
      if (mining.isOpen()) {
        mining.close();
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

  function handleCleanCanvasTap(clientX: number, clientY: number, fallbackPt: ReturnType<typeof pickTerrainPoint>) {
    if (state.paused || inventory.isOpen() || woodcutting.isOpen() || mining.isOpen() || prayer.isOpen() || hud.isRunOver() || !hero.hp) return;
    const p = pickTerrainPoint(clientX, clientY) ?? fallbackPt;
    if (!p) return;

    cancelGathering();
    steerCampTarget = null;

    let tappedEnemy = null as Actor | null;
    const cScaleTap = getCreatureScaleInfo();
    let bestDist = 28 * Math.max(1, Math.min(2.2, cScaleTap.scaleFactor * 0.85));
    spawner.forEachEnemyNearZ(p.z, 64, en => {
      if (en.hp <= 0 || en.friendly) return;
      const d = Math.hypot(en.x - p.x, (en.z - p.z) * Math.SQRT1_2);
      if (d < bestDist) {
        bestDist = d;
        tappedEnemy = en;
      }
    });

    if (state.mode === "dev") {
      if (tappedEnemy) {
        if (state.eating) cancelEatingFood(state);
        state.priorityTarget = tappedEnemy;
        if (state.pendingSpecial) state.pendingSpecial.target = tappedEnemy;
        const bowNow = isBow(hero.equipped.weapon1) && state.bag.snapshot().arrowCount > 0;
        const reachNow = bowNow
          ? getBowTiming(hero.equipped.weapon1).range
          : hasBasicAttackAoe(hero.equipped.weapon1)
            ? 28
            : 24;
        const curD = distTo(hero, tappedEnemy);
        if (curD > reachNow - 3) {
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
      state.priorityTarget = tappedEnemy;
      if (state.pendingSpecial) state.pendingSpecial.target = tappedEnemy;
      state.steerTarget = null;
      sfx.play("ui_click", 0.7);
      hud.showToast(STRINGS.combat.priorityTarget(tappedEnemy.name.replace(/\s+\d+$/, "")), 1.4);
      return;
    }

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
    if (tappedCamp) {
      leftCampBlockFire = null;
      steerCampTarget = tappedCamp;
      const travelDist = Math.hypot(hero.x - p.x, (hero.z - p.z) * Math.SQRT1_2);
      state.steerUntil = state.time + Math.max(2.4, travelDist / 32 + 1.8);
    } else {
      state.steerUntil = state.time + 1.45;
    }
  }

  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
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
    if (prayer.isOpen()) {
      if (!prayer.isDrawing()) {
        sfx.play("ui_click", 0.55);
        prayer.close();
      }
      return;
    }
    if (hud.handleCanvasTapDismiss()) return;
    if (camp.handleCanvasTapDismiss()) return;
    if (state.paused || inventory.isOpen() || hud.isRunOver() || !hero.hp) return;

    cachedVpRect = viewport.getBoundingClientRect();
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
    const initCz = clampCameraZ(hero.z);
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
    addBagItem: (id: string, parcel?: ContainerParcel, meta?: Record<string, unknown>) =>
      inventory.addItem(id, parcel, meta),
    getBagCapacity: () => inventory.getBagCapacity(),
    addGold: (delta: number) => {
      const bonus =
        delta > 0 && hasBuff(state, "prayer_fortune")
          ? Math.max(delta + 1, Math.round(delta * (1 + PRAYER_FORTUNE_XP_GOLD_MULT)))
          : delta;
      hud.setGold(state.gold + bonus);
    },
    updateBagLabel: hud.updateBagLabel,
    showToast: hud.showToast,
    showLootToast: hud.showLootToast,
  };

  const activeNpcTelegraphs: { caster: Actor; cast: NpcSpecialCast }[] = [];

  engine.runRenderLoop(() => {
    const t0 = performance.now();
    const rawDt = Math.min(desktopPointer.matches ? 0.15 : 0.07, engine.getDeltaTime() / 1000);
    const dt = state.paused ? 0 : rawDt;
    state.time += dt;
    const time = state.time;

    tickProceduralGroundPainter();

    if (!isEditorMode) {
      const curPlan = activeChunkPlans.get(state.currentChunkIndex);
      const curHeroRow = rowFromZ(hero.z);
      if (curPlan && curHeroRow <= curPlan.northRow) {
        const oldBehindIdx = state.currentChunkIndex - 1;
        state.currentChunkIndex += 1;
        state.stretch = 1 + Math.floor(state.currentChunkIndex / 3);
        activeChunkPlans.delete(oldBehindIdx);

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
        const newAhead = generateChunkPlan({
          runSeed: state.runSeed,
          chunkIndex: newAheadIdx,
          branchId: defaultOpt ? defaultOpt.branchId : "main",
          branchKind: defaultOpt ? defaultOpt.kind : "main",
          entryX: defaultOpt ? defaultOpt.targetX : newCur.exitX,
          unchosenForkExits,
          biomeOverride: devBiomeOverride,
        });
        activeChunkPlans.set(newAheadIdx, newAhead);
        mountProceduralChunk(slotForChunk(newAheadIdx), newAhead, newCur.forestShade, false, newCur.biome);
        fire.sync(fires);
        spawner.spawnChunkEntities(newAhead);

        if (newCur.weirdEvent) {
          const meta = CROSSROAD_TOAST_STYLE.mystery;
          hud.showToast(meta.fmt(newCur.weirdEvent.title), 2.0, meta.icon);
        } else if (newCur.branchKind !== "main") {
          const meta = CROSSROAD_TOAST_STYLE[newCur.branchKind];
          hud.showToast(meta.fmt(newCur.branchLabel), 1.65, meta.icon);
        }
      }

      // Silent Z-coordinate rebase every ~20,000 units (exact multiple of BUCKET_Z = 512, zero visual jump).
      if (hero.z >= 20000 && !woodcutting.isOpen() && !mining.isOpen() && !prayer.isOpen()) {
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

    const heroBowArmed = isBow(hero.equipped.weapon1) && state.bag.snapshot().arrowCount > 0;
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
    if (!state.paused && dt > 0) {
      combat.tickBowShot();
      projectiles.tick(dt);
      hud.tickHordeStress(dt);
      if (hud.isHordeStressActive() && hero.hp > 0 && hero.hp < hero.maxHp * 0.35) {
        hero.hp = Math.round(hero.maxHp * 0.65);
        state.ep = Math.max(state.ep, Math.round(state.maxEp * 0.6));
      }
    }

    let heroThreatNearby = false;
    if (hero.hp > 0 && !state.atCamp) {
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
    const heroSpeed = hero.sprinting ? heroSprintSpeed : heroJogSpeed;
    hero.animScale = hero.sprinting
      ? Math.min(1.45, heroSprintSpeed / 92)
      : Math.min(1.15, (heroJogSpeed / 92) * 1.25);

    let heroRunning = false;
    let combatTarget = null as Actor | null;

    const invOpen = inventory.isOpen();
    if (!invOpen) state.tradingWithGoblin = false;
    const hasAxeNow = playerHasAxe();
    const hasPickaxeNow = playerHasPickaxe();
    if (!hasAxeNow) {
      if (woodcutting.isOpen()) woodcutting.close();
      if (pendingGather?.kind === "tree") cancelGathering();
    }
    if (!hasPickaxeNow) {
      if (mining.isOpen()) mining.close();
      if (pendingGather?.kind === "ore_vein") cancelGathering();
    }
    if (invOpen || camp.isAnyPopupBlockingSpacebar()) {
      if (woodcutting.isOpen()) woodcutting.close();
      if (mining.isOpen()) mining.close();
      if (prayer.isOpen()) prayer.close();
      if (pendingGather) cancelGathering();
    }
    const hostileThreat = !state.paused && hero.hp > 0 ? hasActiveHostileThreat() : false;
    if (!state.paused && dt > 0) {
      if (hostileThreat) {
        if (woodcutting.isOpen()) woodcutting.close();
        if (mining.isOpen()) mining.close();
        if (prayer.isOpen()) {
          prayer.close();
          hud.showToast("Prayer interrupted!", 1.4);
        }
        if (pendingGather) cancelGathering();
      }
      woodcutting.tick(dt);
      mining.tick(dt);
      prayer.tick(dt);
    }
    camp.tickCampAndCooking(dt, hud.isRunOver());

    // Advance active single-tap walk-and-gather / tree woodcutting / ore mining / altar prayer before standard auto-run movement.
    let gatheringHandledMove = false;
    if (hero.hp > 0 && !state.paused && !heroStunned) {
      if (woodcutting.isOpen() || mining.isOpen() || prayer.isOpen()) {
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
            heroRunning = spawner.move(hero, stand.x, stand.z, heroSpeed, dt);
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

    state.bowKiteHold = false;
    if (hero.hp > 0 && !state.paused && !gatheringHandledMove && !heroStunned) {
      if (
        state.mode !== "dev" &&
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
          heroRunning = spawner.move(hero, state.campTarget.x, state.campTarget.z, heroSpeed, dt);
          if (!heroRunning) state.campTarget = null;
        }
        if (!fireAnchor || !camp.isInsideCampZone(fireAnchor, hero.x, hero.z, 4)) {
          leftCampBlockFire = fireAnchor ?? null;
          camp.leaveCampForAction();
          hud.showToast(STRINGS.camp.leftCamp, 1.4);
        }
      } else if (camp.hasCampUiHold(invOpen)) {
        heroRunning = false;
      } else if (state.bowShot && state.bowShot.phase !== "recover" && !(state.mode === "dev" && state.devTarget !== null)) {
        combatTarget = state.bowShot.target;
        const reach = combat.bowShotRange(state.bowShot);
        heroRunning =
          distTo(hero, state.bowShot.target) > reach
            ? spawner.move(hero, state.bowShot.target.x, state.bowShot.target.z, heroSpeed * 0.6, dt)
            : false;
        if (heroRunning) hero.dir = face(state.bowShot.target.x - hero.x, state.bowShot.target.z - hero.z);
      } else if (state.pendingSpecial) {
        const pAb = handAbility(state, state.pendingSpecial.hand);
        if (!pAb) {
          state.pendingSpecial = null;
        } else {
          combatTarget = state.pendingSpecial.target;
          const d = distTo(hero, state.pendingSpecial.target);
          if (d <= pAb.range) {
            combat.triggerWeaponSpecial(state.pendingSpecial.hand);
          } else {
            heroRunning = spawner.move(hero, state.pendingSpecial.target.x, state.pendingSpecial.target.z, heroSpeed, dt);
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
            camp.isInsideCampZone(targetFire, hero.x, hero.z, 4)
          ) {
            const dest = state.steerTarget;
            steerCampTarget = null;
            camp.enterCampRest(false, targetFire);
            if (distTo(hero, dest) > 8 && camp.isInsideCampZone(targetFire, dest.x, dest.z, 4)) {
              state.campTarget = dest;
              heroRunning = spawner.move(hero, dest.x, dest.z, heroSpeed, dt);
            }
          }
          if (state.steerTarget) {
            const dSteer = distTo(hero, state.steerTarget);
            if (time >= state.steerUntil || dSteer < 8) {
              state.steerTarget = null;
              steerCampTarget = null;
            } else {
              heroRunning = spawner.move(hero, state.steerTarget.x, state.steerTarget.z, heroSpeed, dt);
            }
          }
        }

        if (!state.steerTarget && !state.atCamp && !camp.hasCampUiHold(invOpen)) {
          if (state.priorityTarget && distTo(hero, state.priorityTarget) <= 180) {
            combatTarget = state.priorityTarget;
          } else {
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
            if (d > heroRange - 2) {
              heroRunning = spawner.move(hero, combatTarget.x, combatTarget.z, heroSpeed, dt);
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

    const heroRow = rowFromZ(hero.z);
    if (state.mode === "play" && heroRow < state.lastRow) {
      state.distanceMeters += (state.lastRow - heroRow) / 16;
      state.lastRow = heroRow;
    } else if (heroRow > state.lastRow + 400) {
      state.lastRow = heroRow;
    }

    const { dist: campDist, spot: nearestFireSpot } = camp.nearestCampfireDist();
    spawner.beginActorFrame();
    const nearTrader = spawner.tickGoblinTrader(dt, invOpen);
    if (nearTrader && !state.paused && hero.hp > 0) {
      inventory.tryAutoSellNearTrader();
    }
    camp.syncCampBar(campDist, nearestFireSpot, nearTrader, invOpen, hud.hudChanged);

    const inColdCampMenu = camp.isInColdCampMenu(campDist, invOpen);
    const crowdSpreadActive = spawner.getHordeStats().visibleMobs > 12;
    let nearestInRange = null as Actor | null;
    let nearestDist = Infinity;
    activeNpcTelegraphs.length = 0;
    spawner.tickActiveEnemies(en => {
      if (!en.hp && en.respawnAt && time >= en.respawnAt) {
        spawner.respawnDormantEnemy(en);
      }

      const d = distTo(hero, en);
      const mobSlowMult = time < en.slowUntil ? en.slowFactor : 1;
      const mobBaseMove = en.actorStats ? en.actorStats.moveSpeed : en.baseSpeed + en.equipStats.speed * 2;
      const mobSprintSpeed = mobBaseMove * mobSlowMult;
      const mobJogSpeed = mobSprintSpeed * 0.6;
      const canAggro = en.hp > 0 && hero.hp > 0 && !state.paused && !state.atCamp;
      const provokeRange = en.isStressMob ? 640 : 320;
      const inAggro =
        !en.isTestDummy &&
        canAggro &&
        ((!inColdCampMenu && d <= en.aggro) || (time < en.provokedUntil && d <= provokeRange));

      const enemyAct = !state.paused
        ? combat.tickEnemyCombat(en, d, canAggro, inAggro, dt, activeNpcTelegraphs)
        : { blocksMove: true, blocksMelee: true };

      let moving = false;
      if (inAggro) {
        en.sprinting = !enemyAct.blocksMove;
        en.wandering = false;
        en.animScale = Math.min(1.4, mobSprintSpeed / Math.max(24, en.baseSpeed));
        if (!enemyAct.blocksMove) {
          if (crowdSpreadActive && (en.uid & 7) !== 0) {
            const slotAng = (en.uid * 2.39996323) % (Math.PI * 2);
            const slotRad = 22 + (en.uid % 13) * 6.5;
            const goalX = Math.max(28, Math.min(worldMaxX - 28, hero.x + Math.cos(slotAng) * slotRad));
            const goalZ = clampPlayZ(hero.z + Math.sin(slotAng) * slotRad * Math.SQRT2, 28);
            const dGoal = Math.hypot(en.x - goalX, (en.z - goalZ) * Math.SQRT1_2);
            moving = dGoal > 5 && spawner.move(en, goalX, goalZ, mobSprintSpeed, dt);
            if (!moving) en.dir = face(hero.x - en.x, hero.z - en.z);
          } else {
            moving = d > 22 && spawner.move(en, hero.x, hero.z, mobSprintSpeed, dt);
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
      if (canAggro && !enemyAct.blocksMelee && d <= 24) {
        combat.strike(en, hero, en.baseDmg, time);
      }
      if (en.hp > 0 && hero.hp > 0 && !state.atCamp && d <= heroRange) {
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
      spawner.draw(en, time, state, dt);
    });
    vfx.syncNpcTelegraphs(activeNpcTelegraphs);

    if (
      hero.hp > 0 &&
      !state.paused &&
      !heroStunned &&
      !state.atCamp &&
      !state.steerTarget &&
      !gatheringHandledMove &&
      nearestInRange
    ) {
      if (heroBowArmed) {
        const devWalkSkip = state.mode === "dev" && state.devTarget !== null;
        const devUntargetedDummy =
          state.mode === "dev" && Boolean(nearestInRange.isTestDummy) && state.priorityTarget !== nearestInRange;
        const passiveTarget =
          nearestInRange !== state.priorityTarget &&
          distTo(hero, nearestInRange) > nearestInRange.aggro &&
          time >= nearestInRange.provokedUntil;
        const lootFirst = state.mode === "play" && passiveTarget && spawner.findNearestDrop(230) !== null;
        if (
          !devWalkSkip &&
          !devUntargetedDummy &&
          !state.bowShot &&
          !state.bowKite &&
          !state.bowKiteHold &&
          time >= state.bowReadyAt &&
          !lootFirst
        ) {
          combat.startBowShot(nearestInRange);
        }
      } else {
        combat.strike(hero, nearestInRange, hero.baseDmg, time);
      }
    }

    if (hero.hp > 0 && !state.paused) {
      combat.tickActorStatuses(hero, dt, time);
      if (hero.hp <= 0) {
        cancelEatingFood(state);
      }
    }

    if (hero.hp > 0 && !state.paused) {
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
            let removed = 0;
            if (slotUid !== undefined && state.bag.findByUid(slotUid)?.id === itemId) {
              removed = state.bag.removeByUid(slotUid, 1);
            }
            if (removed <= 0) {
              removed = state.bag.removeById(itemId, 1);
            }
            if (removed > 0 && def?.isFood) {
              const hpRate = def.foodRegenHpPerSec ?? 0;
              const epRate = def.foodRegenEpPerSec ?? 0;
              state.foodRegenHpRate = hpRate;
              state.foodRegenEpRate = epRate;
              state.foodRegenIcon = def.icon;
              applyBuff(state, "food_regen", FOOD_REGEN_DURATION_SEC);
              const grantedWellFed = Boolean(def.grantsWellFed);
              if (grantedWellFed) {
                applyBuff(state, "well_fed", WELL_FED_DURATION_SEC);
                wasWellFed = true;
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
              hud.showToast(
                STRINGS.camp.mealRegen(hpRate, epRate, grantedWellFed),
                grantedWellFed ? 2.4 : 1.8,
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
    let cz = clampCameraZ(hero.z);
    state.lastCamX = cx;
    state.lastCamZ = cz;
    if (state.shakeMag > 0.05 && !state.paused) {
      cx += (Math.random() * 2 - 1) * state.shakeMag;
      cz += (Math.random() * 2 - 1) * state.shakeMag;
      state.shakeMag = Math.max(0, state.shakeMag - rawDt * 22);
    }
    const tScenery0 = performance.now();
    followCamera(cx, cz);
    trackSun(cx, cz);
    animateScenery(time, cx, cz, hero.x, hero.z);
    const tScenery1 = performance.now();

    spawner.tickCoinHudIcon(time);
    spawner.tickDrops(dropCallbacks);

    if (hero.hp > 0 && !hud.isUnlockPopupOpen()) {
      if (state.bag.has("loot-lantern") && !state.seenTutorials.has("lantern")) {
        hud.maybeShowItemTutorial("loot-lantern");
      } else if (state.bag.has("loot-gold-shot") && !state.seenTutorials.has("goldShots")) {
        hud.maybeShowItemTutorial("loot-gold-shot");
      }
    }

    const skyState = fire.getSkyState();

    // Improvised Lantern: auto-lights mid-evening (1 Kindling/Wood Scraps) and passively burns Lard at night
    // (pausing Lard burn while resting beside a lit campfire).
    if (!state.paused && hero.hp > 0) {
      const ownsLantern = state.bag.has("loot-lantern");
      const isEveningOrNight = skyState.nightFactor >= 0.45;
      const isDaytime = skyState.nightFactor < 0.25;
      if (!ownsLantern || isDaytime) {
        if (state.lanternLit) state.lanternLit = false;
        if (isDaytime) state.lanternWarnedNight = false;
      } else if (isEveningOrNight && !state.lanternLit) {
        const hasLard = state.bag.has("loot-lard");
        const kindlingOrder = [
          "loot-wood-scraps",
          "loot-dry-grass",
          "loot-scraps",
          "loot-scraps-2",
          "loot-scraps-3",
        ] as const;
        const kindlingId = kindlingOrder.find(id => state.bag.has(id));
        if (hasLard && kindlingId) {
          state.bag.removeById(kindlingId, 1);
          state.lanternLit = true;
          state.lanternBurnSec = 0;
          state.lanternWarnedNight = false;
          sfx.playFireLight();
          hud.showToast("Lantern lit", 1.8, "./equipment/icons/loot-lantern.png");
          if (inventory.isOpen()) inventory.refresh();
          hud.updateRunHud();
        } else if (!state.lanternWarnedNight) {
          state.lanternWarnedNight = true;
          hud.showToast(
            hasLard ? "Lantern needs Kindling to light" : "Lantern needs Lard fuel",
            2.1,
            "./equipment/icons/loot-lantern.png"
          );
        }
      } else if (state.lanternLit && dt > 0) {
        const restingAtLitCamp = Boolean(
          state.atCamp && state.activeCampFire && state.activeCampFire.burnRemaining > 0
        );
        if (!restingAtLitCamp) {
          if (!state.bag.has("loot-lard")) {
            state.lanternLit = false;
            hud.showToast("Lantern out of Lard", 2.0, "./equipment/icons/loot-lard.png");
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
      lanternRadius: activeLanternRad,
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
      alive: hero.hp > 0,
      rainIntensity: weatherState.rainIntensity,
      stormIntensity: weatherState.stormIntensity,
    });

    const tHud0 = performance.now();
    // Spawn sparse floating gather pop-ups over nearby curated props out of combat (<= 3 at once; Z-bucketed 10 Hz scan).
    if (
      hero.hp > 0 &&
      !state.paused &&
      !invOpen &&
      !woodcutting.isOpen() &&
      !mining.isOpen() &&
      !prayer.isOpen() &&
      !camp.isAnyPopupBlockingSpacebar() &&
      !hud.isRunOver() &&
      !hostileThreat
    ) {
      if (hasAxeNow !== lastScanHadAxe || hasPickaxeNow !== lastScanHadPickaxe) {
        lastScanHadAxe = hasAxeNow;
        lastScanHadPickaxe = hasPickaxeNow;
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
          hasPickaxeNow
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
        const pt = projectNodeToViewport(node.x, node.z, meta.liftPx);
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
          iconUrl: meta.icon(),
          opacity,
          active: isActive,
          channeling: isChanneling,
          progress: isChanneling && pendingGather ? pendingGather.channelProgress : 0,
          colorHex: meta.col,
          title: meta.title,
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
    if (!isEditorMode && state.pendingLocationCue && !state.paused && hero.hp > 0 && heroRunning) {
      const cue = state.pendingLocationCue;
      cue.runSec += dt;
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
      xr &&
        activePlan &&
        !state.atCamp &&
        !woodcutting.isOpen() &&
        !mining.isOpen() &&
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
    fire.update(time, weatherState, {
      lit: state.lanternLit && state.bag.has("loot-lantern") && hero.hp > 0,
      x: hero.x,
      z: hero.z,
      radius: lanternLightRadius(state),
    });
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
