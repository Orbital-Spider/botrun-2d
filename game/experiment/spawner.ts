import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { sfx } from "./audio";
import {
  type Action,
  BANDIT_CONFIG,
  BIOME_SPAWN_POOLS,
  CREATURES,
  ENCOUNTER_SLOTS,
  HUMAN_ATLAS_URL,
  MOB_NAMES,
  MOB_SPECS,
  type MobKind,
  SHARED_MOB_KINDS,
  rollCreatureStats,
} from "./data/creatures";
import { STRINGS } from "./data/strings";
import {
  ActorSheet,
  ActorSheetPool,
  CHESTS,
  type EquippedMap,
  ITEMS,
  LOOT,
  drawPrototypeIcon,
  getItemIcon,
  rollChestId,
  rollDestroyedScrapId,
  rollEnemyDiscoveryDrop,
  rollNpcEquipment,
  sumEquipmentStats,
} from "./equipment";
import { road } from "./ground";
import additions from "./library.json";
import {
  type Actor,
  DIRECTIONS,
  type RunState,
  distTo,
  face,
  getDiscoveryCtx,
  getLiveHeroStats,
  hasBuff,
  resetActorRuntimeState,
} from "./state";
import type { VfxSystem } from "./vfx";
import { attachWorldFog } from "./weather";
import {
  type FireSpot,
  MAP_MIN_ROW,
  V,
  camera,
  cast,
  depth,
  fires,
  height,
  scene,
  spriteMaterial,
  texture,
  uncast,
  upright,
} from "./world";

export const TRADER_WALK_SPEED = 36;
export const TRADER_INTERACT_DIST = 92;
export const BUCKET_Z = 512;
const TRADER_STAY_MIN = 5 * 60;
const TRADER_STAY_MAX = 20 * 60;

const bucketOf = (z: number): number => Math.max(0, (z / BUCKET_Z) | 0);

function swapRemove<T>(arr: T[] | undefined, item: T): void {
  if (!arr) return;
  const idx = arr.indexOf(item);
  if (idx === -1) return;
  const last = arr.length - 1;
  if (idx !== last) arr[idx] = arr[last];
  arr.pop();
}

export interface PreloadedEntityTextures {
  baseHumanTex: Texture;
  sharedMobTex: Partial<Record<MobKind, Texture>>;
  chestTextures: Record<string, Texture[]>;
}

/** Queue and initialize base human atlas, shared mob sprite sheets, and chest spin frames before `waitForWorldReady`. */
export async function preloadActorAndDropTextures(): Promise<PreloadedEntityTextures> {
  const baseHumanTex = texture(HUMAN_ATLAS_URL);
  baseHumanTex.anisotropicFilteringLevel = 1;
  if (!baseHumanTex.isReady()) {
    await new Promise<void>(resolve => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, 5000);
      baseHumanTex.onLoadObservable.addOnce(done);
    });
  }

  const sharedMobTex: Partial<Record<MobKind, Texture>> = {};
  for (const kind of SHARED_MOB_KINDS) {
    const t = texture(MOB_SPECS[kind].url);
    t.hasAlpha = true;
    t.anisotropicFilteringLevel = 1;
    t.wrapU = Texture.CLAMP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    sharedMobTex[kind] = t;
  }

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

  return { baseHumanTex, sharedMobTex, chestTextures };
}

