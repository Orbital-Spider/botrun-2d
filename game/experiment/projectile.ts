import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { baseSpecies } from "./data/creatures";
import type { SpawnerSystem } from "./spawner";
import type { Actor, RunState } from "./state";
import { attachWorldFog } from "./weather";
import { V, camera, height, scene } from "./world";

export const MAX_PROJECTILES = 600;

export type ProjectileVisual =
  | "arrow"
  | "arrow_gold"
  | "bolt_pierce"
  | "arrow_enemy"
  | "venom"
  | "orb_fire"
  | "orb_frost"
  | "orb_void";

export type ProjectileTeam = "hero" | "enemy" | 0 | 1;

export interface SpawnProjectileOpts {
  visual: ProjectileVisual;
  /** Projectile allegiance: `"hero"` / `0` hits enemies; `"enemy"` / `1` hits the Bot. Defaults to `"hero"`. */
  team?: ProjectileTeam;
  x: number;
  /** World elevation; defaults to `height(x, z) + 17`. */
  y?: number;
  z: number;
  /** Explicit world-space velocity (units/s). If omitted, computed from `targetX/targetZ` or `homingTarget` at `speed`. */
  vx?: number;
  vy?: number;
  vz?: number;
  /** Optional aim point used when `vx`/`vz` are omitted. */
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  /** Screen-projected flight speed (art px/s). Defaults to the visual preset speed (`~320..560`). */
  speed?: number;
  /** Time-to-live in seconds before auto-despawn (default from visual preset, `~1.8s`). */
  ttl?: number;
  /** Optional max 2D screen-projected travel distance (`distTo` metric) before auto-despawn (`0` = unlimited). */
  maxRange?: number;
  /** Collision radius in screen-projected px (`distTo` metric). Defaults to visual preset (`~5..8`). */
  radius?: number;
  /** Quad length along screen flight direction in art px. Defaults to visual preset. */
  length?: number;
  /** Quad thickness perpendicular to screen flight direction in art px. Defaults to visual preset. */
  thickness?: number;
  /** Per-quad RGB vertex color multiplier (defaults to `1, 1, 1`). */
  tintR?: number;
  tintG?: number;
  tintB?: number;
  /** Extra enemies to pierce (`0` = single hit & despawn; `> 0` = decrements per unique enemy hit). */
  pierce?: number;
  /** Damage payload forwarded to `onHeroProjectileHit` / `onEnemyProjectileHit`. */
  damage?: number;
  /** Flat arrow bonus damage payload (e.g. `+2..+13` from `0★–3★` / Masterwork arrows). */
  arrowBonus?: number;
  /** Metadata flags forwarded to hit callbacks without per-spawn object allocation. */
  empowered?: boolean;
  isCrit?: boolean;
  isSpecial?: boolean;
  isStressWave?: boolean;
  /** Optional single-target homing actor (e.g. hero's single-target Bow `Shot`). */
  homingTarget?: Actor | null;
  /** Exponential homing steer rate (`1/s`, default `22`). */
  homingTurnRate?: number;
  /** Optional attacker reference forwarded to `onEnemyProjectileHit`. */
  attacker?: Actor | null;
}

export interface HeroProjectileHitInfo {
  slot: number;
  visual: ProjectileVisual;
  target: Actor;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  arrowBonus: number;
  pierceRemaining: number;
  /** `0` on first enemy hit by this projectile, `1` on second enemy hit, etc. */
  hitIndex: number;
  empowered: boolean;
  isCrit: boolean;
  isSpecial: boolean;
  isStressWave: boolean;
}

export interface EnemyProjectileHitInfo {
  slot: number;
  visual: ProjectileVisual;
  hero: Actor;
  attacker: Actor | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  isStressWave: boolean;
}

export interface ProjectileCallbacks {
  onHeroProjectileHit?: (info: HeroProjectileHitInfo) => void;
  onEnemyProjectileHit?: (info: EnemyProjectileHitInfo) => void;
}

export interface CreateProjectileSystemOpts extends ProjectileCallbacks {
  state: RunState;
  spawner: Pick<SpawnerSystem, "forEachEnemyNearZ">;
}

const ATLAS_W = 128;
const ATLAS_H = 64;
const SLOPE = Math.SQRT1_2;

interface VisualSpec {
  readonly id: ProjectileVisual;
  readonly index: number;
  readonly u0: number;
  readonly u1: number;
  readonly vBot: number;
  readonly vTop: number;
  readonly defaultLen: number;
  readonly defaultThick: number;
  readonly defaultRadius: number;
  readonly defaultSpeed: number;
  readonly defaultTtl: number;
}

function makeVisualSpec(
  id: ProjectileVisual,
  index: number,
  cellCol: number,
  cellRow: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  defaultLen: number,
  defaultThick: number,
  defaultRadius: number,
  defaultSpeed: number,
  defaultTtl: number
): VisualSpec {
  const ox = cellCol * 32;
  const oy = cellRow * 32;
  return {
    id,
    index,
    u0: (ox + x0) / ATLAS_W,
    u1: (ox + x1) / ATLAS_W,
    vTop: 1 - (oy + y0) / ATLAS_H,
    vBot: 1 - (oy + y1) / ATLAS_H,
    defaultLen,
    defaultThick,
    defaultRadius,
    defaultSpeed,
    defaultTtl,
  };
}

const VISUAL_LIST: readonly VisualSpec[] = [
  makeVisualSpec("arrow", 0, 0, 0, 3, 29, 10, 22, 22, 9, 5.5, 440, 1.6),
  makeVisualSpec("arrow_gold", 1, 1, 0, 2, 30, 9, 23, 24, 10, 6.5, 470, 1.7),
  makeVisualSpec("bolt_pierce", 2, 2, 0, 1, 31, 9, 23, 29, 10.5, 8.0, 560, 1.5),
  makeVisualSpec("arrow_enemy", 3, 3, 0, 3, 29, 10, 22, 22, 9, 5.0, 320, 2.2),
  makeVisualSpec("venom", 4, 0, 1, 3, 29, 9, 23, 19, 11, 6.0, 275, 2.4),
  makeVisualSpec("orb_fire", 5, 1, 1, 3, 29, 9, 23, 20, 11.5, 6.5, 310, 2.3),
  makeVisualSpec("orb_frost", 6, 2, 1, 3, 29, 9, 23, 20, 11, 6.5, 300, 2.3),
  makeVisualSpec("orb_void", 7, 3, 1, 3, 29, 9, 23, 19, 11.5, 6.5, 285, 2.5),
];

const VISUAL_BY_NAME: Record<ProjectileVisual, VisualSpec> = {
  arrow: VISUAL_LIST[0],
  arrow_gold: VISUAL_LIST[1],
  bolt_pierce: VISUAL_LIST[2],
  arrow_enemy: VISUAL_LIST[3],
  venom: VISUAL_LIST[4],
  orb_fire: VISUAL_LIST[5],
  orb_frost: VISUAL_LIST[6],
  orb_void: VISUAL_LIST[7],
};

const HERO_STRESS_VISUALS: readonly ProjectileVisual[] = [
  "arrow",
  "arrow_gold",
  "bolt_pierce",
  "orb_fire",
  "orb_frost",
];

const ENEMY_STRESS_VISUALS: readonly ProjectileVisual[] = [
  "arrow_enemy",
  "venom",
  "orb_fire",
  "orb_frost",
  "orb_void",
];

