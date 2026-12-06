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
  texture,
  trackSun,
  setupWorld,
  followCamera,
  desktopPointer,
  fires,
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
  type EquippedMap,
  ITEMS,
  LOOT,
  drawPrototypeIcon,
  getWeaponAbility,
  rollChestId,
  rollNpcEquipment,
  sumEquipmentStats,
} from "./equipment";
import { createInventoryUI } from "./inventory";
import { sfx } from "./audio";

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
const muteBtn = document.querySelector<HTMLButtonElement>("#mute")!;
const campActionsEl = document.querySelector<HTMLElement>("#camp-actions")!;
const campBtn = document.querySelector<HTMLButtonElement>("#camp-btn")!;
const cookBtn = document.querySelector<HTMLButtonElement>("#cook-btn")!;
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
const runDistEl = document.querySelector<HTMLElement>("#run-dist")!;

// Running HUD lower controls
const goldShotBtn = document.querySelector<HTMLButtonElement>("#btn-goldshot")!;
const gsCostEl = goldShotBtn.querySelector<HTMLElement>("[data-gs-cost]")!;
const potionBtn = document.querySelector<HTMLButtonElement>("#btn-potion")!;
const potCostEl = potionBtn.querySelector<HTMLElement>("[data-pot-cost]")!;
const potCdEl = potionBtn.querySelector<HTMLElement>("[data-pot-cd]")!;
const w1Btn = document.querySelector<HTMLButtonElement>("#btn-w1")!;
const w1IconEl = w1Btn.querySelector<HTMLImageElement>("[data-w1-icon]")!;
const w1CdEl = w1Btn.querySelector<HTMLElement>("[data-w1-cd]")!;
const w2Btn = document.querySelector<HTMLButtonElement>("#btn-w2")!;
const w2IconEl = w2Btn.querySelector<HTMLImageElement>("[data-w2-icon]")!;
const w2CdEl = w2Btn.querySelector<HTMLElement>("[data-w2-cd]")!;
const rescueBtn = document.querySelector<HTMLButtonElement>("#btn-rescue")!;
const rescueCdEl = rescueBtn.querySelector<HTMLElement>("[data-rescue-cd]")!;

const castFill = document.querySelector<HTMLElement>("#cast-bar i")!;
const castText = document.querySelector<HTMLElement>("#cast-bar span")!;
const castNameEl = document.querySelector<HTMLElement>("#cast-name")!;
const graceCountEl = document.querySelector<HTMLElement>("#grace-count")!;
const lvlNumEl = document.querySelector<HTMLElement>("#lvl-num")!;
const hpFill = document.querySelector<HTMLElement>("#hp-bar i")!;
const hpText = document.querySelector<HTMLElement>("#hp-bar span")!;
const epFill = document.querySelector<HTMLElement>("#ep-bar i")!;
const epText = document.querySelector<HTMLElement>("#ep-bar span")!;
const xpFill = document.querySelector<HTMLElement>("#xp-bar i")!;
const bagBtn = document.querySelector<HTMLButtonElement>("#bag")!;
const bagCountEl = document.querySelector<HTMLElement>("#bag-count")!;
const runOverEl = document.querySelector<HTMLElement>("#run-over")!;
const runSummaryEl = runOverEl.querySelector<HTMLElement>("[data-summary]")!;
const newBotBtn = document.querySelector<HTMLButtonElement>("#new-bot")!;
const output = document.querySelector("output")!;

