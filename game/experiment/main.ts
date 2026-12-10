import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { sfx } from "./audio";
import { SPRITE_FIRE_COLD, createCampSystem } from "./camp";
import { createCombatSystem } from "./combat";
import { STRINGS } from "./data/strings";
import {
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  type EquippedMap,
  ITEMS,
  LOOT,
  getBowTiming,
  getItemIcon,
  isBow,
} from "./equipment";
import { campfire } from "./fire";
import { road } from "./ground";
import { createHudSystem } from "./hud";
import { createInventoryUI } from "./inventory";
import {
  TRADER_WALK_SPEED,
  createActorFactory,
  createSpawnerSystem,
  preloadActorAndDropTextures,
} from "./spawner";
import {
  type Actor,
  STARTER_BAG,
  applyBuff,
  clearAllBuffs,
  createRunState,
  distTo,
  face,
  getDiscoveryCtx,
  getLiveHeroStats,
  handAbility,
  isAttack,
  recalcHeroCaps,
  resetActorRuntimeState,
  resetHeroCombatTransientState,
} from "./state";
import { createEmptyAllocation } from "./stats";
import { createVfxSystem } from "./vfx";
import { createWeatherSystem } from "./weather";
import {
  MAP_MIN_ROW,
  camera,
  canvas,
  depth,
  desktopPointer,
  engine,
  followCamera,
  getResolutionInfo,
  randomizeCampfires,
  resize,
  scene,
  setupWorld,
  stepResolution,
  sunShadows,
  terrains,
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

function updateResButton() {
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

// Keep mobile screens awake while visible (Screen Wake Lock API).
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
  randomizeCampfires();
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
    equipped: { weapon1: "weapon-club-0" },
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
  spawner.spawnGoblinTrader(0);
  spawner.spawnInitialEnemies();

  setLoadProgress(0.74, "Dressing characters & gear…");
  await spawner.composeAllHumanSheets();

  const hud = createHudSystem(state, vfx);
  layoutSyncHook = () => hud.syncHudOffset();

  resBtn.onclick = () => {
    sfx.play("ui_click");
    const info = stepResolution();
    updateResButton();
    hud.showToast(`Resolution: ${info.artWidth}×${info.artHeight} (${info.scale}× integer scale)`);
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
    bag: state.bag,
    sheet: hero.sheet!,
    getDiscoveryCtx: () => getDiscoveryCtx(state),
    getHeroStats: () => getLiveHeroStats(state),
    onChange: () => {
      recalcHeroCaps(state, true);
      hud.updateBagLabel();
      hud.updateRunHud();
      void hero.sheet!.compose(hero.equipped);
    },
    onGoldChange: delta => {
      hud.setGold(state.gold + delta);
      hud.updateRunHud();
    },
    onConsume: hud.handleInventoryConsume,
    onDropItem: (itemId, count) => {
      const label = ITEMS[itemId]
        ? `${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`
        : (CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId);
      spawner.spawnDropsAroundHero(itemId, count, 600);
      sfx.play("equip_gear", 0.55);
      hud.showToast(`Dropped ${label}${count > 1 ? ` ×${count}` : ""}`, 1.8, getItemIcon(itemId));
    },
    onOverflowDrop: spawner.spillOverflowToGround,
    onBlockedAction: msg => hud.showToast(msg, 1.8),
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
    inventory,
    setGold: hud.setGold,
    updateBagLabel: hud.updateBagLabel,
    updateRunHud: hud.updateRunHud,
    showToast: hud.showToast,
    openSpChoiceUI: hud.openSpChoiceUI,
    onLeaveCampForCombat: camp.leaveCampForAction,
    onPermadeath: () => {
      camp.closeAllPopupsForce();
      inventory.close();
      hud.closeStatPopups();
      hud.showPermadeathModal();
    },
    isRunOver: hud.isRunOver,
  });

  hud.bindInteractiveSystems({ inventory, camp });
  hud.setGold(25);
  inventory.setLevel(state.level);
  inventory.setCanEquip(false);
  recalcHeroCaps(state, false);
  hero.hp = hero.maxHp;
  state.ep = state.maxEp;
  hud.updateBagLabel();
  hud.updateRunHud();

  function resetBotRun() {
    hud.hidePermadeathModal();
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
    state.rescueUsedStretch = 0;
    state.tradingWithGoblin = false;
    camp.closeAllPopupsForce();
    inventory.close();
    inventory.setCanEquip(false);
    inventory.setCanTrade(false);
    randomizeCampfires();
    spawner.spawnGoblinTrader(state.time);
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
    applyBuff(state, "invuln", 1.5);
    for (const k of Object.keys(hero.equipped) as (keyof EquippedMap)[]) delete hero.equipped[k];
    hero.equipped.weapon1 = "weapon-club-0";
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
    hero.x = road(3380);
    hero.z = depth(3380);
    hero.dir = "north";
    hero.action = "idle";
    hero.start = state.time;
    hero.next = state.time;
    resetActorRuntimeState(state, hero);
    spawner.respawnAllEnemies(1);
    hud.updateBagLabel();
    hud.updateRunHud();
    inventory.refresh();
    sfx.onNewRun();
    sfx.play("ui_click");
    void hero.sheet!.compose(hero.equipped);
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
      if (hud.handleEscapeKey()) return;
      if (camp.handleEscapeKey()) return;
      if (inventory.isOpen()) inventory.close();
    } else if (
      e.code === "Space" &&
      !inventory.isOpen() &&
      !camp.isAnyPopupBlockingSpacebar() &&
      !state.paused &&
      !hud.isRunOver()
    ) {
      e.preventDefault();
      combat.triggerWeaponSpecial("w1");
    }
  });

  canvas.addEventListener("pointerdown", e => {
    if (hud.handleCanvasTapDismiss()) return;
    if (camp.handleCanvasTapDismiss()) return;
    if (state.paused || inventory.isOpen() || hud.isRunOver() || !hero.hp) return;
    const rect = canvas.getBoundingClientRect();
    const pick = scene.pick(e.clientX - rect.left, e.clientY - rect.top, m => terrains.includes(m as Mesh));
    if (!pick?.pickedPoint) return;
    const p = pick.pickedPoint;

    if (state.mode === "dev") {
      state.devTarget = p.clone();
      return;
    }

    if (state.atCamp) {
      state.campTarget = p.clone();
      return;
    }

    let tappedEnemy = null as Actor | null;
    let bestDist = 28;
    spawner.forEachEnemyNearZ(p.z, 64, en => {
      if (en.hp <= 0) return;
      const d = Math.hypot(en.x - p.x, (en.z - p.z) * Math.SQRT1_2);
      if (d < bestDist) {
        bestDist = d;
        tappedEnemy = en;
      }
    });
    if (tappedEnemy) {
      state.priorityTarget = tappedEnemy;
      if (state.pendingSpecial) state.pendingSpecial.target = tappedEnemy;
      state.steerTarget = null;
      sfx.play("ui_click", 0.7);
      hud.showToast(STRINGS.combat.priorityTarget(tappedEnemy.name.replace(/\s+\d+$/, "")), 1.4);
      return;
    }

    state.pendingSpecial = null;
    state.bowShot = null;
    state.pendingBowSpecial.hand = null;
    state.bowKite = null;
    state.steerTarget = p.clone();
    state.steerUntil = state.time + 1.45;
  });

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
    state.lastCamX = initCx;
    state.lastCamZ = initCz;
    followCamera(initCx, initCz);
    trackSun(initCx, initCz);
    animateScenery(0, initCx, initCz, hero.x, hero.z);
    spawner.draw(hero, 0, state);
    spawner.draw(goblinTrader, 0, state);
    spawner.draw(traderMule, 0, state);
    for (const en of state.enemies) spawner.draw(en, 0, state);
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
    addBagItem: (id: string) => inventory.addItem(id),
    getBagCapacity: () => inventory.getBagCapacity(),
    addGold: (delta: number) => hud.setGold(state.gold + delta),
    updateBagLabel: hud.updateBagLabel,
    showToast: hud.showToast,
    showLootToast: hud.showLootToast,
  };

  engine.runRenderLoop(() => {
    const t0 = performance.now();
    const rawDt = Math.min(desktopPointer.matches ? 0.15 : 0.07, engine.getDeltaTime() / 1000);
    const dt = state.paused ? 0 : rawDt;
    state.time += dt;
    const time = state.time;

    const heroBowArmed = isBow(hero.equipped.weapon1) && state.bag.snapshot().arrowCount > 0;
    const heroRange = heroBowArmed ? getBowTiming(hero.equipped.weapon1).range : 24;
    const engageRange = Math.max(108, heroRange + 15);

    if (state.priorityTarget && state.priorityTarget.hp <= 0) state.priorityTarget = null;
    if (state.pendingSpecial && (state.pendingSpecial.target.hp <= 0 || hero.hp <= 0)) {
      state.pendingSpecial = null;
    }
    if (state.pendingSpecial && !handAbility(state, state.pendingSpecial.hand)) state.pendingSpecial = null;
    if (!state.paused && dt > 0) combat.tickBowShot();

    let heroThreatNearby = false;
    if (hero.hp > 0 && !state.atCamp) {
      if (state.pendingSpecial || (state.priorityTarget && distTo(hero, state.priorityTarget) <= 180)) {
        heroThreatNearby = true;
      } else {
        spawner.forEachEnemyNearZ(hero.z, Math.max(engageRange, 160) * Math.SQRT2 + 32, en => {
          if (heroThreatNearby || en.hp <= 0) return;
          const d = distTo(hero, en);
          if (d <= engageRange || d <= en.aggro) {
            heroThreatNearby = true;
          }
        });
      }
    }
    const liveStats = getLiveHeroStats(state);
    const heroSprintSpeed = liveStats.moveSpeed;
    const heroJogSpeed = liveStats.moveSpeed * 0.6;
    hero.sprinting = heroThreatNearby;
    const heroSpeed = hero.sprinting ? heroSprintSpeed : heroJogSpeed;
    hero.animScale = hero.sprinting
      ? Math.min(1.45, heroSprintSpeed / 92)
      : Math.min(1.15, (heroJogSpeed / 92) * 1.25);

    let heroRunning = false;
    let combatTarget = null as Actor | null;

    const invOpen = inventory.isOpen();
    if (!invOpen) state.tradingWithGoblin = false;
    camp.tickCampAndCooking(dt, hud.isRunOver());

    state.bowKiteHold = false;
    if (hero.hp > 0 && !state.paused) {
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
      if (state.atCamp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.25 * dt);
        state.ep = Math.min(state.maxEp, state.ep + state.maxEp * 0.3 * dt);
        if (camp.isCanMoveAtCamp(invOpen) && state.campTarget) {
          heroRunning = spawner.move(hero, state.campTarget.x, state.campTarget.z, heroSpeed, dt);
          if (!heroRunning) state.campTarget = null;
        }
        const fireAnchor = state.activeCampFire ?? camp.nearestCampfireDist().spot;
        const distFromCamp = fireAnchor
          ? Math.hypot(hero.x - fireAnchor.x, (hero.z - depth(fireAnchor.row)) * Math.SQRT1_2)
          : Infinity;
        if (!fireAnchor || fireAnchor.burnRemaining <= 0 || distFromCamp > 128) {
          camp.leaveCampForAction();
          const fireOut = Boolean(fireAnchor && fireAnchor.burnRemaining <= 0);
          hud.showToast(
            fireOut ? STRINGS.camp.fireWentOut : STRINGS.camp.leftCamp,
            1.8,
            fireOut ? SPRITE_FIRE_COLD : undefined
          );
        }
      } else if (camp.hasCampUiHold(invOpen)) {
        heroRunning = false;
      } else if (state.bowShot && state.bowShot.phase !== "recover") {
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
          const dSteer = distTo(hero, state.steerTarget);
          if (time >= state.steerUntil || dSteer < 8) {
            state.steerTarget = null;
          } else {
            heroRunning = spawner.move(hero, state.steerTarget.x, state.steerTarget.z, heroSpeed, dt);
          }
        }

        if (!state.steerTarget) {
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
            const heroRow = 3648 - hero.z * Math.SQRT1_2;
            const sideOffset = (hero.x - road(heroRow)) * 0.5;
            let best: { x: number; z: number } | null = null;
            let bestD = -1;
            const minKiteRow = MAP_MIN_ROW + 260;
            for (const dir of [-1, 1]) {
              const row = Math.max(minKiteRow, Math.min(3648 - 40, heroRow + dir * runDist));
              const x = Math.max(40, Math.min(600, road(row) + sideOffset));
              const z = Math.max(36, Math.min(maxWorldZ - 36, depth(row)));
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

          const lootRadius = heroBowArmed ? 230 : 54;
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
              const curRow = 3648 - hero.z * Math.SQRT1_2;
              if (curRow <= MAP_MIN_ROW + 220) {
                state.stretch++;
                spawner.clearDrops();
                resetHeroCombatTransientState(state);
                randomizeCampfires();
                spawner.spawnGoblinTrader(time);
                hero.x = road(3420);
                hero.z = depth(3420);
                state.lastRow = 3420;
                spawner.respawnAllEnemies(state.stretch);
                state.ep = Math.min(state.maxEp, state.ep + 15);
                const bearCount = state.enemies.filter(e => e.kind === "bear").length;
                hud.showToast(STRINGS.run.stretchAdvance(state.stretch, state.enemies.length, bearCount), 2.8);
              } else {
                const nextRow = Math.max(MAP_MIN_ROW + 180, curRow - 64);
                heroRunning = spawner.move(hero, road(nextRow), depth(nextRow), heroSpeed, dt);
              }
            }
          }
        }
      }
    }

    const heroRow = 3648 - hero.z * Math.SQRT1_2;
    if (state.mode === "play" && heroRow < state.lastRow) {
      state.distanceMeters += (state.lastRow - heroRow) / 16;
      state.lastRow = heroRow;
    } else if (heroRow > state.lastRow + 400) {
      state.lastRow = heroRow;
    }

    const { dist: campDist, spot: nearestFireSpot } = camp.nearestCampfireDist();
    const nearTrader = spawner.tickGoblinTrader(dt, invOpen);
    camp.syncCampBar(campDist, nearestFireSpot, nearTrader, invOpen, hud.hudChanged);

    const inColdCampMenu = camp.isInColdCampMenu(campDist, invOpen);
    let nearestInRange = null as Actor | null;
    let nearestDist = Infinity;
    spawner.tickActiveEnemies(en => {
      if (!en.hp && en.respawnAt && time >= en.respawnAt) {
        spawner.respawnDormantEnemy(en);
      }

      const d = distTo(hero, en);
      const mobSprintSpeed = en.baseSpeed + en.equipStats.speed * 2;
      const mobJogSpeed = mobSprintSpeed * 0.6;
      const canAggro = en.hp > 0 && hero.hp > 0 && !state.paused && !state.atCamp;
      const inAggro =
        canAggro && ((!inColdCampMenu && d <= en.aggro) || (time < en.provokedUntil && d <= 320));
      let moving = false;
      if (inAggro) {
        en.sprinting = true;
        en.wandering = false;
        en.animScale = Math.min(1.4, mobSprintSpeed / Math.max(24, en.baseSpeed));
        moving = d > 22 && spawner.move(en, hero.x, hero.z, mobSprintSpeed, dt);
      } else {
        en.sprinting = false;
        en.animScale = 0.72 * Math.min(1.35, mobSprintSpeed / Math.max(24, en.baseSpeed));
        if (en.hp > 0 && !state.paused) {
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
            moving = spawner.move(en, en.wanderX, en.wanderZ, mobJogSpeed, dt);
            if (!moving) {
              en.wandering = false;
              en.wanderNext = time + 2.5 + Math.random() * 5.5;
            }
          }
        }
      }
      if (canAggro && d <= 24) {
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

    if (hero.hp > 0 && !state.paused && !state.atCamp && !state.steerTarget && nearestInRange) {
      if (heroBowArmed) {
        const passiveTarget =
          nearestInRange !== state.priorityTarget &&
          distTo(hero, nearestInRange) > nearestInRange.aggro &&
          time >= nearestInRange.provokedUntil;
        const lootFirst = state.mode === "play" && passiveTarget && spawner.findNearestDrop(230) !== null;
        if (!state.bowShot && !state.bowKite && !state.bowKiteHold && time >= state.bowReadyAt && !lootFirst) {
          combat.startBowShot(nearestInRange);
        }
      } else {
        combat.strike(hero, nearestInRange, hero.baseDmg, time);
      }
    }

    if (hero.hp > 0 && !state.paused) {
      const liveRegen = getLiveHeroStats(state);
      state.ep = Math.min(state.maxEp, state.ep + liveRegen.epRegen * dt);
      if (hero.hp < hero.maxHp && time - state.lastCombat >= 4) {
        hero.hp = Math.min(hero.maxHp, hero.hp + liveRegen.hpRegen * dt);
      }
    }

    const heroClip = hero.spec.clips[hero.action];
    const heroAttackDur = heroClip.count / heroClip.fps;
    if (hero.hp > 0 && (!isAttack(hero.action) || time - hero.start >= heroAttackDur)) {
      spawner.pose(hero, heroRunning ? "move" : "idle", time);
    }
    spawner.draw(hero, time, state, dt);
    combat.updateShotBar();
    vfx.tickVfx(dt);

    const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    let cx = camera.orthoRight! >= 320 ? 320 : limit(hero.x, camera.orthoRight!, 640 - camera.orthoRight!);
    let cz =
      camera.orthoTop! * Math.SQRT2 >= maxWorldZ / 2
        ? maxWorldZ / 2
        : limit(hero.z, camera.orthoTop! * Math.SQRT2, maxWorldZ - camera.orthoTop! * Math.SQRT2);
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

    const skyState = fire.getSkyState();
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
    hud.updateRunHud();
    hud.tickToast(t0);
    const tFire0 = performance.now();
    fire.update(time, weatherState);
    const tRender0 = performance.now();
    scene.render();
    vfx.flushDisposedParticles();
    const tEnd = performance.now();
    hud.updateFpsReadout(tEnd, Math.round(engine.getFps()));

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