export function createActorFactory(
  textures: PreloadedEntityTextures,
  fireTint: (color: Color3, x: number, z: number) => void
) {
  const maxWorldZ = depth(MAP_MIN_ROW);
  const hpBarMatCache = new Map<string, StandardMaterial>();
  // Viewport-pooled compositor for NPC humans (caps NPC human VRAM to <= 6 sheets while Player keeps 1 dedicated sheet).
  const npcSheetPool = new ActorSheetPool(HUMAN_ATLAS_URL, textures.baseHumanTex, 6);
  const enemyBuckets: Actor[][] = [];
  const enabledEnemies = new Set<Actor>();

  function syncEnemyBucket(en: Actor) {
    const nextB = bucketOf(en.z);
    if (en.zBucket === nextB) return;
    if (en.zBucket !== undefined) {
      swapRemove(enemyBuckets[en.zBucket], en);
    }
    let bucket = enemyBuckets[nextB];
    if (!bucket) enemyBuckets[nextB] = bucket = [];
    bucket.push(en);
    en.zBucket = nextB;
  }

  function removeEnemyBucket(en: Actor) {
    if (en.zBucket !== undefined) {
      swapRemove(enemyBuckets[en.zBucket], en);
      en.zBucket = undefined;
    }
    enabledEnemies.delete(en);
  }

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
    registerBucket?: boolean;
  }): Actor {
    const def = CREATURES[options.kind];
    const spec = def.sheet;
    const mat = spriteMaterial(options.name, spec.url);
    const isPlayer = options.name === "Player";
    let actorSheet: ActorSheet | null = null;
    if (options.kind === "human") {
      if (isPlayer) {
        actorSheet = new ActorSheet(options.name, HUMAN_ATLAS_URL);
        mat.diffuseTexture = actorSheet.texture;
      } else {
        mat.diffuseTexture = textures.baseHumanTex;
      }
    } else {
      mat.diffuseTexture = textures.sharedMobTex[options.kind]!;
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
    const barColor = isPlayer ? "#67dc72" : def.barColor;
    for (const [part, color] of [
      [bar, "#141611"],
      [fill, barColor],
    ] as const) {
      part.material = getHpBarMat(color);
      part.isPickable = false;
    }
    const equipped = options.equipped ?? {};
    const equipStats = sumEquipmentStats(equipped);
    const maxHp = (options.baseHp ?? 100) + equipStats.hp;
    const x = Math.max(40, Math.min(600, road(options.row) + (options.offsetX ?? 0)));
    const actor: Actor = {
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
      action: "idle",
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
      friendly: Boolean(options.friendly ?? def.friendly),
    };
    if (options.registerBucket) {
      actor.mesh.setEnabled(false);
      actor.bar.setEnabled(false);
      actor.fill.setEnabled(false);
      syncEnemyBucket(actor);
    }
    return actor;
  }

  function disableOffscreenEnemy(a: Actor, releaseSheet = false) {
    if (a.mesh.isEnabled()) {
      a.mesh.setEnabled(false);
      a.bar.setEnabled(false);
      a.fill.setEnabled(false);
    }
    enabledEnemies.delete(a);
    if (releaseSheet && a.kind === "human" && !a.sheet) {
      npcSheetPool.release(a);
    }
  }

  function disposeActor(a: Actor) {
    removeEnemyBucket(a);
    if (a.kind === "human" && !a.sheet) {
      npcSheetPool.release(a);
    }
    uncast(a.mesh);
    a.mesh.dispose();
    a.bar.dispose();
    a.fill.dispose();
    a.mat.dispose();
    a.sheet?.dispose();
  }

  function pose(a: Actor, action: Action, t: number) {
    if (a.action !== action) {
      a.action = action;
      a.start = t;
      a.animPhase = 0;
    }
  }

  function move(a: Actor, x: number, z: number, speed: number, dt: number): boolean {
    const dx = x - a.x;
    const dz = z - a.z;
    const d = Math.hypot(dx, dz * Math.SQRT1_2);
    if (d < 0.25) return false;
    const step = Math.min(1, (speed * dt) / d);
    a.dir = face(dx, dz);
    a.x = Math.max(24, Math.min(616, a.x + dx * step));
    a.z = Math.max(24, Math.min(maxWorldZ - 24, a.z + dz * step));
    if (a.zBucket !== undefined) syncEnemyBucket(a);
    return true;
  }

  function draw(a: Actor, t: number, state: RunState, dtStep = 0) {
    const x = a.x;
    const z = a.z;
    const clip = a.spec.clips[a.action];
    if (a.action === "move" && dtStep > 0) {
      a.animPhase += dtStep * clip.fps * a.animScale;
    }
    const dzScreen = Math.abs(z - state.lastCamZ) * Math.SQRT1_2;
    const orthoTop = camera.orthoTop ?? 340;
    const isPooledHuman = a.kind === "human" && !a.sheet;
    if (isPooledHuman) {
      if (dzScreen <= orthoTop + 360) {
        void npcSheetPool.acquire(a);
      } else if (dzScreen > orthoTop + 420) {
        npcSheetPool.release(a);
      }
    }

    const inView = a === state.hero || dzScreen <= orthoTop + 260;
    if (!inView) {
      if (a.mesh.isEnabled()) {
        a.mesh.setEnabled(false);
        a.bar.setEnabled(false);
        a.fill.setEnabled(false);
      }
      if (a.zBucket !== undefined) enabledEnemies.delete(a);
      return;
    }
    if (!a.mesh.isEnabled()) {
      a.mesh.setEnabled(true);
    }
    if (a.zBucket !== undefined) enabledEnemies.add(a);
    a.mesh.isVisible = a.hp > 0 || a.kind !== "chicken";
    const step = a.action === "move" ? Math.floor(a.animPhase) : Math.floor((t - a.start) * clip.fps);
    const column = clip.column + (a.hp > 0 ? step % clip.count : Math.min(step, clip.count - 1));
    const row = DIRECTIONS.indexOf(a.dir as (typeof DIRECTIONS)[number]);
    const safeRow = row >= 0 ? row : 2;
    const cell = safeRow * a.spec.cols + column;
    if (cell !== a.cell) {
      const uv = a.uvBuf;
      const base = a.baseUV;
      const cols = a.spec.cols;
      for (let i = 0; i < base.length; i++) {
        uv[i] = i % 2 ? (7 - safeRow + base[i]) / 8 : (column + base[i]) / cols;
      }
      a.mesh.updateVerticesData(VertexBuffer.UVKind, uv);
      a.cell = cell;
    }
    const y = height(x, z);
    fireTint(a.mat.emissiveColor, x, z);
    if (t < a.hitFlashUntil) {
      a.mat.emissiveColor.r = Math.min(1, a.mat.emissiveColor.r + 0.55);
      a.mat.emissiveColor.g *= 0.45;
      a.mat.emissiveColor.b *= 0.42;
    } else if (a === state.hero && state.goldShotsOn && a.hp > 0) {
      const glow = 0.18 + Math.sin(t * 10) * 0.08;
      a.mat.emissiveColor.r = Math.min(1, a.mat.emissiveColor.r + glow);
      a.mat.emissiveColor.g = Math.min(1, a.mat.emissiveColor.g + glow * 0.65);
      a.mat.emissiveColor.b = Math.max(0, a.mat.emissiveColor.b - glow * 0.45);
    }
    a.mesh.visibility =
      a === state.hero && hasBuff(state, "invuln") ? (Math.floor(t * 14) % 2 === 0 ? 0.55 : 1) : 1;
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

  return {
    npcSheetPool,
    enemyBuckets,
    enabledEnemies,
    syncEnemyBucket,
    disableOffscreenEnemy,
    getHpBarMat,
    makeActor,
    disposeActor,
    pose,
    move,
    draw,
  };
}

export type ActorFactory = ReturnType<typeof createActorFactory>;

export function createSpawnerSystem(
  state: RunState,
  vfx: VfxSystem,
  actorFactory: ActorFactory,
  textures: PreloadedEntityTextures
) {
  const maxWorldZ = depth(MAP_MIN_ROW);
  const {
    npcSheetPool,
    enemyBuckets,
    enabledEnemies,
    syncEnemyBucket,
    disableOffscreenEnemy,
    makeActor,
    disposeActor,
    pose,
    move,
    draw,
  } = actorFactory;

  let visitStamp = 1;
  const visitedActors = new WeakMap<Actor, number>();

  /** Iterate enemies in Z-buckets overlapping `[centerZ - radiusZ, centerZ + radiusZ]`. */
  function forEachEnemyNearZ(centerZ: number, radiusZ: number, fn: (en: Actor) => void) {
    if (enemyBuckets.length === 0) return;
    const b0 = bucketOf(centerZ - radiusZ);
    const b1 = Math.min(enemyBuckets.length - 1, bucketOf(centerZ + radiusZ));
    for (let b = b0; b <= b1; b++) {
      const bucket = enemyBuckets[b];
      if (!bucket) continue;
      // Copy snapshot only if callback may mutate bucket membership via `move()`.
      for (let i = bucket.length - 1; i >= 0; i--) {
        const en = bucket[i];
        if (en) fn(en);
      }
    }
  }

  /**
   * Simulate & draw only enemies within active Z-buckets around the hero and camera (`O(viewport)`),
   * while cleanly disabling any previously-visible enemies left behind after camera warps.
   */
  function tickActiveEnemies(simFn: (en: Actor) => void) {
    const orthoTop = camera.orthoTop ?? 340;
    const simRadiusZ = (orthoTop + 460) * Math.SQRT2;
    const stamp = ++visitStamp;

    const visitBand = (centerZ: number) => {
      if (enemyBuckets.length === 0) return;
      const b0 = bucketOf(centerZ - simRadiusZ);
      const b1 = Math.min(enemyBuckets.length - 1, bucketOf(centerZ + simRadiusZ));
      for (let b = b0; b <= b1; b++) {
        const bucket = enemyBuckets[b];
        if (!bucket || bucket.length === 0) continue;
        // Iterate backwards safely in case `move()` shifts an enemy into an adjacent bucket.
        for (let i = bucket.length - 1; i >= 0; i--) {
          const en = bucket[i];
          if (!en || visitedActors.get(en) === stamp) continue;
          visitedActors.set(en, stamp);
          simFn(en);
        }
      }
    };

    visitBand(state.hero.z);
    if (Math.abs(state.lastCamZ - state.hero.z) > BUCKET_Z * 0.5) {
      visitBand(state.lastCamZ);
    }

    // Ensure any previously-enabled enemy now outside the active window (e.g. after a stretch warp) disables cleanly.
    for (const en of enabledEnemies) {
      if (visitedActors.get(en) !== stamp) {
        const releaseSheet = Math.abs(en.z - state.lastCamZ) * Math.SQRT1_2 > orthoTop + 420;
        disableOffscreenEnemy(en, releaseSheet);
      }
    }
  }

  let traderState: "camp" | "travel" = "camp";
  let traderCampIdx = 0;
  let traderStayUntil = 0;
  let traderWaypoints: { x: number; z: number }[] = [];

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
    const steps = 3 + Math.floor(Math.random() * 3);
    const pts: { x: number; z: number }[] = [];
    for (let i = 1; i < steps; i++) {
      const k = i / steps;
      const r = fromRow + (toRow - fromRow) * k + (Math.random() - 0.5) * 140;
      const clampedRow = Math.max(MAP_MIN_ROW + 240, Math.min(3440, r));
      const rx = road(clampedRow);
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
    const { goblinTrader, traderMule } = state;
    if (Math.random() < 0.75) {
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
      traderCampIdx = Math.floor(Math.random() * fires.length);
      const startRow = Math.max(
        MAP_MIN_ROW + 400,
        Math.min(3100, fires[traderCampIdx].row + (Math.random() < 0.5 ? 420 : -420))
      );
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

  function tickGoblinTrader(dt: number, invOpen: boolean): boolean {
    const { hero, goblinTrader, traderMule, time } = state;
    const nearTrader = distTo(hero, goblinTrader) < TRADER_INTERACT_DIST;
    if (!nearTrader && state.tradingWithGoblin && state.mode !== "dev") state.tradingWithGoblin = false;

    if (!state.paused) {
      let goblinMoving = false;
      if (nearTrader && invOpen) {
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

      const muleDist = distTo(goblinTrader, traderMule);
      let muleMoving = false;
      if (muleDist > 34) {
        traderMule.animScale = 0.88;
        muleMoving = move(traderMule, goblinTrader.x, goblinTrader.z, TRADER_WALK_SPEED * 1.06, dt);
      }
      pose(traderMule, muleMoving ? "move" : "idle", time);
    }
    draw(goblinTrader, time, state, dt);
    draw(traderMule, time, state, dt);
    return nearTrader;
  }

  function pickSafeSpawnRow(minRow: number, maxRow: number): number {
    for (let attempt = 0; attempt < 24; attempt++) {
      const row = minRow + Math.random() * (maxRow - minRow);
      if (row > 3120 || row < MAP_MIN_ROW + 340) continue;
      const nearFire = fires.some(f => Math.abs(f.row - row) < 260);
      if (!nearFire) return Math.round(row);
    }
    return Math.round((minRow + maxRow) * 0.5);
  }

  function spawnInitialEnemies() {
    for (let i = 0; i < ENCOUNTER_SLOTS.length; i++) {
      const slot = ENCOUNTER_SLOTS[i];
      const zoneHint = i / (ENCOUNTER_SLOTS.length - 1);
      const st = rollCreatureStats(slot.kind, zoneHint);
      const label = `${MOB_NAMES[slot.kind]} ${i + 1}`;
      state.enemies.push(
        makeActor({
          name: label,
          kind: slot.kind,
          row: slot.row,
          offsetX: slot.offsetX,
          equipped: slot.kind === "human" ? rollNpcEquipment(st.strength) : {},
          danger: st.strength,
          registerBucket: true,
          ...st,
        })
      );
    }
  }

  async function composeAllHumanSheets(): Promise<void> {
    const orthoTop = camera.orthoTop ?? 360;
    const nearHumans = state.enemies.filter(
      e => e.kind === "human" && Math.abs(e.z - state.hero.z) * Math.SQRT1_2 <= orthoTop + 420
    );
    await Promise.all([
      state.hero.sheet!.compose(state.hero.equipped),
      ...nearHumans.map(e => npcSheetPool.acquire(e)),
    ]);
  }

  function respawnDormantEnemy(en: Actor) {
    const zoneHint = Math.max(0, Math.min(1, (3100 - en.spawnRow) / 10000));
    const st = rollCreatureStats(en.kind, zoneHint);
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
    syncEnemyBucket(en);
    en.dir = "south";
    en.action = "idle";
    en.start = state.time;
    en.next = state.time;
    en.respawnAt = 0;
    resetActorRuntimeState(state, en);
    if (en.sheet) void en.sheet.compose(en.equipped);
    else if (en.kind === "human") npcSheetPool.refreshIfOwned(en);
  }

  function respawnAllEnemies(currentStretch: number) {
    const { enemies } = state;
    while (enemies.length > ENCOUNTER_SLOTS.length) {
      const extra = enemies.pop()!;
      if (state.priorityTarget === extra) state.priorityTarget = null;
      disposeActor(extra);
    }

    enemies.forEach((e, i) => {
      const zoneHint = i / (ENCOUNTER_SLOTS.length - 1);
      const st = rollCreatureStats(e.kind, zoneHint);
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
      syncEnemyBucket(e);
      e.dir = "south";
      e.action = "idle";
      e.start = state.time;
      e.next = state.time;
      e.respawnAt = 0;
      resetActorRuntimeState(state, e);
      if (e.sheet) void e.sheet.compose(e.equipped);
      else if (e.kind === "human") npcSheetPool.release(e);
    });

    if (currentStretch > 1) {
      const extraTier = currentStretch - 1;
      const extraBears = Math.min(8, extraTier * 2);
      const extraBandits = Math.min(BANDIT_CONFIG.maxExtra, extraTier * BANDIT_CONFIG.extraPerStretch);
      const extraWildlife = Math.min(28, extraTier * 5);

      const spawnExtra = (kind: MobKind, minRow: number, maxRow: number) => {
        const row = pickSafeSpawnRow(minRow, maxRow);
        const zoneHint = Math.max(0, Math.min(1, (3100 - row) / 10000));
        const st = rollCreatureStats(kind, zoneHint);
        const offsetX = Math.round((Math.random() - 0.5) * 44);
        const actor = makeActor({
          name: `${MOB_NAMES[kind]} ${enemies.length + 1}`,
          kind,
          row,
          offsetX,
          equipped: kind === "human" ? rollNpcEquipment(st.strength) : {},
          danger: st.strength,
          registerBucket: true,
          ...st,
        });
        actor.start = state.time;
        actor.next = state.time;
        enemies.push(actor);
      };

      for (let i = 0; i < extraBears; i++) {
        const southAllowed = currentStretch >= 3 && i % 3 === 2;
        spawnExtra("bear", -6820, southAllowed ? 1600 : -450);
      }

      for (let i = 0; i < extraBandits; i++) {
        spawnExtra("human", -6820, 2200);
      }

      for (let i = 0; i < extraWildlife; i++) {
        const pool = BIOME_SPAWN_POOLS[i % BIOME_SPAWN_POOLS.length];
        const kind = pool.kinds[Math.floor(Math.random() * pool.kinds.length)];
        spawnExtra(kind, pool.minRow, pool.maxRow);
      }
    }
  }

  // Ground drops & HUD coin animation (cached materials + Z-band spatial buckets)
  const coin = additions.find(p => p.kind === "coin")!;
  const piles = additions.filter(p => p.kind === "pile");
  const coinFrames = Array.from({ length: 9 }, (_, i) => {
    const img = new Image();
    img.src = coin.file.replace(".png", "-" + i + ".png");
    return img;
  });
  const coinHudIcon = document.querySelector<HTMLImageElement>("#gold img")!;
  let lastCoin = -1;

  function tickCoinHudIcon(time: number) {
    const coinFrame = Math.min(8, Math.floor(time * 8) % 34);
    if (coinFrame !== lastCoin) {
      coinHudIcon.src = coinFrames[coinFrame].src;
      lastCoin = coinFrame;
    }
  }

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

  const itemDropMatCache = new Map<string, StandardMaterial>();
  function getItemDropMat(itemId: string): StandardMaterial {
    const item = ITEMS[itemId];
    const loot = LOOT[itemId];
    const iconUrl = item?.icon ?? loot?.icon;
    const cacheKey = iconUrl ?? `proto:${itemId}`;
    let m = itemDropMatCache.get(cacheKey);
    if (!m) {
      if (iconUrl) {
        m = spriteMaterial("DropMat_" + cacheKey, iconUrl);
      } else {
        const tex = new DynamicTexture(
          "DropProto_" + itemId,
          { width: 32, height: 32 },
          scene,
          false,
          Texture.NEAREST_SAMPLINGMODE
        );
        tex.hasAlpha = true;
        if (item) {
          drawPrototypeIcon(tex.getContext() as unknown as CanvasRenderingContext2D, item);
          tex.update(true);
        }
        m = spriteMaterial("DropMat_" + cacheKey, HUMAN_ATLAS_URL);
        m.diffuseTexture = tex;
      }
      m.disableLighting = true;
      m.emissiveColor = Color3.White();
      itemDropMatCache.set(cacheKey, m);
    }
    return m;
  }

  const chestDropMatCache = new Map<string, StandardMaterial>();
  function getChestDropMat(chestId: string): StandardMaterial {
    let m = chestDropMatCache.get(chestId);
    if (!m) {
      m = spriteMaterial("Dropped " + chestId, CHESTS[chestId].frames[0]);
      m.diffuseTexture = textures.chestTextures[chestId][0];
      chestDropMatCache.set(chestId, m);
    }
    return m;
  }

  type GoldDrop = {
    kind: "gold";
    x: number;
    z: number;
    zBucket: number;
    value: number;
    mesh: ReturnType<typeof upright>;
    shine: ParticleSystem;
    baseRate: number;
  };
  type ItemDrop = {
    kind: "item";
    x: number;
    z: number;
    zBucket: number;
    itemId: string;
    mesh: ReturnType<typeof upright>;
    shine: ParticleSystem;
    baseRate: number;
    guardUntil: number;
  };
  type ChestDrop = {
    kind: "chest";
    x: number;
    z: number;
    zBucket: number;
    chestId: string;
    mesh: ReturnType<typeof upright>;
    guardUntil: number;
  };
  type AnyDrop = GoldDrop | ItemDrop | ChestDrop;

  const allDrops: AnyDrop[] = [];
  const dropBuckets: AnyDrop[][] = [];
  const enabledDrops = new Set<AnyDrop>();
  let nextBagFullToastAt = 0;

  function registerDrop<T extends AnyDrop>(drop: T): T {
    allDrops.push(drop);
    let bucket = dropBuckets[drop.zBucket];
    if (!bucket) dropBuckets[drop.zBucket] = bucket = [];
    bucket.push(drop);
    enabledDrops.add(drop);
    return drop;
  }

  function destroyDrop(drop: AnyDrop) {
    swapRemove(dropBuckets[drop.zBucket], drop);
    swapRemove(allDrops, drop);
    enabledDrops.delete(drop);
    if (drop.kind === "chest") {
      uncast(drop.mesh);
      drop.mesh.dispose();
    } else {
      drop.shine.dispose(false);
      drop.mesh.dispose();
    }
  }

  function setDropEnabled(drop: AnyDrop, enabled: boolean) {
    if (drop.mesh.isEnabled() !== enabled) {
      drop.mesh.setEnabled(enabled);
      if (drop.kind !== "chest") {
        drop.shine.emitRate = enabled ? drop.baseRate : 0;
      }
    }
    if (enabled) enabledDrops.add(drop);
    else enabledDrops.delete(drop);
  }

  function dropGold(x: number, z: number, value = 1): GoldDrop {
    const pile = piles[Math.floor(Math.random() * piles.length)];
    const mat = getGoldDropMat(pile.file);
    const mesh = upright("Dropped gold", pile.size, pile.size / 2, mat);
    mesh.position.set(x, height(x, z) + 0.2, z - 0.5);
    mesh.receiveShadows = false;
    const shine = new ParticleSystem("Gold glints", 8, scene);
    shine.particleTexture = vfx.glint;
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
    return registerDrop({ kind: "gold", x, z, zBucket: bucketOf(z), value, mesh, shine, baseRate: 3.5 });
  }

  function dropItem(itemId: string, x: number, z: number, guardUntil = 0): ItemDrop {
    const loot = LOOT[itemId];
    const mat = getItemDropMat(itemId);
    const isSpecialDrop = Boolean(loot?.unlockAbility || loot?.grantGrace);
    const mesh = upright(
      "Dropped " + itemId,
      isSpecialDrop ? 32 : loot ? 28 : 36,
      isSpecialDrop ? 16 : loot ? 14 : 18,
      mat
    );
    mesh.position.set(x, height(x, z) + 0.2, z - 0.5);
    mesh.receiveShadows = false;
    const shine = new ParticleSystem("Gear glints", isSpecialDrop ? 10 : 6, scene);
    shine.particleTexture = vfx.glint;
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
    return registerDrop({ kind: "item", x, z, zBucket: bucketOf(z), itemId, mesh, shine, baseRate, guardUntil });
  }

  function dropChest(chestId: string, x: number, z: number, guardUntil = 0): ChestDrop {
    const mat = getChestDropMat(chestId);
    const mesh = upright("Dropped " + chestId, 34, 17, mat);
    mesh.position.set(x, height(x, z) + 0.1, z - 0.6);
    cast(mesh);
    return registerDrop({ kind: "chest", x, z, zBucket: bucketOf(z), chestId, mesh, guardUntil });
  }

  function clearDrops() {
    nextBagFullToastAt = 0;
    while (allDrops.length) {
      const d = allDrops.pop()!;
      if (d.kind === "chest") {
        uncast(d.mesh);
        d.mesh.dispose();
      } else {
        d.shine.dispose(false);
        d.mesh.dispose();
      }
    }
    dropBuckets.length = 0;
    enabledDrops.clear();
  }

  function spawnDropsAroundHero(itemId: string, count: number, guardSec: number) {
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.PI * 0.75;
      const rad = count > 1 ? 24 + (i % 2) * 8 : 24;
      const dx = Math.max(24, Math.min(616, state.hero.x + Math.cos(ang) * rad));
      const dz = Math.max(24, Math.min(maxWorldZ - 24, state.hero.z - Math.abs(Math.sin(ang)) * rad - 8));
      if (CHESTS[itemId]) {
        dropChest(itemId, dx, dz, state.time + guardSec);
      } else {
        dropItem(itemId, dx, dz, state.time + guardSec);
      }
    }
  }

  function spillOverflowToGround(itemId: string, count: number) {
    spawnDropsAroundHero(itemId, count, 1.5);
  }

  function findNearestDrop(radius: number): { x: number; z: number } | null {
    if (dropBuckets.length === 0) return null;
    const { hero, time, bag } = state;
    const radiusZ = radius * Math.SQRT2 + 16;
    const b0 = bucketOf(hero.z - radiusZ);
    const b1 = Math.min(dropBuckets.length - 1, bucketOf(hero.z + radiusZ));
    let best: { x: number; z: number } | null = null;
    let bestD = radius;

    for (let b = b0; b <= b1; b++) {
      const bucket = dropBuckets[b];
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const d = bucket[i];
        if (d.kind !== "gold") {
          if (d.guardUntil && time < d.guardUntil) continue;
          const reqId = d.kind === "item" ? d.itemId : d.chestId;
          if (!bag.canAdd(reqId, 1)) continue;
        }
        const dist = Math.hypot(hero.x - d.x, (hero.z - d.z) * Math.SQRT1_2);
        if (dist < bestD) {
          bestD = dist;
          best = { x: d.x, z: d.z };
        }
      }
    }
    return best;
  }

  function tickDrops(callbacks: {
    addBagItem: (id: string) => boolean;
    getBagCapacity: () => number;
    addGold: (delta: number) => void;
    updateBagLabel: () => void;
    showToast: (text: string, duration?: number, iconUrl?: string) => void;
    showLootToast: (iconUrl: string, duration?: number) => void;
  }) {
    if (allDrops.length === 0) return;
    const { hero, time, lastCamZ } = state;
    const dropCullScreen = (camera.orthoTop ?? 340) + 200;
    const dropCullZ = dropCullScreen * Math.SQRT2;

    // Spin visible chest shared materials (at most 4 chest types).
    const chestSpin = Math.floor(time * 5.5) % 8;
    for (const [cid, cMat] of chestDropMatCache) {
      const tex = textures.chestTextures[cid]?.[chestSpin];
      if (tex && cMat.diffuseTexture !== tex) cMat.diffuseTexture = tex;
    }

    // 1) Enable drops inside camera Z-band, disable any previously-enabled drops that scrolled out of view.
    const cb0 = bucketOf(lastCamZ - dropCullZ - 32);
    const cb1 = Math.min(dropBuckets.length - 1, bucketOf(lastCamZ + dropCullZ + 32));
    for (let b = cb0; b <= cb1; b++) {
      const bucket = dropBuckets[b];
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const d = bucket[i];
        const inView = Math.abs(d.z - lastCamZ) * Math.SQRT1_2 <= dropCullScreen;
        setDropEnabled(d, inView);
      }
    }
    for (const d of enabledDrops) {
      if (Math.abs(d.z - lastCamZ) * Math.SQRT1_2 > dropCullScreen) {
        setDropEnabled(d, false);
      }
    }

    // 2) Check pickup only in the 1–2 Z-buckets overlapping the hero (`O(1)` spatial pickup).
    const hb0 = bucketOf(hero.z - 40);
    const hb1 = Math.min(dropBuckets.length - 1, bucketOf(hero.z + 40));
    for (let b = hb0; b <= hb1; b++) {
      const bucket = dropBuckets[b];
      if (!bucket) continue;
      for (let i = bucket.length - 1; i >= 0; i--) {
        const d = bucket[i];
        const dist = Math.hypot(hero.x - d.x, (hero.z - d.z) * Math.SQRT1_2);
        if (d.kind === "gold") {
          if (dist < 16) {
            callbacks.addGold(d.value);
            sfx.play("coin_pickup");
            destroyDrop(d);
          }
          continue;
        }
        if (time < d.guardUntil || dist >= 18) continue;
        if (d.kind === "item") {
          if (callbacks.addBagItem(d.itemId)) {
            const loot = LOOT[d.itemId];
            sfx.play(loot?.unlockAbility || loot?.grantGrace ? "combine_upgrade" : "equip_gear", 0.72);
            callbacks.updateBagLabel();
            const lootIco = getItemIcon(d.itemId);
            if (lootIco) callbacks.showLootToast(lootIco, loot?.unlockAbility || loot?.grantGrace ? 2.0 : 1.4);
            destroyDrop(d);
          } else if (time >= nextBagFullToastAt) {
            nextBagFullToastAt = time + 4.5;
            callbacks.showToast(STRINGS.run.bagFull(state.bag.length, callbacks.getBagCapacity()), 1.8);
          }
        } else {
          if (callbacks.addBagItem(d.chestId)) {
            sfx.play("coin_pickup", 0.9);
            callbacks.updateBagLabel();
            callbacks.showLootToast(CHESTS[d.chestId].frames[0], 1.5);
            destroyDrop(d);
          } else if (time >= nextBagFullToastAt) {
            nextBagFullToastAt = time + 4.5;
            callbacks.showToast(STRINGS.run.bagFull(state.bag.length, callbacks.getBagCapacity()), 1.8);
          }
        }
      }
    }
  }

  function getGroundItemIds(): string[] {
    const out: string[] = [];
    for (let i = 0; i < allDrops.length; i++) {
      const d = allDrops[i];
      if (d.kind === "item") out.push(d.itemId);
    }
    return out;
  }

  function handleEnemyDeath(b: Actor, t: number, onAwardXp: (xp: number) => void) {
    state.kills++;
    onAwardXp(b.xpReward);
    if (state.priorityTarget === b) state.priorityTarget = null;

    const def = CREATURES[b.kind];
    if (def.combat.deathSfx) sfx.play(def.combat.deathSfx);
    if (def.combat.deathVfx === "feathers") {
      vfx.spawnBurst(b.x, b.z, new Color4(1, 0.98, 0.92, 1), 22, 14, new Color4(0.93, 0.88, 0.76, 1));
    } else if (def.combat.deathSplatterCount > 0) {
      vfx.spawnSplatter(b.x, b.z, def.combat.splatter, def.combat.deathSplatterCount, 1.15);
    }

    const st = getLiveHeroStats(state);
    const baseGold = def.loot.baseGold ? def.loot.baseGold(b.danger) : 0;
    const goldVal = baseGold > 0 ? Math.max(1, Math.round(baseGold * (1 + (st.rareFindMult - 1) * 0.35))) : 0;
    if (goldVal > 0) {
      dropGold(b.x - 9, b.z, goldVal);
    }

    if (b.kind === "human") {
      const worn = Object.entries(b.equipped).filter(([, id]) => Boolean(id)) as [keyof EquippedMap, string][];
      const intactOdds = Math.min(0.55, 0.3 * st.dropRateMult);
      worn.forEach(([slot, id], i) => {
        const angle = (i / Math.max(1, worn.length)) * Math.PI * 2;
        const dropId = Math.random() < intactOdds ? id : rollDestroyedScrapId(id);
        dropItem(dropId, b.x + 10 + Math.cos(angle) * 6, b.z + Math.sin(angle) * 4);
        delete b.equipped[slot];
      });
      if (worn.length) {
        if (b.sheet) void b.sheet.compose(b.equipped);
        else npcSheetPool.refreshIfOwned(b);
      }
    }

    for (const spec of def.loot.characteristic) {
      if (spec.chance === "always") {
        const lo = spec.minQty ?? 1;
        const hi = Math.max(lo, spec.maxQty ?? lo);
        const qty = lo + Math.floor(Math.random() * (hi - lo + 1));
        for (let i = 0; i < qty; i++) {
          dropItem(spec.id, b.x + 6 - i * 5, b.z - 8 + (i % 2) * 4);
        }
      } else if (Math.random() < Math.min(0.95, spec.chance * st.dropRateMult)) {
        dropItem(spec.id, b.x + (spec.offsetX ?? 10), b.z + (spec.offsetZ ?? 2));
      }
    }

    const woodChance = def.loot.woodChance * st.dropRateMult;
    const grassChance = def.loot.grassChance * st.dropRateMult;
    if (woodChance > 0 && Math.random() < Math.min(0.85, woodChance)) {
      dropItem("loot-firewood", b.x - 10, b.z + 4);
    } else if (grassChance > 0 && Math.random() < Math.min(0.85, grassChance)) {
      dropItem("loot-dry-grass", b.x - 10, b.z + 4);
    }

    if (def.loot.bonusFeatherChance > 0 && Math.random() < Math.min(0.6, def.loot.bonusFeatherChance * st.dropRateMult)) {
      const n = 1 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) dropItem("loot-feather", b.x + 4 - i * 6, b.z - 8);
    }

    const discoveryDrop = rollEnemyDiscoveryDrop(
      def.loot.discoveryTier,
      getDiscoveryCtx(state, getGroundItemIds())
    );
    if (discoveryDrop) {
      dropItem(discoveryDrop, b.x + 12, b.z - 6);
    }

    const baseChest = def.loot.chestBaseChance ?? (0.16 + b.danger * 0.08);
    const chestChance = Math.min(0.85, baseChest * st.dropRateMult);
    if (Math.random() < chestChance) {
      const luckDanger = Math.min(1, b.danger + (st.rareFindMult - 1) * 0.25);
      dropChest(rollChestId(luckDanger), b.x, b.z - 12);
    }

    pose(b, "death", t);
  }

  return {
    getHpBarMat: actorFactory.getHpBarMat,
    makeActor,
    disposeActor,
    pose,
    move,
    draw,
    forEachEnemyNearZ,
    tickActiveEnemies,
    spawnGoblinTrader,
    tickGoblinTrader,
    spawnInitialEnemies,
    composeAllHumanSheets,
    respawnDormantEnemy,
    respawnAllEnemies,
    tickCoinHudIcon,
    clearDrops,
    spawnDropsAroundHero,
    spillOverflowToGround,
    findNearestDrop,
    tickDrops,
    handleEnemyDeath,
  };
}

export type SpawnerSystem = ReturnType<typeof createSpawnerSystem>;