function updateResButton() {
  const info = getResolutionInfo();
  resBtn.textContent = `Res ${info.artWidth}×${info.artHeight}`;
  resBtn.title = `Game ${info.artWidth}×${info.artHeight} (${info.scale}× integer pixel scale · buffer ${info.renderWidth}×${info.renderHeight})`;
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
full.onclick = async () => {
  sfx.play("ui_click");
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (viewport.classList.contains("expanded")) viewport.classList.remove("expanded");
  else try { await viewport.requestFullscreen(); } catch { viewport.classList.add("expanded"); }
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
muteBtn.onclick = () => {
  const muted = sfx.toggleMute();
  muteBtn.textContent = muted ? "Audio: Off" : "Audio: On";
  if (!muted) sfx.play("ui_click");
};

const atlas = new URL("../human-combat.png", import.meta.url).href;
const directions = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
const face = (x: number, z: number) => directions[(Math.round(Math.atan2(-z * Math.SQRT1_2, x) / (Math.PI / 4)) + 8) % 8];

type ClipDef = { column: number; count: number; fps: number };
type MobKind = "human" | "slime" | "wolf" | "bear" | "cow" | "pig" | "boar" | "spider" | "shroom";
type Action = "idle" | "move" | "attack1" | "attack2" | "death";

interface MobSheetSpec {
  url: string;
  cols: number;
  cardSize: number;
  footY: number;
  barY: number;
  clips: Record<Action, ClipDef>;
}

const MOB_SPECS: Record<MobKind, MobSheetSpec> = {
  human: {
    url: atlas,
    cols: 27,
    cardSize: 96,
    footY: 30 * Math.SQRT2,
    barY: 68 * Math.SQRT2,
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
    barY: 40 * Math.SQRT2,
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
    footY: 26 * Math.SQRT2,
    barY: 54 * Math.SQRT2,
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
    footY: 22 * Math.SQRT2,
    barY: 52 * Math.SQRT2,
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
    footY: 22 * Math.SQRT2,
    barY: 50 * Math.SQRT2,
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
    footY: 17 * Math.SQRT2,
    barY: 38 * Math.SQRT2,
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
    footY: 19 * Math.SQRT2,
    barY: 42 * Math.SQRT2,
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
    footY: 18 * Math.SQRT2,
    barY: 40 * Math.SQRT2,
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
    barY: 38 * Math.SQRT2,
    clips: {
      idle: { column: 0, count: 1, fps: 8 },
      move: { column: 1, count: 8, fps: 10 },
      attack1: { column: 9, count: 8, fps: 11 },
      attack2: { column: 9, count: 8, fps: 11 },
      death: { column: 17, count: 8, fps: 10 },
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

async function play() {
  const animateScenery = await setupWorld();
  const baseHumanTex = texture(atlas);
  baseHumanTex.anisotropicFilteringLevel = 1;
  if (!baseHumanTex.isReady()) await new Promise<void>(resolve => baseHumanTex.onLoadObservable.addOnce(() => resolve()));

  const sharedMobTex: Partial<Record<MobKind, Texture>> = {};
  for (const kind of ["slime", "wolf", "bear", "cow", "pig", "boar", "spider", "shroom"] as const) {
    const t = texture(MOB_SPECS[kind].url);
    t.hasAlpha = true;
    t.anisotropicFilteringLevel = 1;
    t.wrapU = Texture.CLAMP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    sharedMobTex[kind] = t;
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
  }) {
    const spec = MOB_SPECS[options.kind];
    const mat = spriteMaterial(options.name, spec.url);
    let actorSheet: ActorSheet | null = null;
    if (options.kind === "human") {
      actorSheet = new ActorSheet(options.name, atlas);
      mat.albedoTexture = actorSheet.texture;
    } else {
      mat.albedoTexture = sharedMobTex[options.kind]!;
    }
    mat.unlit = true;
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
          : options.kind === "cow" || options.kind === "pig"
            ? "#d9c27a"
            : options.kind === "bear" || options.kind === "human"
              ? "#ef6456"
              : "#f0a452";
    for (const [part, color] of [[bar, "#141611"], [fill, barColor]] as const) {
      const m = new StandardMaterial("HP", scene);
      m.disableLighting = true;
      m.emissiveColor = Color3.FromHexString(color);
      part.material = m;
      part.isPickable = false;
    }
    const equipped = options.equipped ?? {};
    const maxHp = (options.baseHp ?? 100) + sumEquipmentStats(equipped).hp;
    const x = Math.max(40, Math.min(600, road(options.row) + (options.offsetX ?? 0)));
    return {
      name: options.name,
      kind: options.kind,
      spec,
      mat,
      sheet: actorSheet,
      equipped,
      mesh,
      bar,
      fill,
      baseUV,
      cell: -1,
      spawnRow: options.row,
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
  let grace = 2;
  let kills = 0;
  let ep = 50;
  let maxEp = 50;
  let goldShotsOn = false;
  let potionReadyAt = 0;
  let w1ReadyAt = 0;
  let w2ReadyAt = 0;
  let lastCastHand: "w1" | "w2" = "w1";
  let lastCastTotal = 1;
  let rescueUsedStretch = 0;
  let hasteUntil = 0;
  let powerBoostUntil = 0;
  let invulnUntil = 0;
  let atCamp = false;
  let time = 0;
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
  }
  pauseBtn.onclick = () => {
    sfx.play("ui_click");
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

  const bag: string[] = ["loot-wolf-meat", "chest-wooden", "weapon-shank-0"];
  const gold = document.querySelector<HTMLElement>("#gold b")!;
  const getGold = () => Math.max(0, Number(gold.textContent) || 0);
  const setGold = (val: number) => {
    const next = Math.max(0, Math.floor(val));
    gold.textContent = String(next);
    inventory.setGold(next);
  };
  const goldShotCost = () => 1 + level; // Flat cost scaling with level (per Botrun_Description.txt)
  const goldenPotionCost = () => Math.max(5, Math.round(getGold() * 0.15)); // % of current gold (min 5G)

  const updateBagLabel = () => {
    bagCountEl.textContent = `${bag.length} / 36`;
  };

  function recalcHeroCaps(keepRatio = false) {
    const eq = sumEquipmentStats(hero.equipped);
    const prevMaxHp = hero.maxHp;
    const prevMaxEp = maxEp;
    hero.maxHp = 100 + (level - 1) * 12 + eq.hp;
    maxEp = 50 + (level - 1) * 4 + eq.ep;
    if (keepRatio) {
      if (hero.hp > 0) hero.hp = Math.max(1, Math.min(hero.maxHp, hero.hp + Math.max(0, hero.maxHp - prevMaxHp)));
      ep = Math.max(0, Math.min(maxEp, ep + Math.max(0, maxEp - prevMaxEp)));
    } else {
      hero.hp = Math.min(hero.maxHp, hero.hp);
      ep = Math.min(maxEp, ep);
    }
  }

  let toastUntil = 0;
  function showToast(text: string, duration = 2.4) {
    output.textContent = text;
    output.hidden = false;
    toastUntil = time + duration;
  }

  // Visual additive multi-plane Starburst flashes for Gold Shot & Rescue Strike (100% transparent, zero black box)
  const starTex = makeStarburstTexture("GoldShotStar");
  const activeFlashes: {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    maxScale: number;
    rotSpeed: number;
    flat?: boolean;
  }[] = [];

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
    flat = false
  ) {
    const mesh = MeshBuilder.CreatePlane("GoldFlash", { size }, scene);
    mesh.position.set(x, y, z - (flat ? 0 : 2.5));
    if (flat) mesh.rotation.x = Math.PI / 2;
    mesh.rotation.z = initRot;
    const mat = new StandardMaterial("GoldFlashMat", scene);
    mat.diffuseTexture = starTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = starTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.emissiveColor = Color3.FromHexString(tint);
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    activeFlashes.push({ mesh, mat, born: time, dur, maxScale, rotSpeed, flat });
  }

  // True 3D Babylon.js Arcing Combat Text (flows out in a parabolic 3D arc around target!)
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
    peakScale: number;
    tilt: number;
  }
  const activeCombatTexts: CombatText3D[] = [];
  let textArcSide = 1;

  function spawnFloatingText(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    kind: "normal" | "gold" | "crit" | "heal" | "hurt" = "normal"
  ) {
    const texW = 320;
    const texH = 112;
    const tex = new DynamicTexture("DmgText3D", { width: texW, height: texH }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
    tex.hasAlpha = true;
    const g = tex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, texW, texH);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";

    const fontSize = kind === "crit" ? 72 : kind === "gold" ? 62 : kind === "heal" || kind === "hurt" ? 54 : 52;
    g.font = `900 ${fontSize}px system-ui, sans-serif`;

    if (kind === "crit") {
      g.shadowColor = "#ff5a1f";
      g.shadowBlur = 18;
      g.strokeStyle = "#4a0a00";
      g.lineWidth = 14;
      g.fillStyle = "#ffbe3b";
    } else if (kind === "gold") {
      g.shadowColor = "#ffd23f";
      g.shadowBlur = 14;
      g.strokeStyle = "#4d2800";
      g.lineWidth = 12;
      g.fillStyle = "#ffea66";
    } else if (kind === "heal") {
      g.shadowColor = "#000000";
      g.shadowBlur = 6;
      g.strokeStyle = "#08290e";
      g.lineWidth = 10;
      g.fillStyle = "#74f788";
    } else if (kind === "hurt") {
      g.shadowColor = "#000000";
      g.shadowBlur = 6;
      g.strokeStyle = "#2b0704";
      g.lineWidth = 10;
      g.fillStyle = "#ff7b6b";
    } else {
      g.shadowColor = "#000000";
      g.shadowBlur = 6;
      g.strokeStyle = "#000000";
      g.lineWidth = 10;
      g.fillStyle = "#fff8e6";
    }
    g.strokeText(text, texW / 2, texH / 2);
    g.shadowBlur = 0;
    g.fillText(text, texW / 2, texH / 2);
    tex.update(true);

    // 3× larger 3D billboards for crisp mobile readability
    const planeW = kind === "crit" ? 138 : kind === "gold" ? 123 : 108;
    const planeH = planeW * (texH / texW);
    const mesh = MeshBuilder.CreatePlane("CombatText3D", { width: planeW, height: planeH }, scene);
    // Align with the 45° orthographic camera so the 3D text stays razor-sharp in world space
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
  }[] = [];

  let swooshFlip = 1;
  function spawnWeaponSwoosh(x: number, z: number, aimX: number, aimZ: number, dual = false, size = 34) {
    const baseAngle = Math.atan2(-(aimZ - z) * Math.SQRT1_2, aimX - x);
    const makeOne = (sign: number, offsetAngle: number, scale: number, dur: number) => {
      const mesh = MeshBuilder.CreatePlane("WeaponSwoosh", { size }, scene);
      const ang = baseAngle + offsetAngle;
      mesh.position.set(x + Math.cos(ang) * 9, height(x, z) + 15, z - Math.sin(ang) * 9 * Math.SQRT2 - 1.5);
      mesh.rotation.x = Math.PI / 2.25;
      mesh.rotation.z = ang - sign * 0.65;
      if (sign < 0) mesh.scaling.y = -1;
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
      activeSwooshes.push({ mesh, mat, born: time, dur, spinSpeed: sign * 9.5, baseScale: scale });
    };
    swooshFlip = -swooshFlip;
    makeOne(swooshFlip, 0, 1.0, 0.16);
    if (dual) {
      makeOne(-swooshFlip, swooshFlip * 0.25, 0.88, 0.19);
    }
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
    ps.manualEmitCount = count;
    ps.disposeOnStop = true;
    ps.targetStopDuration = 0.52;
    ps.start();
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
    ps.manualEmitCount = count;
    ps.disposeOnStop = true;
    ps.targetStopDuration = 0.62;
    ps.start();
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
    ps.manualEmitCount = 34;
    ps.disposeOnStop = true;
    ps.targetStopDuration = 0.55;
    ps.start();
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

  // Status chips (top-left)
  let lastStatusSig = "";
  function renderStatusChips() {
    const chips: { key: string; icon: string; pct: number; gold?: boolean }[] = [];
    if (goldShotsOn) chips.push({ key: "gs", icon: "./hud/gold-shot.png", pct: 100, gold: true });
    if (time < hasteUntil) chips.push({ key: "haste", icon: "./hud/buff-haste.png", pct: Math.min(100, ((hasteUntil - time) / 10) * 100) });
    if (time < powerBoostUntil) chips.push({ key: "pwr", icon: "./hud/ab-cleave.png", pct: Math.min(100, ((powerBoostUntil - time) / 10) * 100), gold: true });
    if (time < invulnUntil) chips.push({ key: "invuln", icon: "./hud/grace-feather.png", pct: Math.min(100, ((invulnUntil - time) / 2.5) * 100), gold: true });
    if (atCamp) chips.push({ key: "camp", icon: "./hud/buff-regen.png", pct: 100 });

    const sig = chips.map(c => `${c.key}:${Math.round(c.pct / 5)}`).join("|");
    if (sig === lastStatusSig) return;
    lastStatusSig = sig;
    statusBarEl.innerHTML = chips
      .map(c => `<div class="status-chip${c.gold ? " gold" : ""}"><img src="${c.icon}" alt=""><i><b style="width:${c.pct}%"></b></i></div>`)
      .join("");
  }

  function updateRunHud() {
    runDistEl.textContent = `${Math.floor(distanceMeters)}m · St.${stretch}`;
    lvlNumEl.textContent = String(level);
    graceCountEl.textContent = String(grace);

    hpFill.style.width = `${Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100))}%`;
    hpText.textContent = `${Math.ceil(hero.hp)} / ${hero.maxHp}`;
    epFill.style.width = `${Math.max(0, Math.min(100, (ep / maxEp) * 100))}%`;
    epText.textContent = `${Math.floor(ep)} / ${maxEp}`;
    const xpNeed = 40 + (level - 1) * 30;
    xpFill.style.width = `${Math.max(0, Math.min(100, (xp / xpNeed) * 100))}%`;
    inventory.setVitals({ hp: hero.hp, maxHp: hero.maxHp, ep, maxEp, xp, xpNeed });

    // Gold Shots button
    const gsCost = goldShotCost();
    gsCostEl.textContent = `${gsCost}G`;
    goldShotBtn.classList.toggle("active", goldShotsOn);
    goldShotBtn.disabled = hero.hp <= 0 || (!goldShotsOn && getGold() < gsCost);

    // Golden Potion button
    const potCost = goldenPotionCost();
    const potCd = Math.max(0, potionReadyAt - time);
    potCostEl.textContent = `${potCost}G`;
    potCdEl.hidden = potCd <= 0.05;
    if (!potCdEl.hidden) potCdEl.textContent = `${Math.ceil(potCd)}`;
    potionBtn.disabled = hero.hp <= 0 || potCd > 0.05 || getGold() < potCost || (hero.hp >= hero.maxHp && ep >= maxEp);

    // Dual Weapon Specials (W1 & W2) — ONLY shown when a weapon granting that skill is equipped in that hand
    const ab1 = getWeaponAbility(hero.equipped.weapon1);
    const ab2 = getWeaponAbility(hero.equipped.weapon2);

    const cd1 = Math.max(0, w1ReadyAt - time);
    if (ab1) {
      w1Btn.classList.remove("empty");
      w1IconEl.hidden = false;
      if (w1IconEl.getAttribute("src") !== ab1.icon) w1IconEl.src = ab1.icon;
      w1Btn.title = `${ab1.name} (${ab1.epCost} EP)`;
      w1CdEl.hidden = cd1 <= 0.05;
      if (!w1CdEl.hidden) w1CdEl.textContent = cd1.toFixed(1);
      w1Btn.disabled = hero.hp <= 0 || cd1 > 0.05 || ep < ab1.epCost;
      w1Btn.classList.toggle("ready", !w1Btn.disabled);
    } else {
      w1Btn.classList.add("empty");
      w1Btn.classList.remove("ready");
      w1IconEl.hidden = true;
      w1CdEl.hidden = true;
      w1Btn.disabled = true;
      w1Btn.title = "Equip a main-hand weapon for a special skill";
    }

    const cd2 = Math.max(0, w2ReadyAt - time);
    if (ab2) {
      w2Btn.classList.remove("empty");
      w2IconEl.hidden = false;
      if (w2IconEl.getAttribute("src") !== ab2.icon) w2IconEl.src = ab2.icon;
      w2Btn.title = `${ab2.name} (${ab2.epCost} EP)`;
      w2CdEl.hidden = cd2 <= 0.05;
      if (!w2CdEl.hidden) w2CdEl.textContent = cd2.toFixed(1);
      w2Btn.disabled = hero.hp <= 0 || cd2 > 0.05 || ep < ab2.epCost;
      w2Btn.classList.toggle("ready", !w2Btn.disabled);
    } else {
      w2Btn.classList.add("empty");
      w2Btn.classList.remove("ready");
      w2IconEl.hidden = true;
      w2CdEl.hidden = true;
      w2Btn.disabled = true;
      w2Btn.title = "Equip a second weapon to dual-wield a 2nd special";
    }

    const activeHand = lastCastHand === "w2" && ab2 ? "w2" : ab1 ? "w1" : ab2 ? "w2" : null;
    const activeAb = activeHand === "w1" ? ab1 : activeHand === "w2" ? ab2 : null;
    const activeCd = activeHand === "w1" ? cd1 : activeHand === "w2" ? cd2 : 0;
    if (activeAb) {
      castNameEl.textContent = activeAb.name;
      if (activeCd > 0.05) {
        const pct = Math.max(0, Math.min(100, (activeCd / Math.max(0.1, lastCastTotal)) * 100));
        castFill.style.width = `${pct}%`;
        castText.textContent = `${activeCd.toFixed(1)} s`;
      } else {
        castFill.style.width = ep >= activeAb.epCost ? "100%" : `${Math.min(100, (ep / activeAb.epCost) * 100)}%`;
        castText.textContent = ep >= activeAb.epCost ? `${activeAb.epCost} EP · READY` : `NEED ${activeAb.epCost} EP`;
      }
    } else {
      castNameEl.textContent = "NO WEAPON SKILL";
      castFill.style.width = "0%";
      castText.textContent = "—";
    }

    // Rescue Strike button (1 Grace, once per stretch)
    const rescueUsed = rescueUsedStretch === stretch;
    rescueCdEl.hidden = !rescueUsed;
    if (rescueUsed) rescueCdEl.textContent = "USED";
    rescueBtn.disabled = hero.hp <= 0 || grace < 1 || rescueUsed;
    rescueBtn.classList.toggle("ready", !rescueBtn.disabled);

    // WoW-style Food & Drink Action Bar Slots
    updateFoodHudSlot();
    updateDrinkHudSlot();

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
    showToast(`Ate ${def.name}${def.star ? ` (${def.star}★)` : ""} · ${def.description}`, 1.8);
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
    if (def.speedBoostSec) hasteUntil = Math.max(hasteUntil, time + def.speedBoostSec);
    sfx.play("golden_potion", 0.85);
    spawnBurst(hero.x, hero.z, new Color4(0.32, 0.82, 1, 1), 18, 14, new Color4(0.85, 0.98, 1, 1));
    spawnFloatingText(hero.x, 42, hero.z, `+${def.restoreEp ?? 0} EP`, "gold");
    showToast(`Drank ${def.name} · ${def.description}`, 1.8);
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
  };

  // Sparser 3× northern road encounters: peaceful running stretches padded by medieval wildlife,
  // with Human Bandits as rarer events as the meadow transitions into dense northern forest.
  const ENCOUNTER_SLOTS: readonly { row: number; kind: MobKind; offsetX: number }[] = [
    // South sunny meadow (row 3150 .. 400)
    { row: 3080, kind: "pig", offsetX: -14 },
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
  };

  const enemies: Actor[] = [];
  function buildEnemyStats(kind: MobKind, danger: number, currentStretch: number) {
    const scale = 1 + (currentStretch - 1) * 0.22 + danger * 0.38;
    if (kind === "pig") return { baseHp: Math.round(48 * scale), baseDmg: Math.round(5 * scale), speed: 44, aggro: 82, xp: Math.round(11 * scale) };
    if (kind === "cow") return { baseHp: Math.round(74 * scale), baseDmg: Math.round(6 * scale), speed: 36, aggro: 78, xp: Math.round(14 * scale) };
    if (kind === "slime") return { baseHp: Math.round(86 * scale), baseDmg: Math.round(7 * scale), speed: 34, aggro: 90, xp: Math.round(16 * scale) };
    if (kind === "boar") return { baseHp: Math.round(78 * scale), baseDmg: Math.round(10 * scale), speed: 66, aggro: 118, xp: Math.round(20 * scale) };
    if (kind === "shroom") return { baseHp: Math.round(84 * scale), baseDmg: Math.round(9 * scale), speed: 42, aggro: 96, xp: Math.round(22 * scale) };
    if (kind === "spider") return { baseHp: Math.round(66 * scale), baseDmg: Math.round(11 * scale), speed: 70, aggro: 122, xp: Math.round(22 * scale) };
    if (kind === "wolf") return { baseHp: Math.round(68 * scale), baseDmg: Math.round(11 * scale), speed: 74, aggro: 128, xp: Math.round(22 * scale) };
    if (kind === "bear") return { baseHp: Math.round(495 * scale), baseDmg: Math.round(36 * scale), speed: 54, aggro: 118, xp: Math.round(115 * scale) };
    return { baseHp: Math.round(98 * scale), baseDmg: Math.round(11 * scale), speed: 48, aggro: 108, xp: Math.round(34 * scale) };
  }

  for (let i = 0; i < ENCOUNTER_SLOTS.length; i++) {
    const slot = ENCOUNTER_SLOTS[i];
    const danger = i / (ENCOUNTER_SLOTS.length - 1);
    const st = buildEnemyStats(slot.kind, danger, stretch);
    const label = `${MOB_NAMES[slot.kind]} ${i + 1}`;
    enemies.push(
      makeActor({
        name: label,
        kind: slot.kind,
        row: slot.row,
        offsetX: slot.offsetX,
        equipped: slot.kind === "human" ? rollNpcEquipment(danger) : {},
        danger,
        ...st,
      })
    );
  }

  await Promise.all([hero.sheet!.compose(hero.equipped), ...enemies.filter(e => e.sheet).map(e => e.sheet!.compose(e.equipped))]);

  gold.textContent = "25";
  const inventory = createInventoryUI({
    mount: viewport,
    equipped: hero.equipped,
    bag,
    sheet: hero.sheet!,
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
        hasteUntil = Math.max(hasteUntil, time + loot.speedBoostSec);
        msgs.push(`${loot.speedBoostSec}s Haste`);
      }
      if (loot.powerBoostSec) {
        powerBoostUntil = Math.max(powerBoostUntil, time + loot.powerBoostSec);
        msgs.push(`+5 PWR (${loot.powerBoostSec}s)`);
      }
      sfx.play("golden_potion", 0.85);
      updateRunHud();
      const text = `Used ${loot.name}: ${msgs.join(" · ") || loot.description}`;
      showToast(text);
      return text;
    },
  });
  inventory.setGold(getGold());
  inventory.setLevel(level);
  recalcHeroCaps(false);
  hero.hp = hero.maxHp;
  ep = maxEp;
  updateBagLabel();
  updateRunHud();

  bagBtn.onclick = () => {
    sfx.play("ui_click");
    menuPop.hidden = true;
    inventory.toggle();
  };
  window.addEventListener("keydown", e => {
    if (e.key === "i" || e.key === "I" || e.key === "Tab") {
      e.preventDefault();
      sfx.play("ui_click");
      inventory.toggle();
    } else if (e.key === "p" || e.key === "P") {
      if (!inventory.isOpen() && runOverEl.hidden) {
        sfx.play("ui_click");
        setPaused(!paused);
      }
    } else if (e.key === "Escape") {
      if (cookOpen) closeCookingUI();
      else if (inventory.isOpen()) inventory.close();
    } else if (e.code === "Space" && !inventory.isOpen() && !cookOpen && !paused && runOverEl.hidden) {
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

  function dropGold(x: number, z: number, value = 1) {
    const pile = piles[Math.floor(Math.random() * piles.length)];
    const mat = spriteMaterial("Dropped gold", pile.file);
    mat.unlit = true;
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
    return { value, mesh, mat, shine };
  }

  function dropItem(itemId: string, x: number, z: number) {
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
    mat.albedoTexture = tex;
    mat.unlit = true;
    const mesh = upright("Dropped " + itemId, loot ? 28 : 36, loot ? 14 : 18, mat);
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
    const shine = new ParticleSystem("Gear glints", 6, scene);
    shine.particleTexture = glint;
    shine.emitter = new V(x, mesh.position.y + 8, z - 2);
    shine.minEmitBox = new V(-8, -4, 0);
    shine.maxEmitBox = new V(8, 8, 0);
    shine.direction1 = shine.direction2 = V.Zero();
    shine.minEmitPower = shine.maxEmitPower = 0;
    shine.gravity = V.Zero();
    shine.minSize = 2;
    shine.maxSize = 3;
    shine.minLifeTime = 0.25;
    shine.maxLifeTime = 0.45;
    const tint = loot?.id === "loot-slime-gel"
      ? new Color4(0.6, 1, 0.5, 1)
      : loot?.id === "loot-wolf-meat"
        ? new Color4(1, 0.55, 0.45, 1)
        : new Color4(1, 1, 0.9, 1);
    shine.addColorGradient(0, new Color4(tint.r, tint.g, tint.b, 0));
    shine.addColorGradient(0.35, tint);
    shine.addColorGradient(1, new Color4(tint.r, tint.g, tint.b, 0));
    shine.emitRate = 3;
    shine.blendMode = ParticleSystem.BLENDMODE_ADD;
    shine.start();
    return { itemId, mesh, mat, tex, shine };
  }

  function dropChest(chestId: string, x: number, z: number) {
    const frames = chestTextures[chestId];
    const mat = spriteMaterial("Dropped " + chestId, CHESTS[chestId].frames[0]);
    mat.albedoTexture = frames[0];
    const mesh = upright("Dropped " + chestId, 34, 17, mat);
    mesh.position.set(x, height(x, z) + 0.1, z - 0.6);
    cast(mesh);
    return { chestId, frames, mat, mesh, frame: 0 };
  }

  const goldDrops: ReturnType<typeof dropGold>[] = [];
  const itemDrops: ReturnType<typeof dropItem>[] = [];
  const chestDrops: ReturnType<typeof dropChest>[] = [];

  function clearDrops() {
    while (goldDrops.length) {
      const d = goldDrops.pop()!;
      d.shine.dispose(false);
      d.mesh.dispose();
      d.mat.dispose();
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
      c.mat.dispose();
    }
  }

  // Action button handlers: Gold Shots, Golden Potion, W1/W2 Specials, Rescue Strike
  goldShotBtn.onclick = () => {
    if (hero.hp <= 0) return;
    if (!goldShotsOn) {
      const cost = goldShotCost();
      if (getGold() < cost) {
        showToast(`Need ${cost}G for Gold Shots`, 1.4);
        return;
      }
      goldShotsOn = true;
      sfx.play("goldshot_charge");
      spawnGoldShotChargeVfx(hero.x, hero.z);
      showToast(`Gold Shots ON (2× dmg · ${cost}G/hit)`, 1.6);
    } else {
      goldShotsOn = false;
      sfx.play("ui_click");
      showToast("Gold Shots OFF", 1.2);
    }
    updateRunHud();
  };

  potionBtn.onclick = () => {
    if (hero.hp <= 0 || time < potionReadyAt) return;
    const cost = goldenPotionCost();
    if (getGold() < cost) {
      showToast(`Need ${cost}G for Golden Potion`, 1.4);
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
    showToast(`Golden Potion (-${cost}G) · +${healHp} HP · +${healEp} EP`, 1.8);
    updateRunHud();
  };

  rescueBtn.onclick = () => {
    if (hero.hp <= 0 || grace < 1 || rescueUsedStretch === stretch) return;
    const onScreen = enemies.filter(en => {
      if (en.hp <= 0) return false;
      const dx = Math.abs(en.x - camera.position.x);
      const dz = Math.abs(en.z - (camera.position.z + 800)) * Math.SQRT1_2;
      return dx <= camera.orthoRight! + 40 && dz <= camera.orthoTop! + 50;
    });
    if (onScreen.length === 0) {
      showToast("No enemies on screen to smite", 1.4);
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
    showToast(`RESCUE STRIKE! Wiped ${onScreen.length} enemies (-1 Grace)`, 2.5);
    updateRunHud();
  };

  // Mode toggle & Dev 3★ loader inside MENU
  let devTarget: { x: number; z: number } | null = null;
  let campTarget: { x: number; z: number } | null = null;
  let activeCampFire: (typeof fires)[number] | null = null;
  let steerTarget: { x: number; z: number } | null = null;
  let steerUntil = 0;
  let priorityTarget: Actor | null = null;

  // Compact Campfire Cooking state (1-by-1 interactive heat gauge)
  let cookOpen = false;
  let cookSelectedId: string | null = null;
  let cookSizzling = false;
  let cookPos = 0; // 0..1 cursor position across heat bar
  let cookSpeed = 0.56; // crosses bar in ~1.78s

  const steerRing = makeGroundRing("Steer ring", "#f7d45c", 14);
  const focusRing = makeGroundRing("Focus ring", "#ff5e4d", 18);

  function closeCookingUI() {
    cookOpen = false;
    cookSizzling = false;
    cookPos = 0;
    cookPopEl.hidden = true;
    cookCursorEl.style.left = "0%";
    cookActBtn.classList.remove("sizzling");
    cookActBtn.textContent = "PUT ON FIRE 🔥";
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
    cookActBtn.textContent = cookSizzling ? "PULL OFF FIRE!" : `COOK 1× ${LOOT[cookSelectedId!]?.name.replace(/^Raw\s+/i, "") ?? "MEAT"} 🔥`;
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
    if (pos < 0.14 || pos > 0.84) {
      // Destroyed / burnt to ash
      sfx.play("hit_punch", 0.75);
      spawnBurst(hero.x, hero.z, new Color4(0.35, 0.32, 0.3, 0.9), 14, 12, new Color4(0.85, 0.32, 0.12, 0.9));
      cookResultEl.innerHTML = `<span style="color:#ff8672">Burnt to ash! ${def.name} was destroyed.</span>`;
      showToast(`Burnt ${def.name} to ash!`, 1.8);
    } else if (pos >= 0.45 && pos <= 0.55) {
      outcomeId = def.cookedTiers[2];
      tierLabel = "3★ PERFECT!";
      sfx.play("combine_upgrade", 0.9);
      spawnBurst(hero.x, hero.z, new Color4(1, 0.86, 0.3, 1), 24, 16, new Color4(1, 1, 0.9, 1));
    } else if (pos >= 0.30 && pos <= 0.70) {
      outcomeId = def.cookedTiers[1];
      tierLabel = "2★ SAVORY!";
      sfx.play("golden_potion", 0.8);
      spawnBurst(hero.x, hero.z, new Color4(1, 0.68, 0.25, 1), 16, 12, new Color4(1, 0.9, 0.55, 1));
    } else {
      outcomeId = def.cookedTiers[0];
      tierLabel = "1★ CHARRED";
      sfx.play("equip_gear", 0.8);
    }

    if (outcomeId) {
      bag.push(outcomeId);
      const outDef = LOOT[outcomeId];
      const color = FOOD_STAR_COLORS[outDef.star ?? 1];
      cookResultEl.innerHTML = `<img src="${outDef.icon}" alt=""><span style="color:${color}">${tierLabel}</span> <span>${outDef.name} (+${outDef.healHp} HP)</span>`;
      showToast(`Cooked ${outDef.name} (${outDef.star}★ · +${outDef.healHp} HP)`, 2.0);
    }
    cookPos = 0;
    cookCursorEl.style.left = "0%";
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
    renderCookingUI();
  }

  cookBtn.onclick = () => {
    if (hero.hp <= 0) return;
    sfx.play("ui_click");
    if (cookOpen) {
      closeCookingUI();
    } else {
      cookOpen = true;
      cookPopEl.hidden = false;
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
      sfx.play("ui_click", 0.8);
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
      "cloth-head-0", "loot-bear-fur", "loot-cow-milk", "loot-pork-chop", "loot-boar-tusk", "loot-spider-silk", "loot-shroom-cap", "weapon-bow-0"
    );
    setGold(Math.max(getGold(), 120));
    grace = Math.max(grace, 3);
    recalcHeroCaps(false);
    hero.hp = hero.maxHp;
    ep = maxEp;
    updateBagLabel();
    updateRunHud();
    inventory.refresh();
    menuPop.hidden = true;
    sfx.play("equip_gear");
    void hero.sheet!.compose(hero.equipped);
    showToast("Loaded 3★ Cloth + Dual Weapons + 120G");
  };

  resBtn.onclick = () => {
    sfx.play("ui_click");
    const info = stepResolution();
    updateResButton();
    showToast(`Resolution: ${info.artWidth}×${info.artHeight} (${info.scale}× integer scale)`);
  };

  function respawnAllEnemies(currentStretch: number) {
    enemies.forEach((e, i) => {
      const danger = i / (enemies.length - 1);
      const st = buildEnemyStats(e.kind, danger, currentStretch);
      e.danger = danger;
      e.baseHp = st.baseHp;
      e.baseDmg = st.baseDmg;
      e.baseSpeed = st.speed;
      e.aggro = st.aggro;
      e.xpReward = st.xp;
      e.equipped = e.kind === "human" ? rollNpcEquipment(Math.min(1, danger + (currentStretch - 1) * 0.18)) : {};
      e.maxHp = e.baseHp + sumEquipmentStats(e.equipped).hp;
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
  }

  function resetBotRun() {
    runOverEl.hidden = true;
    clearDrops();
    stretch = 1;
    distanceMeters = 0;
    lastRow = 3380;
    level = 1;
    xp = 0;
    grace = 2;
    kills = 0;
    goldShotsOn = false;
    rescueUsedStretch = 0;
    atCamp = false;
    campTarget = null;
    activeCampFire = null;
    closeCookingUI();
    clearLevelUpVfx();
    graceAnim = null;
    graceRedRing.isVisible = false;
    graceFeatherEl.hidden = true;
    steerTarget = null;
    devTarget = null;
    priorityTarget = null;
    potionReadyAt = 0;
    w1ReadyAt = 0;
    w2ReadyAt = 0;
    hasteUntil = 0;
    powerBoostUntil = 0;
    setPaused(false);
    invulnUntil = time + 1.5;
    for (const k of Object.keys(hero.equipped) as (keyof EquippedMap)[]) delete hero.equipped[k];
    hero.equipped.weapon1 = "weapon-club-0";
    bag.splice(0, bag.length, "loot-wolf-meat", "chest-wooden", "weapon-shank-0");
    setGold(25);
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
    let spot = fires[0];
    for (const f of fires) {
      const d = Math.hypot(hero.x - f.x, (hero.z - depth(f.row)) * Math.SQRT1_2);
      if (d < best) {
        best = d;
        spot = f;
      }
    }
    return { dist: best, spot };
  }

  campBtn.onclick = () => {
    if (hero.hp <= 0) return;
    sfx.play("ui_click");
    atCamp = !atCamp;
    if (atCamp) {
      steerTarget = null;
      campTarget = null;
      activeCampFire = nearestCampfireDist().spot;
      showToast("Resting at Camp · Tap to walk around, Cook, or open Bag/Shop", 2.6);
    } else {
      campTarget = null;
      activeCampFire = null;
      closeCookingUI();
      showToast("Continuing run!");
    }
  };

  canvas.addEventListener("pointerdown", e => {
    if (inventory.isOpen() || cookOpen || !runOverEl.hidden || !hero.hp) return;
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
      steerTarget = null;
      sfx.play("ui_click", 0.7);
      showToast(`Priority target: ${tappedEnemy.name.replace(/\s+\d+$/, "")}`, 1.4);
      return;
    }

    steerTarget = p.clone();
    steerUntil = time + 1.45;
  });

  const fire = campfire();
  const pose = (a: Actor, action: Action, t: number) => {
    if (a.action !== action) {
      a.action = action;
      a.start = t;
    }
  };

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
    let xpNeed = 40 + (level - 1) * 30;
    while (xp >= xpNeed) {
      xp -= xpNeed;
      level++;
      inventory.setLevel(level);
      recalcHeroCaps(true);
      hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.3);
      ep = Math.min(maxEp, ep + maxEp * 0.3);
      triggerLevelUpVfx(level);
      showToast(`Level Up! Bot reached Lv.${level}`, 2.5);
      xpNeed = 40 + (level - 1) * 30;
    }
  }

  function handleEnemyDeath(b: Actor, t: number) {
    kills++;
    awardXp(b.xpReward);
    if (priorityTarget === b) priorityTarget = null;

    if (b.kind === "slime" || b.kind === "shroom") {
      sfx.play("slime_splat");
      spawnSplatter(b.x, b.z, "slime", 30, 1.15);
    } else if (b.kind === "wolf" || b.kind === "bear" || b.kind === "boar") {
      sfx.play("wolf_death");
      spawnSplatter(b.x, b.z, "blood", b.kind === "bear" ? 36 : 28, 1.15);
    } else {
      spawnSplatter(b.x, b.z, "blood", 28, 1.15);
    }

    // Only Humans (Bandits) and Special Mobs (Bears, Walking Toadstools) drop gold!
    const goldVal =
      b.kind === "human"
        ? 5 + stretch * 2
        : b.kind === "bear"
          ? 14 + stretch * 3
          : b.kind === "shroom"
            ? 4 + stretch
            : 0;
    if (goldVal > 0) {
      goldDrops.push(dropGold(b.x - 9, b.z, goldVal));
    }

    // Restrained wildlife drop rates (reduced by 50%)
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
      worn.forEach(([slot, id], i) => {
        const angle = (i / Math.max(1, worn.length)) * Math.PI * 2;
        // ~50% of worn bandit equipment is damaged in battle and drops as Battle Scraps instead!
        const dropId = Math.random() < 0.5 ? id : "loot-scraps";
        itemDrops.push(dropItem(dropId, b.x + 10 + Math.cos(angle) * 6, b.z + Math.sin(angle) * 4));
        delete b.equipped[slot];
      });
      if (worn.length && b.sheet) void b.sheet.compose(b.equipped);
    } else {
      const drop = UNIQUE_LOOT[b.kind];
      if (drop && Math.random() < drop.chance) {
        itemDrops.push(dropItem(drop.id, b.x + 10, b.z + 2));
      }
    }

    // Reduced chest odds by 50% (Bears keep higher mini-boss chest odds)
    const chestChance = b.kind === "bear" ? 0.45 : 0.16 + b.danger * 0.08;
    if (Math.random() < chestChance) {
      chestDrops.push(dropChest(rollChestId(Math.min(1, b.danger + (stretch - 1) * 0.15)), b.x, b.z - 12));
    }
    b.respawnAt = t + (mode === "dev" ? 30 : 45);
    pose(b, "death", t);
  }

  function applyDamage(attacker: Actor, target: Actor, rawDamage: number, t: number, empowered = false, isCrit = false) {
    if (target.hp <= 0) return;
    if (target === hero && t < invulnUntil) return;
    if (attacker === hero || target === hero) lastCombat = t;
    target.hitFlashUntil = t + (isCrit ? 0.14 : 0.09);
    target.hp = Math.max(0, target.hp - rawDamage);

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
      if (rawDamage < 5000) {
        if (isCrit) {
          spawnFloatingText(target.x, 42, target.z, `${rawDamage}★`, "crit");
        } else if (empowered) {
          spawnFloatingText(target.x, 38, target.z, `${rawDamage}!`, "gold");
        } else {
          spawnFloatingText(target.x, 38, target.z, `-${rawDamage}`, "normal");
        }
      }
    } else {
      spawnSplatter(hero.x, hero.z, "blood", 6, 0.6);
      spawnFloatingText(hero.x, 42, hero.z, `-${rawDamage}`, "hurt");
      shakeMag = Math.max(shakeMag, 1.1);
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
        showToast(`Grace saved your Bot! (${grace} left)`, 2.8);
      } else {
        atCamp = false;
        campTarget = null;
        closeCookingUI();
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

  function strike(a: Actor, b: Actor, damage: number, t: number) {
    if (t < a.next || a.hp <= 0 || b.hp <= 0) return;
    a.dir = face(b.x - a.x, b.z - a.z);
    const attack: Action = a.kind === "human" && Math.random() < 0.45 ? "attack2" : "attack1";
    const hasteMult = a === hero && t < hasteUntil ? 0.72 : 1;
    const baseCd =
      a.kind === "wolf" || a.kind === "spider"
        ? 0.76
        : a.kind === "slime" || a.kind === "cow"
          ? 1.15
          : a.kind === "bear"
            ? 1.05
            : attack === "attack2"
              ? 0.96
              : 0.85;
    a.action = attack;
    a.start = t;
    a.next = t + baseCd * hasteMult;
    const pwrBuff = a === hero && t < powerBoostUntil ? 5 : 0;
    const bonus = sumEquipmentStats(a.equipped).power + (a === hero ? (level - 1) * 2 + pwrBuff : 0);
    let totalDamage = damage + bonus;

    // Player basic melee attacks cleave multiple nearby mobs in an AoE!
    const targets: Actor[] = [b];
    if (a === hero && a.equipped.weapon1 !== "weapon-bow-0") {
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
    if (a === hero) {
      ep = Math.min(maxEp, ep + 3);
      const isMelee = a.equipped.weapon1 !== "weapon-bow-0";
      const isDual = Boolean(a.equipped.weapon1 && a.equipped.weapon2);
      if (isMelee) {
        spawnWeaponSwoosh(hero.x, hero.z, b.x, b.z, isDual, 34);
        sfx.play("weapon_swoosh", 0.85);
      }
      const critChance = 0.18 + (isDual ? 0.06 : 0);
      if (Math.random() < critChance) {
        isCrit = true;
        totalDamage = Math.round(totalDamage * 1.65);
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
          showToast("Out of gold · Gold Shots turned OFF", 1.6);
        }
      }
      if (!empowered) {
        playWeaponHitSfx(a.equipped.weapon1);
        if (a.equipped.weapon1 === "weapon-bow-0") {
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

  function triggerWeaponSpecial(hand: "w1" | "w2") {
    if (hero.hp <= 0 || paused || !runOverEl.hidden) return;
    const weaponId = hand === "w1" ? hero.equipped.weapon1 : hero.equipped.weapon2;
    const ab = getWeaponAbility(weaponId);
    if (!ab) return;
    const readyAt = hand === "w1" ? w1ReadyAt : w2ReadyAt;
    if (time < readyAt || ep < ab.epCost) return;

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
      showToast(`No enemy within ${ab.name} range`, 1.2);
      return;
    }

    ep = Math.max(0, ep - ab.epCost);
    if (hand === "w1") w1ReadyAt = time + ab.cooldown;
    else w2ReadyAt = time + ab.cooldown;
    lastCastHand = hand;
    lastCastTotal = ab.cooldown;

    hero.dir = face(mainTarget.x - hero.x, mainTarget.z - hero.z);
    hero.action = "attack1";
    hero.start = time;
    hero.next = Math.max(hero.next, time + 0.55);

    const pwrBuff = time < powerBoostUntil ? 5 : 0;
    let dmg = Math.round((hero.baseDmg + sumEquipmentStats(hero.equipped).power + (level - 1) * 2 + pwrBuff) * ab.damageMult);
    let gsTriggered = false;
    if (goldShotsOn && getGold() >= goldShotCost()) {
      setGold(getGold() - goldShotCost());
      dmg *= 2;
      gsTriggered = true;
    }

    shakeMag = Math.max(shakeMag, gsTriggered ? 3.5 : 2.2);
    if (ab.kind !== "volley") {
      spawnWeaponSwoosh(hero.x, hero.z, mainTarget.x, mainTarget.z, Boolean(hero.equipped.weapon2), ab.aoeRadius ? 44 : 38);
      sfx.play("weapon_swoosh", 0.95);
    }
    if (ab.aoeRadius) {
      const hitList = living.filter(en => distTo(hero, en) <= ab.aoeRadius!);
      sfx.play(gsTriggered ? "goldshot_hit" : "special_slam");
      for (const en of hitList) {
        applyDamage(hero, en, dmg, time, true, true);
        if (gsTriggered) spawnGoldShotImpactVfx(en.x, en.z);
        else spawnBurst(en.x, en.z, new Color4(1, 0.78, 0.3, 1), 16, 12);
      }
      spawnBurst(hero.x, hero.z, new Color4(1, 0.85, 0.35, 1), 24, ab.aoeRadius * 0.55);
      showToast(`${ab.name}! Hit ${hitList.length} for ${dmg}`, 1.4);
    } else {
      sfx.play(gsTriggered ? "goldshot_hit" : ab.kind === "volley" ? "bow_shot" : "special_slam");
      applyDamage(hero, mainTarget, dmg, time, true, true);
      if (gsTriggered) spawnGoldShotImpactVfx(mainTarget.x, mainTarget.z);
      else spawnBurst(mainTarget.x, mainTarget.z, ab.kind === "volley" ? new Color4(0.55, 0.9, 1, 1) : new Color4(1, 0.75, 0.35, 1), 18, 14);
      if (ab.kind === "flurry") hasteUntil = Math.max(hasteUntil, time + 3);
      showToast(`${ab.name}! ${dmg} dmg`, 1.4);
    }
    updateRunHud();
  }
  w1Btn.onclick = () => triggerWeaponSpecial("w1");
  w2Btn.onclick = () => triggerWeaponSpecial("w2");

  function draw(a: Actor, t: number) {
    const clip = a.spec.clips[a.action];
    const step = Math.floor((t - a.start) * clip.fps);
    const column = clip.column + (a.hp > 0 ? step % clip.count : Math.min(step, clip.count - 1));
    const row = directions.indexOf(a.dir);
    const cell = row * a.spec.cols + column;
    if (cell !== a.cell) {
      const uv = Array.from(a.baseUV, (value, i) => (i % 2 ? (7 - row + value) / 8 : (column + value) / a.spec.cols));
      a.mesh.updateVerticesData(VertexBuffer.UVKind, uv);
      a.cell = cell;
    }
    const x = a.x;
    const z = a.z;
    const y = height(x, z);
    fire.tint(a.mat.albedoColor, x, z);
    if (t < a.hitFlashUntil) {
      a.mat.albedoColor.r += 0.65;
      a.mat.albedoColor.g += 0.55;
      a.mat.albedoColor.b += 0.45;
    } else if (a === hero && goldShotsOn && a.hp > 0) {
      const glow = 0.14 + Math.sin(t * 10) * 0.06;
      a.mat.albedoColor.r += glow;
      a.mat.albedoColor.g += glow * 0.85;
    }
    a.mesh.visibility = a === hero && t < invulnUntil ? (Math.floor(t * 14) % 2 === 0 ? 0.55 : 1) : 1;
    a.mesh.position.set(x, y + a.spec.footY, z);
    a.bar.position.set(x, y + a.spec.barY, z - 0.8);
    a.fill.position.copyFrom(a.bar.position);
    a.fill.position.z -= 0.1;
    a.fill.scaling.x = Math.max(0, a.hp / a.maxHp);
    a.fill.position.x -= 12 * (1 - a.fill.scaling.x);
    a.bar.isVisible = a.fill.isVisible = a.hp > 0;
  }

  output.hidden = true;
  showToast("Tap ground to steer · Tap Gold Shots for 2× gold hits!", 3.2);

  engine.runRenderLoop(() => {
    const rawDt = Math.min(desktopPointer.matches ? 0.15 : 0.07, engine.getDeltaTime() / 1000);
    const dt = paused ? 0 : rawDt;
    time += dt;

    const distTo = (a: Actor, b: Actor) => Math.hypot(a.x - b.x, (a.z - b.z) * Math.SQRT1_2);
    const hasteSpeed = time < hasteUntil ? 26 : 0;
    const heroSpeed = 92 + sumEquipmentStats(hero.equipped).speed * 4 + hasteSpeed;
    const heroRange = hero.equipped.weapon1 === "weapon-bow-0" ? 122 : 24;

    if (priorityTarget && priorityTarget.hp <= 0) priorityTarget = null;

    let heroRunning = false;
    let combatTarget: Actor | null = null;

    const invOpen = inventory.isOpen();
    if (cookOpen && cookSizzling && !paused) {
      cookPos += dt * cookSpeed;
      if (cookPos >= 1) {
        resolveCookAttempt(1);
      } else {
        cookCursorEl.style.left = `${(cookPos * 100).toFixed(1)}%`;
      }
    }

    if (hero.hp > 0 && !paused) {
      if (atCamp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.25 * dt);
        ep = Math.min(maxEp, ep + maxEp * 0.3 * dt);
        if (!invOpen && !cookOpen && campTarget) {
          heroRunning = move(hero, campTarget.x, campTarget.z, heroSpeed, dt);
          if (!heroRunning) campTarget = null;
        }
        const fireAnchor = activeCampFire ?? nearestCampfireDist().spot;
        const distFromCamp = Math.hypot(hero.x - fireAnchor.x, (hero.z - depth(fireAnchor.row)) * Math.SQRT1_2);
        if (distFromCamp > 128) {
          atCamp = false;
          campTarget = null;
          activeCampFire = null;
          closeCookingUI();
          showToast("Left camp · Continuing run!", 1.8);
        }
      } else if (invOpen || cookOpen) {
        // Opening Inventory or Cooking pauses ONLY the Bot's running (stands in place; world stays live).
        heroRunning = false;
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
          const engageRange = Math.max(108, heroRange + 15);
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

          if (combatTarget) {
            const d = distTo(hero, combatTarget);
            if (d > heroRange - 2) {
              heroRunning = move(hero, combatTarget.x, combatTarget.z, heroSpeed, dt);
            }
          } else {
            let dropPos: { x: number; z: number } | null = null;
            let bestDropD = 54;
            for (const d of [...itemDrops, ...chestDrops, ...goldDrops]) {
              const dist = Math.hypot(hero.x - d.mesh.position.x, (hero.z - d.mesh.position.z) * Math.SQRT1_2);
              if (dist < bestDropD) {
                bestDropD = dist;
                dropPos = { x: d.mesh.position.x, z: d.mesh.position.z };
              }
            }
            if (dropPos) {
              heroRunning = move(hero, dropPos.x, dropPos.z, heroSpeed, dt);
            } else {
              const curRow = 3648 - hero.z * Math.SQRT1_2;
              if (curRow <= MAP_MIN_ROW + 220) {
                stretch++;
                clearDrops();
                hero.x = road(3420);
                hero.z = depth(3420);
                lastRow = 3420;
                priorityTarget = null;
                respawnAllEnemies(stretch);
                ep = Math.min(maxEp, ep + 15);
                showToast(`Stretch ${stretch} · Road grows more dangerous!`, 2.6);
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

    const { dist: campDist } = nearestCampfireDist();
    if (hero.hp > 0 && !inventory.isOpen()) {
      const nearFire = campDist < 95 || atCamp;
      if (mode === "play" && nearFire) {
        campActionsEl.hidden = false;
        campBtn.hidden = false;
        cookBtn.hidden = false;
        if (atCamp) {
          campBtn.textContent = "Continue Run ▶";
          campBtn.classList.add("resting");
        } else {
          campBtn.textContent = "Rest at Camp";
          campBtn.classList.remove("resting");
        }
      } else if (mode === "dev" && campDist < 95) {
        campActionsEl.hidden = false;
        campBtn.hidden = true;
        cookBtn.hidden = false;
      } else {
        campActionsEl.hidden = true;
        if (cookOpen && campDist > 130) closeCookingUI();
      }
    } else {
      campActionsEl.hidden = true;
    }

    let nearestInRange: Actor | null = null;
    let nearestDist = Infinity;
    for (const en of enemies) {
      if (!en.hp && en.respawnAt && time >= en.respawnAt) {
        const st = buildEnemyStats(en.kind, en.danger, stretch);
        en.equipped = en.kind === "human" ? rollNpcEquipment(en.danger) : {};
        en.maxHp = st.baseHp + sumEquipmentStats(en.equipped).hp;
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
      const mobSpeed = en.baseSpeed + sumEquipmentStats(en.equipped).speed * 2;
      const canAggro = en.hp > 0 && hero.hp > 0 && !paused && !atCamp;
      const chasing = canAggro && d <= en.aggro && d > 22 && move(en, hero.x, hero.z, mobSpeed, dt);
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
        pose(en, chasing ? "move" : "idle", time);
      }
      draw(en, time);
    }

    if (hero.hp > 0 && !paused && !atCamp && !steerTarget && nearestInRange) {
      strike(hero, nearestInRange, hero.baseDmg, time);
    }

    if (hero.hp > 0 && !paused) {
      ep = Math.min(maxEp, ep + 3.5 * dt);
      if (hero.hp < hero.maxHp && time - lastCombat >= 4) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.04 * dt);
      }
    }

    const heroClip = hero.spec.clips[hero.action];
    const heroAttackDur = heroClip.count / heroClip.fps;
    if (hero.hp > 0 && (!isAttack(hero.action) || time - hero.start >= heroAttackDur)) {
      pose(hero, heroRunning ? "move" : "idle", time);
    }
    draw(hero, time);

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
      const age = (time - fl.born) / fl.dur;
      if (age >= 1) {
        fl.mesh.dispose();
        fl.mat.dispose();
        activeFlashes.splice(i, 1);
      } else {
        const s = 0.55 + age * fl.maxScale;
        fl.mesh.scaling.set(s, s, 1);
        fl.mesh.rotation.z += fl.rotSpeed * dt;
        fl.mat.alpha = Math.max(0, 1 - age * age);
      }
    }

    for (let i = activeSwooshes.length - 1; i >= 0; i--) {
      const sw = activeSwooshes[i];
      const age = (time - sw.born) / sw.dur;
      if (age >= 1) {
        sw.mesh.dispose();
        sw.mat.dispose();
        activeSwooshes.splice(i, 1);
      } else {
        const s = sw.baseScale * (0.78 + age * 0.42);
        sw.mesh.scaling.x = s;
        sw.mesh.scaling.y = sw.mesh.scaling.y < 0 ? -s : s;
        sw.mesh.rotation.z += sw.spinSpeed * dt;
        sw.mat.alpha = Math.max(0, (1 - age) * (1 - age) * 0.92);
      }
    }

    // Animate 3D Arcing Combat Text (ballistic 3D arcs around target with elastic pop-in!)
    for (let i = activeCombatTexts.length - 1; i >= 0; i--) {
      const ct = activeCombatTexts[i];
      const age = (time - ct.born) / ct.dur;
      if (age >= 1) {
        ct.mesh.dispose();
        ct.mat.dispose();
        ct.tex.dispose();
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
        ct.mesh.scaling.set(s, s, 1);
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
            rise.manualEmitCount = 24;
            rise.disposeOnStop = true;
            rise.targetStopDuration = 0.95;
            rise.start();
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
    followCamera(cx, cz);
    trackSun(cx, cz);
    animateScenery(time, cx, cz);

    const coinFrame = Math.min(8, Math.floor(time * 8) % 34);
    if (coinFrame !== lastCoin) {
      icon.src = coinFrames[coinFrame].src;
      lastCoin = coinFrame;
    }

    for (let i = goldDrops.length - 1; i >= 0; i--) {
      const d = goldDrops[i];
      if (Math.hypot(hero.x - d.mesh.position.x, (hero.z - d.mesh.position.z) * Math.SQRT1_2) < 16) {
        setGold(getGold() + d.value);
        sfx.play("coin_pickup");
        d.shine.dispose(false);
        d.mesh.dispose();
        d.mat.dispose();
        goldDrops.splice(i, 1);
      }
    }

    for (let i = itemDrops.length - 1; i >= 0; i--) {
      const g = itemDrops[i];
      if (Math.hypot(hero.x - g.mesh.position.x, (hero.z - g.mesh.position.z) * Math.SQRT1_2) < 18) {
        if (inventory.addItem(g.itemId)) {
          const item = ITEMS[g.itemId];
          const loot = LOOT[g.itemId];
          sfx.play("equip_gear", 0.7);
          updateBagLabel();
          showToast(item ? `Looted ${item.name} (${item.star}★)` : `Looted ${loot?.name ?? g.itemId}`);
          g.shine.dispose(false);
          g.mesh.dispose();
          g.mat.dispose();
          g.tex.dispose();
          itemDrops.splice(i, 1);
        }
      }
    }

    const chestSpin = Math.floor(time * 5.5) % 8;
    for (let i = chestDrops.length - 1; i >= 0; i--) {
      const c = chestDrops[i];
      if (c.frame !== chestSpin) {
        c.mat.albedoTexture = c.frames[chestSpin];
        c.frame = chestSpin;
      }
      if (Math.hypot(hero.x - c.mesh.position.x, (hero.z - c.mesh.position.z) * Math.SQRT1_2) < 18) {
        if (inventory.addItem(c.chestId)) {
          sfx.play("coin_pickup", 0.9);
          updateBagLabel();
          showToast(`Looted ${CHESTS[c.chestId].name}`);
          uncast(c.mesh);
          c.mesh.dispose();
          c.mat.dispose();
          chestDrops.splice(i, 1);
        }
      }
    }

    sfx.update({
      dt: rawDt,
      isNight: nightBtn.textContent === "Day",
      campfireDist: campDist,
      running: !paused && heroRunning && hero.hp > 0,
      alive: hero.hp > 0,
    });

    updateRunHud();
    if (toastUntil && time >= toastUntil) {
      output.hidden = true;
      toastUntil = 0;
    }
    fire.update(time);
    scene.render();
  });
}

// The map editor exists only on the dev server (?editor). Production builds drop it.
const start = import.meta.env.DEV && new URLSearchParams(location.search).has("editor") ? import("./editor").then(m => m.edit()) : play();
start.catch(e => {
  output.hidden = false;
  output.textContent = "Meadow could not load: " + e.message;
  console.error(e);
});