/** Paint all 8 crisp pixel-art projectile cells (+X right heading) onto the shared 128×64 DynamicTexture. */
function paintProjectileAtlas(tex: DynamicTexture): void {
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);

  const px = (ox: number, oy: number, x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + x, oy + y, w, h);
  };

  // --- Cell (0, 0): "arrow" — warm oak shaft, dark steel bodkin tip (+X), pale cream fletching ---
  {
    const ox = 0;
    const oy = 0;
    // Fletching & shaft dark umber outline
    px(ox, oy, 4, 11, 5, 1, "#1c140f");
    px(ox, oy, 5, 12, 5, 1, "#1c140f");
    px(ox, oy, 7, 13, 4, 1, "#1c140f");
    px(ox, oy, 4, 20, 5, 1, "#1c140f");
    px(ox, oy, 5, 19, 5, 1, "#1c140f");
    px(ox, oy, 7, 18, 4, 1, "#1c140f");
    px(ox, oy, 3, 14, 2, 4, "#1c140f");
    px(ox, oy, 10, 14, 10, 1, "#1c140f");
    px(ox, oy, 10, 17, 10, 1, "#1c140f");
    // Pale cream split feather vanes
    px(ox, oy, 5, 12, 4, 1, "#f7f0de");
    px(ox, oy, 6, 13, 4, 1, "#dfd1b4");
    px(ox, oy, 8, 14, 2, 1, "#b8a480");
    px(ox, oy, 8, 17, 2, 1, "#b8a480");
    px(ox, oy, 6, 18, 4, 1, "#dfd1b4");
    px(ox, oy, 5, 19, 4, 1, "#f2e8cf");
    // Nock, sinew binding & warm oak shaft
    px(ox, oy, 4, 15, 1, 2, "#e8dcc2");
    px(ox, oy, 5, 15, 15, 1, "#cf9455");
    px(ox, oy, 5, 16, 15, 1, "#9c6633");
    px(ox, oy, 10, 15, 1, 2, "#7d2f22");
    // Dark steel bodkin head + tip glint
    px(ox, oy, 20, 13, 2, 6, "#12161c");
    px(ox, oy, 21, 12, 3, 8, "#12161c");
    px(ox, oy, 24, 13, 2, 6, "#12161c");
    px(ox, oy, 26, 14, 3, 4, "#12161c");
    px(ox, oy, 20, 14, 1, 4, "#3a424f");
    px(ox, oy, 21, 13, 3, 1, "#8d9db3");
    px(ox, oy, 21, 14, 4, 1, "#a7b7cc");
    px(ox, oy, 21, 15, 5, 1, "#d2dfee");
    px(ox, oy, 21, 16, 5, 1, "#556173");
    px(ox, oy, 21, 17, 3, 1, "#39424f");
    px(ox, oy, 21, 18, 2, 1, "#2a313b");
    px(ox, oy, 26, 15, 2, 1, "#f0f6fc");
    px(ox, oy, 26, 16, 1, 1, "#7b8ba1");
  }

  // --- Cell (1, 0): "arrow_gold" — empowered Gold-Shot / Masterwork golden arrow ---
  {
    const ox = 32;
    const oy = 0;
    // Deep burnished bronze silhouette
    px(ox, oy, 3, 10, 6, 1, "#361e04");
    px(ox, oy, 4, 11, 6, 1, "#361e04");
    px(ox, oy, 3, 21, 6, 1, "#361e04");
    px(ox, oy, 4, 20, 6, 1, "#361e04");
    px(ox, oy, 2, 14, 2, 4, "#361e04");
    px(ox, oy, 9, 13, 11, 1, "#361e04");
    px(ox, oy, 9, 18, 11, 1, "#361e04");
    // Sunlit gold-ivory fletching
    px(ox, oy, 4, 11, 4, 1, "#fffbe3");
    px(ox, oy, 5, 12, 5, 1, "#ffe066");
    px(ox, oy, 7, 13, 3, 1, "#e09b19");
    px(ox, oy, 7, 18, 3, 1, "#e09b19");
    px(ox, oy, 5, 19, 5, 1, "#ffe066");
    px(ox, oy, 4, 20, 4, 1, "#fff6c7");
    // Radiant gold-core shaft
    px(ox, oy, 9, 14, 11, 1, "#e89615");
    px(ox, oy, 9, 17, 11, 1, "#d17f0d");
    px(ox, oy, 3, 15, 18, 1, "#fffdf0");
    px(ox, oy, 3, 16, 18, 1, "#ffd23f");
    // White-gold broadhead
    px(ox, oy, 20, 11, 3, 10, "#361e04");
    px(ox, oy, 23, 12, 2, 8, "#361e04");
    px(ox, oy, 25, 13, 2, 6, "#361e04");
    px(ox, oy, 27, 14, 3, 4, "#361e04");
    px(ox, oy, 20, 12, 2, 1, "#ffe678");
    px(ox, oy, 21, 13, 3, 1, "#fff3ad");
    px(ox, oy, 21, 14, 5, 1, "#ffe46b");
    px(ox, oy, 20, 15, 8, 1, "#ffffff");
    px(ox, oy, 20, 16, 7, 1, "#ffe875");
    px(ox, oy, 21, 17, 5, 1, "#f0a81f");
    px(ox, oy, 21, 18, 3, 1, "#d48511");
    px(ox, oy, 20, 19, 2, 1, "#b86b09");
    px(ox, oy, 28, 15, 1, 2, "#ffffff");
  }

  // --- Cell (2, 0): "bolt_pierce" — sleek elongated wind/golden piercing lance ---
  {
    const ox = 64;
    const oy = 0;
    // Twin swept wind-shear wake streaks
    px(ox, oy, 2, 11, 8, 1, "#7ae7ff");
    px(ox, oy, 4, 12, 9, 1, "#d9fbff");
    px(ox, oy, 4, 19, 9, 1, "#d9fbff");
    px(ox, oy, 2, 20, 8, 1, "#7ae7ff");
    // High-contrast silhouette around elongated lance core
    px(ox, oy, 5, 13, 14, 1, "#261805");
    px(ox, oy, 5, 18, 14, 1, "#261805");
    px(ox, oy, 18, 11, 5, 10, "#261805");
    px(ox, oy, 23, 12, 3, 8, "#261805");
    px(ox, oy, 26, 13, 2, 6, "#261805");
    px(ox, oy, 28, 14, 3, 4, "#261805");
    // Golden-cyan aerodynamic fins & blazing white-gold needle core
    px(ox, oy, 19, 12, 3, 1, "#b8f5ff");
    px(ox, oy, 19, 19, 3, 1, "#78dcf2");
    px(ox, oy, 6, 14, 20, 1, "#ffd954");
    px(ox, oy, 6, 17, 20, 1, "#eab023");
    px(ox, oy, 20, 13, 4, 1, "#fff3a6");
    px(ox, oy, 20, 18, 4, 1, "#f2b629");
    px(ox, oy, 4, 15, 25, 2, "#ffffff");
    px(ox, oy, 29, 15, 1, 2, "#e8fcff");
  }

  // --- Cell (3, 0): "arrow_enemy" — dark iron arrow with vivid crimson-red fletching ---
  {
    const ox = 96;
    const oy = 0;
    // Dark outline
    px(ox, oy, 4, 11, 5, 1, "#1a0608");
    px(ox, oy, 5, 12, 5, 1, "#1a0608");
    px(ox, oy, 7, 13, 4, 1, "#1a0608");
    px(ox, oy, 4, 20, 5, 1, "#1a0608");
    px(ox, oy, 5, 19, 5, 1, "#1a0608");
    px(ox, oy, 7, 18, 4, 1, "#1a0608");
    px(ox, oy, 3, 14, 2, 4, "#1a0608");
    px(ox, oy, 10, 14, 10, 1, "#140f0d");
    px(ox, oy, 10, 17, 10, 1, "#140f0d");
    // Crimson-scarlet fletching
    px(ox, oy, 5, 12, 4, 1, "#ff4d4d");
    px(ox, oy, 6, 13, 4, 1, "#d41c25");
    px(ox, oy, 8, 14, 2, 1, "#870e15");
    px(ox, oy, 8, 17, 2, 1, "#870e15");
    px(ox, oy, 6, 18, 4, 1, "#d41c25");
    px(ox, oy, 5, 19, 4, 1, "#ff4d4d");
    // Dark ironwood shaft + blood-red collar
    px(ox, oy, 4, 15, 15, 1, "#614e45");
    px(ox, oy, 4, 16, 15, 1, "#382c27");
    px(ox, oy, 19, 15, 1, 2, "#c91e27");
    // Wicked barbed dark-iron broadhead
    px(ox, oy, 20, 12, 3, 8, "#101317");
    px(ox, oy, 23, 13, 2, 6, "#101317");
    px(ox, oy, 25, 14, 4, 4, "#101317");
    px(ox, oy, 20, 13, 2, 1, "#6e7787");
    px(ox, oy, 21, 14, 4, 1, "#8590a3");
    px(ox, oy, 20, 15, 6, 1, "#a8b4c7");
    px(ox, oy, 20, 16, 6, 1, "#464d59");
    px(ox, oy, 21, 17, 3, 1, "#30353d");
    px(ox, oy, 20, 18, 2, 1, "#262a30");
    px(ox, oy, 26, 15, 2, 1, "#d0dae8");
    px(ox, oy, 26, 16, 1, 1, "#5c6575");
  }

  // --- Cell (0, 1): "venom" — acid-green slime/spitter glob with trailing droplets ---
  {
    const ox = 0;
    const oy = 32;
    // Trailing small droplet
    px(ox, oy, 4, 14, 3, 4, "#0c2109");
    px(ox, oy, 5, 15, 1, 2, "#76e838");
    // Mid droplet
    px(ox, oy, 8, 13, 4, 6, "#0c2109");
    px(ox, oy, 9, 14, 2, 4, "#4ec423");
    px(ox, oy, 10, 15, 1, 2, "#c6ff52");
    // Main bulbous acid glob outline
    px(ox, oy, 15, 10, 9, 12, "#0c2109");
    px(ox, oy, 13, 12, 13, 8, "#0c2109");
    px(ox, oy, 14, 11, 11, 10, "#0c2109");
    px(ox, oy, 25, 13, 3, 6, "#0c2109");
    // Acid-emerald to glowing chartreuse fill + wet specular highlight
    px(ox, oy, 15, 11, 9, 10, "#2aa324");
    px(ox, oy, 14, 12, 11, 8, "#3dbf28");
    px(ox, oy, 15, 12, 10, 7, "#76e838");
    px(ox, oy, 25, 14, 2, 4, "#76e838");
    px(ox, oy, 18, 13, 7, 5, "#c6ff52");
    px(ox, oy, 21, 12, 3, 2, "#f4ffd9");
  }

  // --- Cell (1, 1): "orb_fire" — warm ember-orange arcane fire bolt ---
  {
    const ox = 32;
    const oy = 32;
    // Soot/charred-ruby comet outline
    px(ox, oy, 4, 14, 4, 4, "#2b0903");
    px(ox, oy, 7, 12, 6, 8, "#2b0903");
    px(ox, oy, 12, 11, 13, 10, "#2b0903");
    px(ox, oy, 15, 10, 9, 12, "#2b0903");
    px(ox, oy, 24, 12, 3, 8, "#2b0903");
    px(ox, oy, 26, 14, 2, 4, "#2b0903");
    // Flickering ruby-ember tail
    px(ox, oy, 5, 15, 4, 2, "#a61f0c");
    px(ox, oy, 8, 13, 6, 6, "#d93b0e");
    px(ox, oy, 10, 14, 5, 4, "#ff6f17");
    // Blazing flame-orange head & white-hot core
    px(ox, oy, 14, 11, 10, 10, "#e34710");
    px(ox, oy, 15, 12, 10, 8, "#ff7e1c");
    px(ox, oy, 25, 14, 2, 4, "#ff9a2e");
    px(ox, oy, 17, 13, 8, 6, "#ffd147");
    px(ox, oy, 20, 14, 5, 4, "#fffbe0");
  }

  // --- Cell (2, 1): "orb_frost" — icy cyan-blue crystalline shard/orb ---
  {
    const ox = 64;
    const oy = 32;
    // Trailing frost sparkle
    px(ox, oy, 4, 14, 4, 4, "#081c33");
    px(ox, oy, 5, 15, 2, 2, "#99f0ff");
    // Faceted hexagonal ice-lance outline
    px(ox, oy, 9, 13, 4, 6, "#081c33");
    px(ox, oy, 12, 11, 11, 10, "#081c33");
    px(ox, oy, 15, 10, 7, 12, "#081c33");
    px(ox, oy, 23, 12, 3, 8, "#081c33");
    px(ox, oy, 25, 13, 2, 6, "#081c33");
    px(ox, oy, 27, 14, 2, 4, "#081c33");
    // Glacier blue & bright cyan crystal facets
    px(ox, oy, 10, 14, 15, 4, "#1b76bd");
    px(ox, oy, 13, 16, 11, 4, "#1866a6");
    px(ox, oy, 15, 11, 7, 5, "#59d8ff");
    px(ox, oy, 13, 12, 11, 4, "#4acbff");
    px(ox, oy, 15, 13, 10, 3, "#c4f6ff");
    px(ox, oy, 18, 14, 9, 2, "#ffffff");
    px(ox, oy, 27, 15, 1, 2, "#e3fbff");
  }

  // --- Cell (3, 1): "orb_void" — violet-magenta dark arcane orb ---
  {
    const ox = 96;
    const oy = 32;
    // Shadow-violet wisps & obsidian outline
    px(ox, oy, 4, 14, 5, 4, "#11041f");
    px(ox, oy, 8, 12, 6, 8, "#11041f");
    px(ox, oy, 14, 10, 10, 12, "#11041f");
    px(ox, oy, 13, 11, 13, 10, "#11041f");
    px(ox, oy, 25, 13, 3, 6, "#11041f");
    // Trailing dark-magenta wisps
    px(ox, oy, 5, 15, 4, 2, "#651fa3");
    px(ox, oy, 9, 13, 5, 6, "#8c28c4");
    px(ox, oy, 11, 14, 4, 4, "#c93ee8");
    // Electric magenta corona around dark abyssal void center
    px(ox, oy, 14, 11, 11, 10, "#7f22bd");
    px(ox, oy, 15, 12, 10, 8, "#e048f5");
    px(ox, oy, 25, 14, 2, 4, "#e048f5");
    px(ox, oy, 16, 13, 8, 6, "#ff99ff");
    px(ox, oy, 18, 14, 5, 4, "#1b0633");
    px(ox, oy, 21, 13, 2, 2, "#fff2ff");
  }

  tex.update(true);
}

const FLAG_EMPOWERED = 1;
const FLAG_CRIT = 2;
const FLAG_SPECIAL = 4;
const FLAG_STRESS = 8;
const FLAG_HOMING = 16;

const MAX_PIERCE_HISTORY = 16;
const MAX_STEP_HITS = 16;

const GRID_CELL_X = 64;
const GRID_CELL_Z = 64;
const GRID_COLS = 23; // 23 * 64 = 1472 px across X (covers 0..1280 2x-wide chunk with generous margin)
const PROJ_WORLD_MIN_X = -160;
const PROJ_WORLD_MAX_X = 1440;
const GRID_ROWS = 64; // 64 * 64 = 4096 Z units centered around state.lastCamZ (±2048)
const GRID_TOTAL_CELLS = GRID_COLS * GRID_ROWS;
const GRID_SCAN_RADIUS_Z = 2000;
const HERO_HIT_BODY_RADIUS = 11;

function bodyRadiusOf(en: Actor): number {
  const k = baseSpecies(en.kind);
  if (k === "bear" || k === "cow") return 15;
  if (k === "boar" || k === "pig") return 12.5;
  if (k === "chicken") return 8.5;
  return 11;
}

/**
 * Zero-GC 600-slot Structure-of-Arrays `ProjectileSystem` rendered in 1 camera-parallel `SpriteBatch` draw call
 * with `O(1)` 2D spatial cell segment-sweep collision for hero & enemy projectiles.
 */
export function createProjectileSystem(opts: CreateProjectileSystemOpts) {
  const { state, spawner } = opts;
  let onHeroProjectileHit = opts.onHeroProjectileHit;
  let onEnemyProjectileHit = opts.onEnemyProjectileHit;

  // --- 1. Shared 128×64 Procedural Pixel-Art Projectile Atlas ---
  const projAtlas = new DynamicTexture(
    "ProjectileAtlas",
    { width: ATLAS_W, height: ATLAS_H },
    scene,
    false,
    Texture.NEAREST_SAMPLINGMODE
  );
  projAtlas.hasAlpha = true;
  projAtlas.anisotropicFilteringLevel = 1;
  projAtlas.wrapU = Texture.CLAMP_ADDRESSMODE;
  projAtlas.wrapV = Texture.CLAMP_ADDRESSMODE;
  paintProjectileAtlas(projAtlas);

  // --- 2. 1-Draw-Call Camera-Parallel SpriteBatch Mesh ---
  const positions = new Float32Array(MAX_PROJECTILES * 12);
  const normals = new Float32Array(MAX_PROJECTILES * 12);
  const uvs = new Float32Array(MAX_PROJECTILES * 8);
  const colors = new Float32Array(MAX_PROJECTILES * 16);
  const indices = new Uint16Array(MAX_PROJECTILES * 6);

  for (let q = 0; q < MAX_PROJECTILES; q++) {
    const ni = q * 12;
    for (let v = 0; v < 4; v++) {
      normals[ni + v * 3] = 0;
      normals[ni + v * 3 + 1] = 1;
      normals[ni + v * 3 + 2] = 0;
    }
    const ci = q * 16;
    for (let c = 0; c < 16; c++) colors[ci + c] = 1;
    const ii = q * 6;
    const vb = q * 4;
    indices[ii] = vb;
    indices[ii + 1] = vb + 1;
    indices[ii + 2] = vb + 2;
    indices[ii + 3] = vb;
    indices[ii + 4] = vb + 2;
    indices[ii + 5] = vb + 3;
  }

  const mat = new StandardMaterial("ProjectileBatchMat", scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.White();
  mat.diffuseTexture = projAtlas;
  mat.diffuseTexture.hasAlpha = true;
  mat.alphaCutOff = 0.38;
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  attachWorldFog(mat);

  const mesh = new Mesh("ProjectileBatch", scene);
  {
    const vd = new VertexData();
    vd.positions = positions;
    vd.normals = normals;
    vd.uvs = uvs;
    vd.colors = colors;
    vd.indices = indices;
    vd.applyToMesh(mesh, true);
  }
  mesh.material = mat;
  mesh.useVertexColors = true;
  // CRITICAL: keeps StandardMaterial in opaque ALPHATEST cutout mode with depth-testing and zero black-box alpha-blend artifacts.
  mesh.hasVertexAlpha = false;
  mesh.isPickable = false;
  mesh.receiveShadows = false;

  const boundsMin = new V(0, 0, 0);
  const boundsMax = new V(1280, 64, 1024);
  const batchBounds = new BoundingInfo(boundsMin, boundsMax);
  mesh.setBoundingInfo(batchBounds);
  mesh.subMeshes[0].setBoundingInfo(batchBounds);
  mesh.subMeshes[0].verticesCount = 0;
  mesh.subMeshes[0].indexCount = 0;
  mesh.setEnabled(false);

  // --- 3. Zero-GC Structure-of-Arrays Pool ---
  const activeSlots = new Int16Array(MAX_PROJECTILES);
  const freeSlots = new Int16Array(MAX_PROJECTILES);
  const slotActivePos = new Int16Array(MAX_PROJECTILES);
  let activeCount = 0;
  let freeCount = MAX_PROJECTILES;
  for (let i = 0; i < MAX_PROJECTILES; i++) {
    freeSlots[i] = MAX_PROJECTILES - 1 - i;
    slotActivePos[i] = -1;
  }

  const slotAlive = new Uint8Array(MAX_PROJECTILES);
  const slotVisual = new Uint8Array(MAX_PROJECTILES);
  const slotTeam = new Uint8Array(MAX_PROJECTILES);
  const slotFlags = new Uint8Array(MAX_PROJECTILES);
  const posX = new Float32Array(MAX_PROJECTILES);
  const posY = new Float32Array(MAX_PROJECTILES);
  const posZ = new Float32Array(MAX_PROJECTILES);
  const velX = new Float32Array(MAX_PROJECTILES);
  const velY = new Float32Array(MAX_PROJECTILES);
  const velZ = new Float32Array(MAX_PROJECTILES);
  const slotSpeed = new Float32Array(MAX_PROJECTILES);
  const slotAng = new Float32Array(MAX_PROJECTILES);
  const slotTtl = new Float32Array(MAX_PROJECTILES);
  const slotTraveled = new Float32Array(MAX_PROJECTILES);
  const slotMaxRange = new Float32Array(MAX_PROJECTILES);
  const slotRadius = new Float32Array(MAX_PROJECTILES);
  const slotLen = new Float32Array(MAX_PROJECTILES);
  const slotThick = new Float32Array(MAX_PROJECTILES);
  const slotTintR = new Float32Array(MAX_PROJECTILES);
  const slotTintG = new Float32Array(MAX_PROJECTILES);
  const slotTintB = new Float32Array(MAX_PROJECTILES);
  const slotPierce = new Int16Array(MAX_PROJECTILES);
  const slotDamage = new Float32Array(MAX_PROJECTILES);
  const slotArrowBonus = new Float32Array(MAX_PROJECTILES);
  const slotHomingRate = new Float32Array(MAX_PROJECTILES);
  const slotSpawnSeq = new Uint32Array(MAX_PROJECTILES);
  const slotBornTick = new Uint32Array(MAX_PROJECTILES);
  const slotHitCount = new Uint16Array(MAX_PROJECTILES);

  const homingTargets: (Actor | null)[] = new Array<Actor | null>(MAX_PROJECTILES).fill(null);
  const attackerRefs: (Actor | null)[] = new Array<Actor | null>(MAX_PROJECTILES).fill(null);

  // Per-slot ring table of already-pierced enemies so piercing bolts never strike the same enemy twice.
  const hitHistory: (Actor | null)[] = new Array<Actor | null>(MAX_PROJECTILES * MAX_PIERCE_HISTORY).fill(null);
  const hitHistoryCount = new Uint8Array(MAX_PROJECTILES);
  const hitHistoryWrite = new Uint8Array(MAX_PROJECTILES);

  let spawnCounter = 0;
  let currentTickId = 0;
  let clearEpoch = 0;
  let lastDrawnCount = 0;
  let spiralWavePhase = 0;

  // Pre-allocated zero-GC hit event payloads mutated in-place right before callbacks.
  const heroHitEvent: HeroProjectileHitInfo = {
    slot: 0,
    visual: "arrow",
    target: state.hero,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    damage: 0,
    arrowBonus: 0,
    pierceRemaining: 0,
    hitIndex: 0,
    empowered: false,
    isCrit: false,
    isSpecial: false,
    isStressWave: false,
  };

  const enemyHitEvent: EnemyProjectileHitInfo = {
    slot: 0,
    visual: "arrow_enemy",
    hero: state.hero,
    attacker: null,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    damage: 0,
    isStressWave: false,
  };

  // --- 4. Zero-GC 2D Spatial Cell Grid (`11 × 64` of `64×64` cells around `state.lastCamZ`) ---
  const cellHead = new Int16Array(GRID_TOTAL_CELLS);
  cellHead.fill(-1);
  let gridEnemyCap = 512;
  let enemyList: (Actor | null)[] = new Array<Actor | null>(gridEnemyCap).fill(null);
  let enemyNext = new Int16Array(gridEnemyCap);
  let enemyBodyRad = new Float32Array(gridEnemyCap);
  let gridEnemyCount = 0;
  let gridOriginZ = 0;

  // Scratch buffers for ordering piercing multi-hits along a single frame's swept segment.
  const candEnemyIdx = new Int16Array(MAX_STEP_HITS);
  const candT = new Float32Array(MAX_STEP_HITS);
  const candDistSq = new Float32Array(MAX_STEP_HITS);

  function growGridEnemyCap(): void {
    const nextCap = gridEnemyCap * 2;
    const nextList = new Array<Actor | null>(nextCap).fill(null);
    for (let i = 0; i < gridEnemyCount; i++) nextList[i] = enemyList[i];
    const nextLinks = new Int16Array(nextCap);
    nextLinks.set(enemyNext);
    const nextRad = new Float32Array(nextCap);
    nextRad.set(enemyBodyRad);
    gridEnemyCap = nextCap;
    enemyList = nextList;
    enemyNext = nextLinks;
    enemyBodyRad = nextRad;
  }

  const populateGridEnemy = (en: Actor): void => {
    if (en.hp <= 0 || en.friendly) return;
    const row = Math.floor((en.z - gridOriginZ) / GRID_CELL_Z);
    if (row < 0 || row >= GRID_ROWS) return;
    let col = Math.floor(en.x / GRID_CELL_X);
    if (col < 0) col = 0;
    else if (col >= GRID_COLS) col = GRID_COLS - 1;

    if (gridEnemyCount >= gridEnemyCap) growGridEnemyCap();
    const idx = gridEnemyCount++;
    const cell = row * GRID_COLS + col;
    enemyList[idx] = en;
    enemyBodyRad[idx] = bodyRadiusOf(en);
    enemyNext[idx] = cellHead[cell];
    cellHead[cell] = idx;
  };

  function buildSpatialGrid(centerZ: number): void {
    cellHead.fill(-1);
    for (let i = 0; i < gridEnemyCount; i++) enemyList[i] = null;
    gridEnemyCount = 0;
    gridOriginZ = centerZ - (GRID_ROWS * GRID_CELL_Z) * 0.5;
    spawner.forEachEnemyNearZ(centerZ, GRID_SCAN_RADIUS_Z, populateGridEnemy);
  }

  function clearSpatialGridRefs(): void {
    for (let i = 0; i < gridEnemyCount; i++) enemyList[i] = null;
    gridEnemyCount = 0;
  }

  function clearSlotHitHistory(slot: number): void {
    const n = hitHistoryCount[slot];
    if (n > 0) {
      const base = slot * MAX_PIERCE_HISTORY;
      for (let i = 0; i < n; i++) hitHistory[base + i] = null;
      hitHistoryCount[slot] = 0;
    }
    hitHistoryWrite[slot] = 0;
    slotHitCount[slot] = 0;
  }

  function hasSlotHitEnemy(slot: number, en: Actor): boolean {
    const n = hitHistoryCount[slot];
    if (n === 0) return false;
    const base = slot * MAX_PIERCE_HISTORY;
    for (let i = 0; i < n; i++) {
      if (hitHistory[base + i] === en) return true;
    }
    return false;
  }

  function recordSlotHitEnemy(slot: number, en: Actor): void {
    const base = slot * MAX_PIERCE_HISTORY;
    const w = hitHistoryWrite[slot];
    hitHistory[base + w] = en;
    hitHistoryWrite[slot] = (w + 1) & (MAX_PIERCE_HISTORY - 1);
    if (hitHistoryCount[slot] < MAX_PIERCE_HISTORY) {
      hitHistoryCount[slot]++;
    }
  }

  function releaseActiveAt(activeIdx: number): void {
    const slot = activeSlots[activeIdx];
    slotAlive[slot] = 0;
    slotActivePos[slot] = -1;
    homingTargets[slot] = null;
    attackerRefs[slot] = null;
    clearSlotHitHistory(slot);

    const lastIdx = activeCount - 1;
    if (activeIdx !== lastIdx) {
      const movedSlot = activeSlots[lastIdx];
      activeSlots[activeIdx] = movedSlot;
      slotActivePos[movedSlot] = activeIdx;
    }
    activeCount = lastIdx;
    freeSlots[freeCount++] = slot;
  }

  /**
   * When all 600 slots are occupied, recycle the oldest stress-wave / non-hero projectile
   * (or oldest projectile overall when firing a non-stress gameplay shot) so hero shots never drop.
   */
  function findRecyclableSlot(incomingTeam: number, incomingIsStress: boolean): number {
    let bestEnemyStress = -1;
    let bestEnemyStressSeq = 0xffffffff;
    let bestAnyStress = -1;
    let bestAnyStressSeq = 0xffffffff;
    let bestEnemy = -1;
    let bestEnemySeq = 0xffffffff;
    let bestAny = -1;
    let bestAnySeq = 0xffffffff;

    for (let i = 0; i < activeCount; i++) {
      const s = activeSlots[i];
      const seq = slotSpawnSeq[s];
      const isStress = (slotFlags[s] & FLAG_STRESS) !== 0;
      const isEnemy = slotTeam[s] === 1;
      if (isStress && isEnemy && seq < bestEnemyStressSeq) {
        bestEnemyStressSeq = seq;
        bestEnemyStress = s;
      }
      if (isStress && seq < bestAnyStressSeq) {
        bestAnyStressSeq = seq;
        bestAnyStress = s;
      }
      if (isEnemy && seq < bestEnemySeq) {
        bestEnemySeq = seq;
        bestEnemy = s;
      }
      if (seq < bestAnySeq) {
        bestAnySeq = seq;
        bestAny = s;
      }
    }

    if (bestEnemyStress >= 0) return bestEnemyStress;
    if (bestAnyStress >= 0) return bestAnyStress;
    if (bestEnemy >= 0) return bestEnemy;
    if (!incomingIsStress && incomingTeam === 0 && bestAny >= 0) return bestAny;
    return -1;
  }

  function spawn(p: SpawnProjectileOpts): number {
    const spec = VISUAL_BY_NAME[p.visual] ?? VISUAL_LIST[0];
    const teamNum = p.team === "enemy" || p.team === 1 ? 1 : 0;
    const isStress = Boolean(p.isStressWave);

    let slot: number;
    if (freeCount > 0) {
      slot = freeSlots[--freeCount];
      const aIdx = activeCount++;
      activeSlots[aIdx] = slot;
      slotActivePos[slot] = aIdx;
    } else {
      slot = findRecyclableSlot(teamNum, isStress);
      if (slot < 0) return -1;
      // Reuse slot in-place inside activeSlots without changing activeCount.
      homingTargets[slot] = null;
      attackerRefs[slot] = null;
      clearSlotHitHistory(slot);
    }

    const x = p.x;
    const z = p.z;
    const y = p.y ?? height(x, z) + 17;

    let vx = p.vx;
    let vy = p.vy;
    let vz = p.vz;
    let spd = p.speed ?? spec.defaultSpeed;

    if (vx === undefined || vz === undefined) {
      const hTgt = p.homingTarget;
      const tx = p.targetX ?? (hTgt ? hTgt.x : x);
      const tz = p.targetZ ?? (hTgt ? hTgt.z : z + 10);
      const ty = p.targetY ?? (hTgt ? height(tx, tz) + 16 : height(tx, tz) + 16);
      const dx = tx - x;
      const dy = ty - y;
      const dz = tz - z;
      const sDist = Math.hypot(dx, dz * SLOPE, dy * SLOPE);
      if (sDist > 1e-4) {
        const inv = spd / sDist;
        vx = dx * inv;
        vy = (vy !== undefined ? vy : dy * inv);
        vz = dz * inv;
      } else {
        vx = 0;
        vy = vy ?? 0;
        vz = spd / SLOPE;
      }
    } else {
      vy = vy ?? 0;
      const computedSpd = Math.hypot(vx, vz * SLOPE, vy * SLOPE);
      if (p.speed === undefined && computedSpd > 1e-3) {
        spd = computedSpd;
      }
    }

    const svx = vx;
    const svy = (vz + vy) * SLOPE;
    const ang = svx * svx + svy * svy > 1e-6 ? Math.atan2(svy, svx) : Math.PI * 0.5;

    let flags = 0;
    if (p.empowered) flags |= FLAG_EMPOWERED;
    if (p.isCrit) flags |= FLAG_CRIT;
    if (p.isSpecial) flags |= FLAG_SPECIAL;
    if (isStress) flags |= FLAG_STRESS;
    if (p.homingTarget) flags |= FLAG_HOMING;

    slotAlive[slot] = 1;
    slotVisual[slot] = spec.index;
    slotTeam[slot] = teamNum;
    slotFlags[slot] = flags;
    posX[slot] = x;
    posY[slot] = y;
    posZ[slot] = z;
    velX[slot] = vx;
    velY[slot] = vy;
    velZ[slot] = vz;
    slotSpeed[slot] = Math.max(10, spd);
    slotAng[slot] = ang;
    slotTtl[slot] = p.ttl ?? spec.defaultTtl;
    slotTraveled[slot] = 0;
    slotMaxRange[slot] = p.maxRange ?? 0;
    slotRadius[slot] = p.radius ?? spec.defaultRadius;
    slotLen[slot] = p.length ?? spec.defaultLen;
    slotThick[slot] = p.thickness ?? spec.defaultThick;
    slotTintR[slot] = p.tintR ?? 1;
    slotTintG[slot] = p.tintG ?? 1;
    slotTintB[slot] = p.tintB ?? 1;
    slotPierce[slot] = Math.max(0, p.pierce ? p.pierce | 0 : 0);
    slotDamage[slot] = p.damage ?? 0;
    slotArrowBonus[slot] = p.arrowBonus ?? 0;
    slotHomingRate[slot] = p.homingTurnRate ?? 22;
    slotSpawnSeq[slot] = ++spawnCounter;
    slotBornTick[slot] = currentTickId;

    homingTargets[slot] = p.homingTarget ?? null;
    attackerRefs[slot] = p.attacker ?? null;

    return slot;
  }

  function fireHeroHitCallback(
    slot: number,
    target: Actor,
    ix: number,
    iy: number,
    iz: number,
    pierceRem: number,
    hitIdx: number
  ): void {
    if (!onHeroProjectileHit) return;
    const flags = slotFlags[slot];
    heroHitEvent.slot = slot;
    heroHitEvent.visual = VISUAL_LIST[slotVisual[slot]].id;
    heroHitEvent.target = target;
    heroHitEvent.x = ix;
    heroHitEvent.y = iy;
    heroHitEvent.z = iz;
    heroHitEvent.vx = velX[slot];
    heroHitEvent.vy = velY[slot];
    heroHitEvent.vz = velZ[slot];
    heroHitEvent.damage = slotDamage[slot];
    heroHitEvent.arrowBonus = slotArrowBonus[slot];
    heroHitEvent.pierceRemaining = pierceRem;
    heroHitEvent.hitIndex = hitIdx;
    heroHitEvent.empowered = (flags & FLAG_EMPOWERED) !== 0;
    heroHitEvent.isCrit = (flags & FLAG_CRIT) !== 0;
    heroHitEvent.isSpecial = (flags & FLAG_SPECIAL) !== 0;
    heroHitEvent.isStressWave = (flags & FLAG_STRESS) !== 0;
    onHeroProjectileHit(heroHitEvent);
  }

  function fireEnemyHitCallback(slot: number, ix: number, iy: number, iz: number, attacker: Actor | null): void {
    if (!onEnemyProjectileHit) return;
    enemyHitEvent.slot = slot;
    enemyHitEvent.visual = VISUAL_LIST[slotVisual[slot]].id;
    enemyHitEvent.hero = state.hero;
    enemyHitEvent.attacker = attacker;
    enemyHitEvent.x = ix;
    enemyHitEvent.y = iy;
    enemyHitEvent.z = iz;
    enemyHitEvent.vx = velX[slot];
    enemyHitEvent.vy = velY[slot];
    enemyHitEvent.vz = velZ[slot];
    enemyHitEvent.damage = slotDamage[slot];
    enemyHitEvent.isStressWave = (slotFlags[slot] & FLAG_STRESS) !== 0;
    onEnemyProjectileHit(enemyHitEvent);
  }

  function tick(dt: number): void {
    const sub = mesh.subMeshes[0];
    if (activeCount === 0) {
      lastDrawnCount = 0;
      if (mesh.isEnabled()) {
        sub.verticesCount = 0;
        sub.indexCount = 0;
        mesh.setEnabled(false);
      }
      return;
    }

    const stepDt = dt > 0 ? (dt > 0.1 ? 0.1 : dt) : 0;
    const epoch = clearEpoch;

    if (stepDt > 0) {
      const tickId = ++currentTickId;

      // Check whether any free-flight hero projectile (`team === 0`, non-homing or dead homing target) needs the 2D spatial grid.
      let needEnemyGrid = false;
      for (let i = 0; i < activeCount; i++) {
        const s = activeSlots[i];
        if (slotTeam[s] !== 0) continue;
        const hTgt = homingTargets[s];
        if (!hTgt || hTgt.hp <= 0) {
          needEnemyGrid = true;
          break;
        }
      }

      const camZ = state.lastCamZ;
      if (needEnemyGrid) {
        buildSpatialGrid(camZ);
      }

      let i = 0;
      while (i < activeCount) {
        const slot = activeSlots[i];
        if (slotBornTick[slot] === tickId) {
          i++;
          continue;
        }

        const remTtl = slotTtl[slot] - stepDt;
        slotTtl[slot] = remTtl;
        if (remTtl <= 0) {
          releaseActiveAt(i);
          continue;
        }

        const x0 = posX[slot];
        const y0 = posY[slot];
        const z0 = posZ[slot];
        let vx = velX[slot];
        let vy = velY[slot];
        let vz = velZ[slot];

        // --- A. Hero Projectile (`team === 0`) ---
        if (slotTeam[slot] === 0) {
          const hTgt = homingTargets[slot];
          if (hTgt && hTgt.hp > 0) {
            // Smoothly steer toward `(homingTarget.x, height + 16, homingTarget.z)`.
            const tx = hTgt.x;
            const tz = hTgt.z;
            const ty = height(tx, tz) + 16;
            const dx = tx - x0;
            const dy = ty - y0;
            const dz = tz - z0;
            const d2d = Math.hypot(dx, dz * SLOPE);
            const sLen = Math.hypot(dx, dz * SLOPE, dy * SLOPE);
            const spd = slotSpeed[slot];
            if (sLen > 1e-4) {
              const inv = spd / sLen;
              const dvx = dx * inv;
              const dvy = dy * inv;
              const dvz = dz * inv;
              const rate = d2d < 52 ? slotHomingRate[slot] * 2.6 : slotHomingRate[slot];
              const blend = 1 - Math.exp(-rate * stepDt);
              vx += (dvx - vx) * blend;
              vy += (dvy - vy) * blend;
              vz += (dvz - vz) * blend;
              const curSpd = Math.hypot(vx, vz * SLOPE, vy * SLOPE);
              if (curSpd > 1e-4) {
                const norm = spd / curSpd;
                vx *= norm;
                vy *= norm;
                vz *= norm;
              }
              velX[slot] = vx;
              velY[slot] = vy;
              velZ[slot] = vz;
            }

            const x1 = x0 + vx * stepDt;
            const y1 = y0 + vy * stepDt;
            const z1 = z0 + vz * stepDt;

            // Segment sweep against homingTarget in SQRT1_2-scaled 2D space
            const s0z = z0 * SLOPE;
            const abx = x1 - x0;
            const abz = z1 * SLOPE - s0z;
            const abLenSq = abx * abx + abz * abz;
            const apx = tx - x0;
            const apz = tz * SLOPE - s0z;
            const tHit = abLenSq > 1e-8 ? Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq)) : 0;
            const cx = apx - abx * tHit;
            const cz = apz - abz * tHit;
            const hitR = slotRadius[slot] + bodyRadiusOf(hTgt);

            if (cx * cx + cz * cz <= hitR * hitR) {
              const ix = x0 + (x1 - x0) * tHit;
              const iy = y0 + (y1 - y0) * tHit;
              const iz = z0 + (z1 - z0) * tHit;
              const hitIdx = slotHitCount[slot];
              releaseActiveAt(i);
              fireHeroHitCallback(slot, hTgt, ix, iy, iz, 0, hitIdx);
              if (epoch !== clearEpoch) return;
              continue;
            }

            posX[slot] = x1;
            posY[slot] = y1;
            posZ[slot] = z1;
            slotTraveled[slot] += Math.hypot(abx, abz);
            if (
              (slotMaxRange[slot] > 0 && slotTraveled[slot] >= slotMaxRange[slot]) ||
              x1 < PROJ_WORLD_MIN_X ||
              x1 > PROJ_WORLD_MAX_X ||
              Math.abs(z1 - camZ) > 2600
            ) {
              releaseActiveAt(i);
              continue;
            }
            i++;
            continue;
          }

          // If a homing target died mid-flight, release the lock and clamp remaining flight briefly.
          if (hTgt) {
            homingTargets[slot] = null;
            slotFlags[slot] &= ~FLAG_HOMING;
            if (slotTtl[slot] > 0.16) slotTtl[slot] = 0.16;
            if (!needEnemyGrid) {
              needEnemyGrid = true;
              buildSpatialGrid(camZ);
            }
          }

          // Free-flight / piercing hero projectile: sweep segment against 2D spatial cell grid.
          const x1 = x0 + vx * stepDt;
          const y1 = y0 + vy * stepDt;
          const z1 = z0 + vz * stepDt;
          const s0z = z0 * SLOPE;
          const abx = x1 - x0;
          const abz = z1 * SLOPE - s0z;
          const abLenSq = abx * abx + abz * abz;
          const projR = slotRadius[slot];
          const padX = projR + 18;
          const padZ = (projR + 18) * Math.SQRT2;

          let cMin = Math.floor((Math.min(x0, x1) - padX) / GRID_CELL_X);
          let cMax = Math.floor((Math.max(x0, x1) + padX) / GRID_CELL_X);
          let rMin = Math.floor((Math.min(z0, z1) - padZ - gridOriginZ) / GRID_CELL_Z);
          let rMax = Math.floor((Math.max(z0, z1) + padZ - gridOriginZ) / GRID_CELL_Z);

          let despawnedOnHit = false;
          if (cMax >= 0 && cMin < GRID_COLS && rMax >= 0 && rMin < GRID_ROWS) {
            if (cMin < 0) cMin = 0;
            if (cMax >= GRID_COLS) cMax = GRID_COLS - 1;
            if (rMin < 0) rMin = 0;
            if (rMax >= GRID_ROWS) rMax = GRID_ROWS - 1;

            if (slotPierce[slot] <= 0) {
              // Single-hit fast path: pick the earliest collision `t` along segment `[0, 1]`.
              let bestEnemy: Actor | null = null;
              let bestT = 2;
              let bestDistSq = Infinity;

              for (let r = rMin; r <= rMax; r++) {
                const rowOff = r * GRID_COLS;
                for (let c = cMin; c <= cMax; c++) {
                  let eIdx = cellHead[rowOff + c];
                  while (eIdx >= 0) {
                    const en = enemyList[eIdx];
                    if (en && en.hp > 0 && !en.friendly) {
                      const apx = en.x - x0;
                      const apz = en.z * SLOPE - s0z;
                      const tHit = abLenSq > 1e-8 ? Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq)) : 0;
                      const cx = apx - abx * tHit;
                      const cz = apz - abz * tHit;
                      const dSq = cx * cx + cz * cz;
                      const hr = projR + enemyBodyRad[eIdx];
                      if (dSq <= hr * hr && (tHit < bestT || (tHit === bestT && dSq < bestDistSq))) {
                        bestT = tHit;
                        bestDistSq = dSq;
                        bestEnemy = en;
                      }
                    }
                    eIdx = enemyNext[eIdx];
                  }
                }
              }

              if (bestEnemy) {
                const ix = x0 + (x1 - x0) * bestT;
                const iy = y0 + (y1 - y0) * bestT;
                const iz = z0 + (z1 - z0) * bestT;
                const hitIdx = slotHitCount[slot];
                releaseActiveAt(i);
                fireHeroHitCallback(slot, bestEnemy, ix, iy, iz, 0, hitIdx);
                if (epoch !== clearEpoch) {
                  clearSpatialGridRefs();
                  return;
                }
                despawnedOnHit = true;
              }
            } else {
              // Piercing path: collect all un-hit overlapping enemies along this step and sort by `t`.
              let candCount = 0;
              for (let r = rMin; r <= rMax; r++) {
                const rowOff = r * GRID_COLS;
                for (let c = cMin; c <= cMax; c++) {
                  let eIdx = cellHead[rowOff + c];
                  while (eIdx >= 0) {
                    const en = enemyList[eIdx];
                    if (en && en.hp > 0 && !en.friendly && !hasSlotHitEnemy(slot, en)) {
                      const apx = en.x - x0;
                      const apz = en.z * SLOPE - s0z;
                      const tHit = abLenSq > 1e-8 ? Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq)) : 0;
                      const cx = apx - abx * tHit;
                      const cz = apz - abz * tHit;
                      const dSq = cx * cx + cz * cz;
                      const hr = projR + enemyBodyRad[eIdx];
                      if (dSq <= hr * hr) {
                        // Insertion-insert sorted by ascending `tHit` into scratch buffer `0..MAX_STEP_HITS-1`.
                        let ins = candCount;
                        if (candCount < MAX_STEP_HITS) {
                          candCount++;
                        } else if (tHit >= candT[MAX_STEP_HITS - 1]) {
                          eIdx = enemyNext[eIdx];
                          continue;
                        } else {
                          ins = MAX_STEP_HITS - 1;
                        }
                        while (ins > 0 && (tHit < candT[ins - 1] || (tHit === candT[ins - 1] && dSq < candDistSq[ins - 1]))) {
                          candEnemyIdx[ins] = candEnemyIdx[ins - 1];
                          candT[ins] = candT[ins - 1];
                          candDistSq[ins] = candDistSq[ins - 1];
                          ins--;
                        }
                        candEnemyIdx[ins] = eIdx;
                        candT[ins] = tHit;
                        candDistSq[ins] = dSq;
                      }
                    }
                    eIdx = enemyNext[eIdx];
                  }
                }
              }

              for (let k = 0; k < candCount; k++) {
                const en = enemyList[candEnemyIdx[k]];
                if (!en || en.hp <= 0 || hasSlotHitEnemy(slot, en)) continue;
                const tHit = candT[k];
                const ix = x0 + (x1 - x0) * tHit;
                const iy = y0 + (y1 - y0) * tHit;
                const iz = z0 + (z1 - z0) * tHit;
                const hitIdx = slotHitCount[slot]++;
                const remPierce = slotPierce[slot];
                if (remPierce > 0) {
                  slotPierce[slot] = remPierce - 1;
                  recordSlotHitEnemy(slot, en);
                  fireHeroHitCallback(slot, en, ix, iy, iz, remPierce - 1, hitIdx);
                  if (epoch !== clearEpoch) {
                    clearSpatialGridRefs();
                    return;
                  }
                  if (!slotAlive[slot]) {
                    despawnedOnHit = true;
                    break;
                  }
                } else {
                  releaseActiveAt(i);
                  fireHeroHitCallback(slot, en, ix, iy, iz, 0, hitIdx);
                  if (epoch !== clearEpoch) {
                    clearSpatialGridRefs();
                    return;
                  }
                  despawnedOnHit = true;
                  break;
                }
              }
            }
          }

          if (despawnedOnHit) continue;

          posX[slot] = x1;
          posY[slot] = y1;
          posZ[slot] = z1;
          slotTraveled[slot] += Math.hypot(abx, abz);
          if (
            (slotMaxRange[slot] > 0 && slotTraveled[slot] >= slotMaxRange[slot]) ||
            x1 < PROJ_WORLD_MIN_X ||
            x1 > PROJ_WORLD_MAX_X ||
            Math.abs(z1 - camZ) > 2600
          ) {
            releaseActiveAt(i);
            continue;
          }
          i++;
          continue;
        }

        // --- B. Enemy Projectile (`team === 1`) ---
        const x1 = x0 + vx * stepDt;
        const y1 = y0 + vy * stepDt;
        const z1 = z0 + vz * stepDt;
        const s0z = z0 * SLOPE;
        const abx = x1 - x0;
        const abz = z1 * SLOPE - s0z;

        const hero = state.hero;
        if (hero.hp > 0) {
          const abLenSq = abx * abx + abz * abz;
          const apx = hero.x - x0;
          const apz = hero.z * SLOPE - s0z;
          const tHit = abLenSq > 1e-8 ? Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq)) : 0;
          const cx = apx - abx * tHit;
          const cz = apz - abz * tHit;
          const hitR = slotRadius[slot] + HERO_HIT_BODY_RADIUS;
          if (cx * cx + cz * cz <= hitR * hitR) {
            const ix = x0 + (x1 - x0) * tHit;
            const iy = y0 + (y1 - y0) * tHit;
            const iz = z0 + (z1 - z0) * tHit;
            const atk = attackerRefs[slot];
            releaseActiveAt(i);
            fireEnemyHitCallback(slot, ix, iy, iz, atk);
            if (epoch !== clearEpoch) {
              if (needEnemyGrid) clearSpatialGridRefs();
              return;
            }
            continue;
          }
        }

        posX[slot] = x1;
        posY[slot] = y1;
        posZ[slot] = z1;
        slotTraveled[slot] += Math.hypot(abx, abz);
        if (
          (slotMaxRange[slot] > 0 && slotTraveled[slot] >= slotMaxRange[slot]) ||
          x1 < PROJ_WORLD_MIN_X ||
          x1 > PROJ_WORLD_MAX_X ||
          Math.abs(z1 - camZ) > 2600
        ) {
          releaseActiveAt(i);
          continue;
        }
        i++;
      }

      if (needEnemyGrid) {
        clearSpatialGridRefs();
      }
    }

    // --- 5. Emit Camera-Parallel Quad Geometry for All In-View Projectiles (1 Draw Call) ---
    if (activeCount === 0) {
      lastDrawnCount = 0;
      if (mesh.isEnabled()) {
        sub.verticesCount = 0;
        sub.indexCount = 0;
        mesh.setEnabled(false);
      }
      return;
    }

    const camX = state.lastCamX;
    const camZ = state.lastCamZ;
    const viewMaxX = (camera.orthoRight ?? 220) + 180;
    const viewMaxZScreen = (camera.orthoTop ?? 360) + 220;

    let drawCount = 0;
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < activeCount; i++) {
      const slot = activeSlots[i];
      const x = posX[slot];
      const z = posZ[slot];
      if (Math.abs(x - camX) > viewMaxX || Math.abs(z - camZ) * SLOPE > viewMaxZScreen) {
        continue;
      }
      const y = posY[slot];
      const vx = velX[slot];
      const vy = velY[slot];
      const vz = velZ[slot];

      // Screen-projected velocity on 45° ortho camera plane: R = (1, 0, 0), U = (0, SQRT1_2, SQRT1_2)
      const svx = vx;
      const svy = (vz + vy) * SLOPE;
      let ang: number;
      if (svx * svx + svy * svy > 1e-6) {
        ang = Math.atan2(svy, svx);
        slotAng[slot] = ang;
      } else {
        ang = slotAng[slot];
      }

      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const hl = slotLen[slot] * 0.5;
      const ht = slotThick[slot] * 0.5;

      // Forward F = R * cos(ang) + U * sin(ang); Perpendicular P = -R * sin(ang) + U * cos(ang)
      const flx = cosA * hl;
      const fly = sinA * SLOPE * hl;
      const fz = fly;
      const ptx = -sinA * ht;
      const pty = cosA * SLOPE * ht;
      const pz = pty;

      // Sub-pixel deterministic depth tiebreak prevents Z-fighting when waves overlap.
      const zc = z + slot * 0.00017;

      const pi = drawCount * 12;
      // v0: tail-bottom (-F - P)
      positions[pi] = x - flx - ptx;
      positions[pi + 1] = y - fly - pty;
      positions[pi + 2] = zc - fz - pz;
      // v1: tip-bottom (+F - P)
      positions[pi + 3] = x + flx - ptx;
      positions[pi + 4] = y + fly - pty;
      positions[pi + 5] = zc + fz - pz;
      // v2: tip-top (+F + P)
      positions[pi + 6] = x + flx + ptx;
      positions[pi + 7] = y + fly + pty;
      positions[pi + 8] = zc + fz + pz;
      // v3: tail-top (-F + P)
      positions[pi + 9] = x - flx + ptx;
      positions[pi + 10] = y - fly + pty;
      positions[pi + 11] = zc - fz + pz;

      const spec = VISUAL_LIST[slotVisual[slot]];
      const ui = drawCount * 8;
      uvs[ui] = spec.u0;
      uvs[ui + 1] = spec.vBot;
      uvs[ui + 2] = spec.u1;
      uvs[ui + 3] = spec.vBot;
      uvs[ui + 4] = spec.u1;
      uvs[ui + 5] = spec.vTop;
      uvs[ui + 6] = spec.u0;
      uvs[ui + 7] = spec.vTop;

      const tr = slotTintR[slot];
      const tg = slotTintG[slot];
      const tb = slotTintB[slot];
      const ci = drawCount * 16;
      for (let v = 0; v < 16; v += 4) {
        colors[ci + v] = tr;
        colors[ci + v + 1] = tg;
        colors[ci + v + 2] = tb;
        colors[ci + v + 3] = 1;
      }

      const ex = Math.abs(flx) + Math.abs(ptx);
      const ey = Math.abs(fly) + Math.abs(pty);
      const ez = Math.abs(fz) + Math.abs(pz);
      if (x - ex < minX) minX = x - ex;
      if (x + ex > maxX) maxX = x + ex;
      if (y - ey < minY) minY = y - ey;
      if (y + ey > maxY) maxY = y + ey;
      if (zc - ez < minZ) minZ = zc - ez;
      if (zc + ez > maxZ) maxZ = zc + ez;

      drawCount++;
    }

    lastDrawnCount = drawCount;
    if (drawCount === 0) {
      if (mesh.isEnabled()) {
        sub.verticesCount = 0;
        sub.indexCount = 0;
        mesh.setEnabled(false);
      }
      return;
    }

    if (!mesh.isEnabled()) mesh.setEnabled(true);
    const posVb = mesh.getVertexBuffer(VertexBuffer.PositionKind);
    const uvVb = mesh.getVertexBuffer(VertexBuffer.UVKind);
    const colVb = mesh.getVertexBuffer(VertexBuffer.ColorKind);
    if (posVb && uvVb && colVb) {
      posVb.updateDirectly(positions.subarray(0, drawCount * 12), 0, false);
      uvVb.updateDirectly(uvs.subarray(0, drawCount * 8), 0, false);
      colVb.updateDirectly(colors.subarray(0, drawCount * 16), 0, false);
    } else {
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions, false, false);
      mesh.updateVerticesData(VertexBuffer.UVKind, uvs, false, false);
      mesh.updateVerticesData(VertexBuffer.ColorKind, colors, false, false);
    }
    sub.verticesCount = drawCount * 4;
    sub.indexCount = drawCount * 6;
    boundsMin.set(minX, minY, minZ);
    boundsMax.set(maxX, maxY, maxZ);
    batchBounds.reConstruct(boundsMin, boundsMax, mesh.getWorldMatrix());
  }

  // Pre-allocated options carrier for zero-GC bulk bullet-wave spawning.
  const stressSpawnOpts: SpawnProjectileOpts = {
    visual: "arrow",
    team: "hero",
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: 200,
    ttl: 2.8,
    pierce: 0,
    damage: 0,
    empowered: false,
    isStressWave: true,
  };

  /**
   * Spawn a high-density bullet-hell stress test wave (`"ring" | "spiral" | "volley"`)
   * around `(originX, originZ)` for the Dev `60 / 150 Mobs + Bullet Wave` benchmark.
   */
  function spawnStressBulletWave(
    originX: number,
    originZ: number,
    mode: "ring" | "spiral" | "volley",
    count?: number,
    team: "hero" | "enemy" = "hero",
    damage?: number
  ): number {
    const isEnemy = team === "enemy";
    const palette = isEnemy ? ENEMY_STRESS_VISUALS : HERO_STRESS_VISUALS;
    const defaultCount = mode === "spiral" ? 240 : mode === "ring" ? 180 : 160;
    const n = Math.max(1, Math.min(MAX_PROJECTILES, Math.round(count ?? defaultCount)));
    const dmg = damage ?? (isEnemy ? 2 : 12);
    const baseY = height(originX, originZ) + 17;
    spiralWavePhase = (spiralWavePhase + 0.61803398875 * Math.PI * 2) % (Math.PI * 2);

    stressSpawnOpts.team = team;
    stressSpawnOpts.y = baseY;
    stressSpawnOpts.vy = 0;
    stressSpawnOpts.damage = dmg;
    stressSpawnOpts.isStressWave = true;

    let spawned = 0;
    if (mode === "ring") {
      const rings = n >= 120 ? 4 : n >= 48 ? 3 : 2;
      const perRing = Math.max(1, Math.ceil(n / rings));
      stressSpawnOpts.ttl = 2.8;
      for (let i = 0; i < n; i++) {
        const ringIdx = i % rings;
        const spokeIdx = (i / rings) | 0;
        const ang = spiralWavePhase + (spokeIdx / perRing) * Math.PI * 2 + ringIdx * (Math.PI / perRing);
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const startR = 10 + ringIdx * 8;
        const spd = 155 + ringIdx * 52;
        const visual = palette[(ringIdx + spokeIdx) % palette.length];
        stressSpawnOpts.visual = visual;
        stressSpawnOpts.x = originX + cosA * startR;
        stressSpawnOpts.z = originZ + (sinA * startR) / SLOPE;
        stressSpawnOpts.vx = cosA * spd;
        stressSpawnOpts.vz = (sinA * spd) / SLOPE;
        stressSpawnOpts.speed = spd;
        stressSpawnOpts.pierce = !isEnemy && visual === "bolt_pierce" ? 1 : 0;
        stressSpawnOpts.empowered = !isEnemy && (visual === "arrow_gold" || visual === "bolt_pierce");
        if (spawn(stressSpawnOpts) >= 0) spawned++;
      }
      return spawned;
    }

    if (mode === "spiral") {
      const arms = 3;
      stressSpawnOpts.ttl = 3.1;
      for (let i = 0; i < n; i++) {
        const arm = i % arms;
        const step = (i / arms) | 0;
        const totalSteps = Math.max(1, Math.ceil(n / arms));
        const frac = step / totalSteps;
        const ang = spiralWavePhase + (arm * Math.PI * 2) / arms + step * 0.29;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const startR = 8 + frac * 34;
        const spd = 145 + frac * 215;
        const visual = palette[(arm + step) % palette.length];
        stressSpawnOpts.visual = visual;
        stressSpawnOpts.x = originX + cosA * startR;
        stressSpawnOpts.z = originZ + (sinA * startR) / SLOPE;
        stressSpawnOpts.vx = cosA * spd;
        stressSpawnOpts.vz = (sinA * spd) / SLOPE;
        stressSpawnOpts.speed = spd;
        stressSpawnOpts.pierce = !isEnemy && visual === "bolt_pierce" ? 1 : 0;
        stressSpawnOpts.empowered = !isEnemy && (visual === "arrow_gold" || visual === "bolt_pierce");
        if (spawn(stressSpawnOpts) >= 0) spawned++;
      }
      return spawned;
    }

    // "volley": multi-rank fan barrage (northbound into the horde for hero, southbound curtain for enemy)
    const centerAng = isEnemy ? -Math.PI * 0.5 : Math.PI * 0.5;
    const spread = Math.PI * 0.72;
    const ranks = n >= 100 ? 5 : 3;
    const perRank = Math.max(1, Math.ceil(n / ranks));
    stressSpawnOpts.ttl = 2.7;
    for (let i = 0; i < n; i++) {
      const rank = i % ranks;
      const col = (i / ranks) | 0;
      const u = perRank > 1 ? col / (perRank - 1) - 0.5 : 0;
      const ang = centerAng + u * spread + (rank % 2 === 1 ? 0.035 : -0.035);
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const lateralX = u * 120;
      const rankOffsetZ = ((isEnemy ? 1 : -1) * rank * 14) / SLOPE;
      const spd = 225 + rank * 44;
      const visual = palette[(rank + col) % palette.length];
      stressSpawnOpts.visual = visual;
      stressSpawnOpts.x = Math.max(20, Math.min(620, originX + lateralX + cosA * 10));
      stressSpawnOpts.z = originZ + rankOffsetZ + (sinA * 10) / SLOPE;
      stressSpawnOpts.vx = cosA * spd;
      stressSpawnOpts.vz = (sinA * spd) / SLOPE;
      stressSpawnOpts.speed = spd;
      stressSpawnOpts.pierce = !isEnemy && visual === "bolt_pierce" ? 2 : 0;
      stressSpawnOpts.empowered = !isEnemy && (visual === "arrow_gold" || visual === "bolt_pierce");
      if (spawn(stressSpawnOpts) >= 0) spawned++;
    }
    return spawned;
  }

  function clear(): void {
    clearEpoch++;
    for (let i = 0; i < activeCount; i++) {
      const slot = activeSlots[i];
      slotAlive[slot] = 0;
      slotActivePos[slot] = -1;
      homingTargets[slot] = null;
      attackerRefs[slot] = null;
      clearSlotHitHistory(slot);
    }
    activeCount = 0;
    freeCount = MAX_PROJECTILES;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      freeSlots[i] = MAX_PROJECTILES - 1 - i;
    }
    clearSpatialGridRefs();
    lastDrawnCount = 0;
    const sub = mesh.subMeshes[0];
    if (sub) {
      sub.verticesCount = 0;
      sub.indexCount = 0;
    }
    if (mesh.isEnabled()) mesh.setEnabled(false);
  }

  function rebaseZ(deltaZ: number): void {
    for (let i = 0; i < activeCount; i++) {
      posZ[activeSlots[i]] += deltaZ;
    }
  }

  function setCallbacks(cbs: ProjectileCallbacks): void {
    if (cbs.onHeroProjectileHit !== undefined) onHeroProjectileHit = cbs.onHeroProjectileHit;
    if (cbs.onEnemyProjectileHit !== undefined) onEnemyProjectileHit = cbs.onEnemyProjectileHit;
  }

  function getActiveCount(): number {
    return activeCount;
  }

  function getDrawnCount(): number {
    return lastDrawnCount;
  }

  function dispose(): void {
    clear();
    mesh.dispose();
    mat.dispose();
    projAtlas.dispose();
  }

  return {
    mesh,
    atlas: projAtlas,
    spawn,
    spawnStressBulletWave,
    tick,
    clear,
    rebaseZ,
    setCallbacks,
    getActiveCount,
    getDrawnCount,
    dispose,
  };
}

export type ProjectileSystem = ReturnType<typeof createProjectileSystem>;
