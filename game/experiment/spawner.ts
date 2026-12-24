import { ENCHANT_PATTERN_GLSL } from "./enchant-pattern";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import type { Scene } from "@babylonjs/core/scene";
import { sfx } from "./audio";
import type { ContainerParcel } from "./bag";
import type { ChunkPlan } from "./director";
import { createRng, hashSeed } from "./rng";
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
  baseSpecies,
  rollCreatureStats,
} from "./data/creatures";
import {
  type RolledUnitSpec,
  SPECIES_BASE_COST,
  allocateNpcStatPoints,
  computeNpcOrBeastStats,
  computeWildlifeChaosGemChance,
  getPackItemDropScale,
  rollBeastMutation,
  rollEpbEncounterGroup,
  rollOverrunCampGarrison,
} from "./data/progression";
import { STRINGS } from "./data/strings";
import {
  ActorSheet,
  ActorSheetPool,
  CHEST_CHAOS_GEM_CHANCE,
  CHESTS,
  type EquippedMap,
  HUMAN_SKIN_TONE_COUNT,
  ITEMS,
  LOOT,
  PACK_CHAOS_GEM_CHANCE,
  drawPrototypeIcon,
  getItemIcon,
  hasWoodenHaft,
  initContainerSprites,
  isFishingCrate,
  isMaterialPack,
  rollBossChaosGemCount,
  rollDestroyedScrapId,
  rollEnemyDiscoveryDrop,
  rollNpcEquipment,
  sumEquipmentStats,
} from "./equipment";
import { createBackCardSystem } from "./back-cards";
import { createEnchantTrailSystem } from "./enchant-trails";
import type { HeroPreviewRenderer } from "./hero-preview";
import { createWeaponCardSystem } from "./weapon-cards";
import { road } from "./ground";
import additions from "./library.json";
import {
  type Actor,
  DEV_SANDBOX_DEFAULT,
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
import { attachWorldFog, worldFogState } from "./weather";
import {
  type FireSpot,
  MAP_MIN_ROW,
  PLAY_CHUNK_HEIGHT,
  PLAY_CHUNK_WIDTH,
  SHADOW_ONLY,
  V,
  camera,
  cast,
  depth,
  fires,
  getCreatureScaleInfo,
  height,
  isEditorMode,
  isWaterBlockedAt,
  lightCampfire,
  pixelsPerUnit,
  resolveWaterWalkable,
  rowFromZ,
  scene,
  setCampfireCold,
  spriteMaterial,
  texture,
  upright,
  actorViewTop,
  labelScaleAt,
  isDevPerspActive,
  projectArtPointToViewport,
} from "./world";

export const TRADER_WALK_SPEED = 36;
export const TRADER_INTERACT_DIST = 92;
export const BUCKET_Z = 512;
const TRADER_STAY_MIN = 5 * 60;
const TRADER_STAY_MAX = 20 * 60;

/**
 * Circular/pill exclusion collision cage radius (in isometric screen-metric px) per actor species/scale.
 * Prevents mobs from stacking on a single pixel and scales melee reach for large Beasts/Bears.
 */
export function actorCollisionRadius(a: Actor): number {
  const sp = baseSpecies(a.kind);
  let base = 11.5;
  if (sp === "chicken" || sp === "spider" || sp === "slime" || sp === "shroom") {
    base = 9.0;
  } else if (sp === "bear" || sp === "cow") {
    base = 18.5;
  } else if (sp === "boar" || sp === "pig" || sp === "wolf") {
    base = 14.5;
  }
  const vScale = a.visualScale ?? 1;
  return base * (0.72 + 0.28 * vScale) * (a.isBoss ? 1.15 : 1);
}

const bucketOf = (z: number): number => Math.max(0, (z / BUCKET_Z) | 0);

function swapRemove<T>(arr: T[] | undefined, item: T): void {
  if (!arr) return;
  const idx = arr.indexOf(item);
  if (idx === -1) return;
  const last = arr.length - 1;
  if (idx !== last) arr[idx] = arr[last];
  arr.pop();
}

export interface ContainerAtlasUV {
  readonly u0: number;
  readonly u1: number;
  readonly vBot: number;
  readonly vTop: number;
}

export interface PreloadedEntityTextures {
  baseHumanTex: Texture;
  sharedMobTex: Partial<Record<MobKind, Texture>>;
  containerAtlas: DynamicTexture;
  chestAtlasUVs: Record<string, ContainerAtlasUV[]>;
  pileAtlasUVs: ContainerAtlasUV[];
}

const CONTAINER_ATLAS_SIZE = 256;
const CONTAINER_CELL_STRIDE = 36;
const CONTAINER_ATLAS_COLS = 7;
const CHEST_IDS_BY_STAR = ["chest-wooden", "chest-iron", "chest-red", "chest-prismatic"] as const;

function loadAtlasImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    let settled = false;
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    const img = new Image();
    const timer = window.setTimeout(() => finish(null), 4000);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

/** Queue and initialize base human atlas, shared mob sprite sheets, and packed 256x256 container/gold atlas before `waitForWorldReady`. */
export async function preloadActorAndDropTextures(): Promise<PreloadedEntityTextures> {
  await initContainerSprites();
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

  // Pack all 4 Chests x 8 spin frames (32 cells), 4 Loot Bags (4 cells), and gold pile sprites into ONE 256x256 DynamicTexture.
  const containerAtlas = new DynamicTexture(
    "ContainerDropAtlas",
    { width: CONTAINER_ATLAS_SIZE, height: CONTAINER_ATLAS_SIZE },
    scene,
    false,
    Texture.NEAREST_SAMPLINGMODE
  );
  containerAtlas.hasAlpha = true;
  containerAtlas.anisotropicFilteringLevel = 1;
  containerAtlas.wrapU = Texture.CLAMP_ADDRESSMODE;
  containerAtlas.wrapV = Texture.CLAMP_ADDRESSMODE;
  const aCtx = containerAtlas.getContext() as unknown as CanvasRenderingContext2D;
  aCtx.imageSmoothingEnabled = false;
  aCtx.clearRect(0, 0, CONTAINER_ATLAS_SIZE, CONTAINER_ATLAS_SIZE);

  const chestDefs = Object.values(CHESTS);
  const pileDefs = additions.filter(p => p.kind === "pile");
  const urlsToLoad: string[] = [];
  for (const c of chestDefs) {
    for (const f of c.frames) urlsToLoad.push(f);
  }
  for (const p of pileDefs) urlsToLoad.push(p.file);
  const loadedImgs = await Promise.all(urlsToLoad.map(loadAtlasImage));

  let cellCursor = 0;
  let imgCursor = 0;
  const packNextCell = (fallbackSize: number): ContainerAtlasUV => {
    const img = loadedImgs[imgCursor++];
    const col = cellCursor % CONTAINER_ATLAS_COLS;
    const row = (cellCursor / CONTAINER_ATLAS_COLS) | 0;
    cellCursor++;
    const px = col * CONTAINER_CELL_STRIDE + 1;
    const py = row * CONTAINER_CELL_STRIDE + 1;
    const w = Math.min(34, img?.naturalWidth || fallbackSize);
    const h = Math.min(34, img?.naturalHeight || fallbackSize);
    if (img) {
      aCtx.drawImage(img, px, py, w, h);
    }
    return {
      u0: px / CONTAINER_ATLAS_SIZE,
      u1: (px + w) / CONTAINER_ATLAS_SIZE,
      vTop: 1 - py / CONTAINER_ATLAS_SIZE,
      vBot: 1 - (py + h) / CONTAINER_ATLAS_SIZE,
    };
  };

  const chestAtlasUVs: Record<string, ContainerAtlasUV[]> = {};
  for (const c of chestDefs) {
    const defSize = c.kind === "pack" ? 32 : 34;
    chestAtlasUVs[c.id] = c.frames.map(() => packNextCell(defSize));
  }
  const pileAtlasUVs: ContainerAtlasUV[] = pileDefs.map(p => packNextCell(p.size || 16));
  containerAtlas.update(true);

  return { baseHumanTex, sharedMobTex, containerAtlas, chestAtlasUVs, pileAtlasUVs };
}

export interface HordeStats {
  visibleMobs: number;
  visibleHumans: number;
  sunShadowCasters: number;
  contactShadows: number;
  hpBars: number;
}

const MAX_ACTOR_SUN_SHADOWS = 40;
const DIR_ROW_MAP: Record<string, number> = Object.fromEntries(DIRECTIONS.map((d, i) => [d, i]));

const STRESS_LEADER_WEAPONS = [
  "weapon-sword-3",
  "weapon-axe-3",
  "weapon-spear-3",
  "weapon-hammer-3",
  "weapon-mace-3",
  "weapon-sword-2",
  "weapon-axe-2",
  "weapon-spear-2",
] as const;

interface ActorQuadBatch {
  readonly mesh: Mesh;
  begin(): void;
  pushUpright(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    u0: number,
    u1: number,
    vBot: number,
    vTop: number,
    r: number,
    g: number,
    b: number
  ): void;
  pushShadowUpright(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    u0: number,
    u1: number,
    vBot: number,
    vTop: number
  ): void;
  pushFlatOval(x0: number, x1: number, y: number, z0: number, z1: number): void;
  pushColorRect(x0: number, x1: number, y0: number, y1: number, z: number, r: number, g: number, b: number): void;
  commit(): void;
}

const sharedBatchBoundMin = new V();
const sharedBatchBoundMax = new V();

function createActorQuadBatch(
  name: string,
  mat: StandardMaterial,
  shadowOnly: boolean,
  withColors: boolean,
  initialCap: number,
  staticFullUv = false
): ActorQuadBatch {
  let cap = Math.max(2, initialCap);
  let positions = new Float32Array(cap * 12);
  let normals = new Float32Array(cap * 12);
  let uvs = new Float32Array(cap * 8);
  let colors = withColors ? new Float32Array(cap * 16) : null;
  let indices: Uint16Array | Uint32Array =
    cap * 4 > 65535 ? new Uint32Array(cap * 6) : new Uint16Array(cap * 6);

  const fillStatic = (fromQuad: number, toQuad: number) => {
    for (let q = fromQuad; q < toQuad; q++) {
      const ni = q * 12;
      for (let v = 0; v < 4; v++) {
        normals[ni + v * 3] = 0;
        normals[ni + v * 3 + 1] = 1;
        normals[ni + v * 3 + 2] = 0;
      }
      if (staticFullUv) {
        const ui = q * 8;
        uvs[ui] = 0; uvs[ui + 1] = 0;
        uvs[ui + 2] = 1; uvs[ui + 3] = 0;
        uvs[ui + 4] = 1; uvs[ui + 5] = 1;
        uvs[ui + 6] = 0; uvs[ui + 7] = 1;
      }
      if (colors) {
        const ci = q * 16;
        colors[ci + 3] = 1;
        colors[ci + 7] = 1;
        colors[ci + 11] = 1;
        colors[ci + 15] = 1;
      }
      const ii = q * 6;
      const vb = q * 4;
      indices[ii] = vb;
      indices[ii + 1] = vb + 1;
      indices[ii + 2] = vb + 2;
      indices[ii + 3] = vb;
      indices[ii + 4] = vb + 2;
      indices[ii + 5] = vb + 3;
    }
  };
  fillStatic(0, cap);

  const mesh = new Mesh(name, scene);
  const bounds = new BoundingInfo(new V(0, 0, 0), new V(1, 1, 1));
  const applyBuffer = () => {
    const vd = new VertexData();
    vd.positions = positions;
    vd.normals = normals;
    vd.uvs = uvs;
    vd.indices = indices;
    if (colors) vd.colors = colors;
    vd.applyToMesh(mesh, true);
    mesh.setBoundingInfo(bounds);
    if (mesh.subMeshes[0]) mesh.subMeshes[0].setBoundingInfo(bounds);
  };
  applyBuffer();
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  if (withColors) {
    // Keep StandardMaterial in opaque ALPHATEST + depth-write mode (zero alpha-blend black-box artifacts)
    // while multiplying baseColor.rgb *= vColor.rgb per quad!
    mesh.useVertexColors = true;
    mesh.hasVertexAlpha = false;
  }
  if (shadowOnly) {
    mesh.layerMask = SHADOW_ONLY;
    cast(mesh);
  }
  mesh.subMeshes[0].indexCount = 0;
  mesh.subMeshes[0].verticesCount = 0;
  mesh.setEnabled(false);

  let count = 0;
  let lastCount = 0;
  let grew = false;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const growCap = (need: number) => {
    const oldCap = cap;
    while (cap < need) cap *= 2;
    const np = new Float32Array(cap * 12); np.set(positions); positions = np;
    const nn = new Float32Array(cap * 12); nn.set(normals); normals = nn;
    const nu = new Float32Array(cap * 8); nu.set(uvs); uvs = nu;
    if (colors) {
      const nc = new Float32Array(cap * 16); nc.set(colors); colors = nc;
    }
    const ni = cap * 4 > 65535 ? new Uint32Array(cap * 6) : new Uint16Array(cap * 6);
    ni.set(indices);
    indices = ni;
    fillStatic(oldCap, cap);
    grew = true;
  };

  const trackBounds = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    if (x0 < minX) minX = x0;
    if (x1 > maxX) maxX = x1;
    if (y0 < minY) minY = y0;
    if (y1 > maxY) maxY = y1;
    if (z0 < minZ) minZ = z0;
    if (z1 > maxZ) maxZ = z1;
  };

  const uploadSubarray = (kind: string, sub: Float32Array) => {
    const vb = mesh.getVertexBuffer(kind);
    if (vb) vb.updateDirectly(sub, 0, false);
    else mesh.updateVerticesData(kind, sub, false, false);
  };

  return {
    mesh,
    begin() {
      count = 0;
      grew = false;
      minX = minY = minZ = Infinity;
      maxX = maxY = maxZ = -Infinity;
    },
    pushUpright(x0, x1, y0, y1, z, u0, u1, vBot, vTop, r, g, b) {
      if (count >= cap) growCap(count + 1);
      const pi = count * 12;
      const ui = count * 8;
      positions[pi] = x0; positions[pi + 1] = y0; positions[pi + 2] = z;
      positions[pi + 3] = x1; positions[pi + 4] = y0; positions[pi + 5] = z;
      positions[pi + 6] = x1; positions[pi + 7] = y1; positions[pi + 8] = z;
      positions[pi + 9] = x0; positions[pi + 10] = y1; positions[pi + 11] = z;
      uvs[ui] = u0; uvs[ui + 1] = vBot;
      uvs[ui + 2] = u1; uvs[ui + 3] = vBot;
      uvs[ui + 4] = u1; uvs[ui + 5] = vTop;
      uvs[ui + 6] = u0; uvs[ui + 7] = vTop;
      if (colors) {
        const ci = count * 16;
        colors[ci] = r; colors[ci + 1] = g; colors[ci + 2] = b;
        colors[ci + 4] = r; colors[ci + 5] = g; colors[ci + 6] = b;
        colors[ci + 8] = r; colors[ci + 9] = g; colors[ci + 10] = b;
        colors[ci + 12] = r; colors[ci + 13] = g; colors[ci + 14] = b;
      }
      trackBounds(x0, x1, y0, y1, z, z);
      count++;
    },
    pushShadowUpright(x0, x1, y0, y1, z, u0, u1, vBot, vTop) {
      if (count >= cap) growCap(count + 1);
      const pi = count * 12;
      const ui = count * 8;
      positions[pi] = x0; positions[pi + 1] = y0; positions[pi + 2] = z;
      positions[pi + 3] = x1; positions[pi + 4] = y0; positions[pi + 5] = z;
      positions[pi + 6] = x1; positions[pi + 7] = y1; positions[pi + 8] = z;
      positions[pi + 9] = x0; positions[pi + 10] = y1; positions[pi + 11] = z;
      uvs[ui] = u0; uvs[ui + 1] = vBot;
      uvs[ui + 2] = u1; uvs[ui + 3] = vBot;
      uvs[ui + 4] = u1; uvs[ui + 5] = vTop;
      uvs[ui + 6] = u0; uvs[ui + 7] = vTop;
      trackBounds(x0, x1, y0, y1, z, z);
      count++;
    },
    pushFlatOval(x0, x1, y, z0, z1) {
      if (count >= cap) growCap(count + 1);
      const pi = count * 12;
      positions[pi] = x0; positions[pi + 1] = y; positions[pi + 2] = z0;
      positions[pi + 3] = x1; positions[pi + 4] = y; positions[pi + 5] = z0;
      positions[pi + 6] = x1; positions[pi + 7] = y; positions[pi + 8] = z1;
      positions[pi + 9] = x0; positions[pi + 10] = y; positions[pi + 11] = z1;
      trackBounds(x0, x1, y, y, z0, z1);
      count++;
    },
    pushColorRect(x0, x1, y0, y1, z, r, g, b) {
      if (count >= cap) growCap(count + 1);
      const pi = count * 12;
      positions[pi] = x0; positions[pi + 1] = y0; positions[pi + 2] = z;
      positions[pi + 3] = x1; positions[pi + 4] = y0; positions[pi + 5] = z;
      positions[pi + 6] = x1; positions[pi + 7] = y1; positions[pi + 8] = z;
      positions[pi + 9] = x0; positions[pi + 10] = y1; positions[pi + 11] = z;
      if (colors) {
        const ci = count * 16;
        colors[ci] = r; colors[ci + 1] = g; colors[ci + 2] = b;
        colors[ci + 4] = r; colors[ci + 5] = g; colors[ci + 6] = b;
        colors[ci + 8] = r; colors[ci + 9] = g; colors[ci + 10] = b;
        colors[ci + 12] = r; colors[ci + 13] = g; colors[ci + 14] = b;
      }
      trackBounds(x0, x1, y0, y1, z, z);
      count++;
    },
    commit() {
      if (count === 0) {
        if (lastCount !== 0) {
          mesh.subMeshes[0].indexCount = 0;
          mesh.subMeshes[0].verticesCount = 0;
          mesh.setEnabled(false);
          lastCount = 0;
        }
        return;
      }
      lastCount = count;
      if (!mesh.isEnabled()) mesh.setEnabled(true);
      if (grew) {
        applyBuffer();
      } else {
        uploadSubarray(VertexBuffer.PositionKind, positions.subarray(0, count * 12));
        if (!staticFullUv) {
          uploadSubarray(VertexBuffer.UVKind, uvs.subarray(0, count * 8));
        }
        if (colors) {
          uploadSubarray(VertexBuffer.ColorKind, colors.subarray(0, count * 16));
        }
      }
      mesh.subMeshes[0].verticesCount = count * 4;
      mesh.subMeshes[0].indexCount = count * 6;
      bounds.reConstruct(
        sharedBatchBoundMin.set(minX - 2, minY - 2, minZ - 2),
        sharedBatchBoundMax.set(maxX + 2, maxY + 2, maxZ + 2),
        mesh.getWorldMatrix()
      );
    },
  };
}

/**
 * Mu Online-style 24k Metallic Golden Monster shader plugin for batched `StandardMaterial` sprites.
 * - Strictly respects transparent sprite pixels (`baseColor.a < alphaCutOff` hardware discard + `gmRawAlpha < 0.45` guard).
 * - Activated per-quad inside shared `ActorQuadBatch`es via `vColor.r > 3.0` (`litR = vColor.r - 4.0`), zero extra draw calls!
 */
class GoldenMobPlugin extends MaterialPluginBase {
  static readonly Name = "GoldenMob24k";

  constructor(material: StandardMaterial) {
    super(material, GoldenMobPlugin.Name, 170, undefined, true, false);
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._enable(true);
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override getClassName(): string {
    return "GoldenMobPlugin";
  }

  override getUniforms() {
    return {
      externalUniforms: ["uGoldenTime"],
    };
  }

  private bindUniforms(subMesh: SubMesh): void {
    subMesh.effect?.setFloat("uGoldenTime", worldFogState.time);
  }

  override bindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindUniforms(subMesh);
  }

  override hardBindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindUniforms(subMesh);
  }

  override getCustomCode(shaderType: string, shaderLanguage = ShaderLanguage.GLSL) {
    if (shaderType !== "fragment" || shaderLanguage !== ShaderLanguage.GLSL) return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
uniform float uGoldenTime;
`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
vec3 gmRawRgb = vec3(0.0);
float gmRawAlpha = 0.0;
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
gmRawRgb = baseColor.rgb;
gmRawAlpha = baseColor.a;
`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#if defined(DIFFUSE) && defined(VERTEXCOLOR)
if (vColor.r > 3.0) {
  if (gmRawAlpha < 0.45) discard;
  vec3 gmLight = vec3(max(0.0, vColor.r - 4.0), vColor.g, vColor.b);
  float gmLum = clamp(dot(gmRawRgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
  float gmMetal = smoothstep(0.03, 0.93, gmLum);
  vec3 gmShadow = vec3(0.24, 0.12, 0.015);
  vec3 gmMid    = vec3(0.96, 0.70, 0.10);
  vec3 gmHigh   = vec3(1.00, 0.96, 0.62);
  vec3 gmGold = gmMetal < 0.46
    ? mix(gmShadow, gmMid, gmMetal / 0.46)
    : mix(gmMid, gmHigh, (gmMetal - 0.46) / 0.54);
  float gmPhase = (vPositionW.x * 0.09 + vPositionW.y * 0.11) - uGoldenTime * 3.5;
  float gmWave = 0.5 + 0.5 * sin(gmPhase);
  float gmSpec = pow(gmWave, 8.0) * (0.30 + 0.70 * gmMetal);
  float gmSpark = pow(0.5 + 0.5 * sin(gmPhase * 2.3 + 1.1), 16.0) * gmMetal;
  float gmPulse = 0.95 + 0.09 * sin(uGoldenTime * 6.0 + vPositionW.z * 0.04);
  baseColor.rgb = (gmGold * gmPulse + vec3(1.0, 0.97, 0.78) * (gmSpec * 0.55 + gmSpark * 0.35)) * gmLight;
}
#endif
`,
    };
  }
}

function attachGoldenMobShader(mat: StandardMaterial): void {
  if (mat.pluginManager?.getPlugin(GoldenMobPlugin.Name)) return;
  new GoldenMobPlugin(mat);
}

/**
 * Per-armor-piece +1..+3 enchant shader plugin for human `ActorSheet` batches.
 * Decodes exact alpha tags written per-layer in `ActorSheet` (`252`=+1 cyan, `248`=+2 violet, `244`=+3 abyssal crimson/gold),
 * forces `baseColor.a = 1.0`, and never bleeds onto bare skin (`255`) or unenchanted armor pieces (`255`).
 */
class EnchantArmorPlugin extends MaterialPluginBase {
  static readonly Name = "EnchantArmorTier";

  constructor(material: StandardMaterial) {
    super(material, EnchantArmorPlugin.Name, 172, undefined, true, false);
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._enable(true);
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override getClassName(): string {
    return "EnchantArmorPlugin";
  }

  override getUniforms() {
    return {
      externalUniforms: ["uEnchantTime"],
    };
  }

  private bindUniforms(subMesh: SubMesh): void {
    subMesh.effect?.setFloat("uEnchantTime", worldFogState.time);
  }

  override bindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindUniforms(subMesh);
  }

  override hardBindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindUniforms(subMesh);
  }

  override getCustomCode(shaderType: string, shaderLanguage = ShaderLanguage.GLSL) {
    if (shaderType !== "fragment" || shaderLanguage !== ShaderLanguage.GLSL) return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
uniform float uEnchantTime;
${ENCHANT_PATTERN_GLSL}
`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
vec3 eaRawRgb = vec3(0.0);
float eaRawAlpha = 1.0;
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
eaRawRgb = baseColor.rgb;
eaRawAlpha = baseColor.a;
if (eaRawAlpha >= 0.45 && eaRawAlpha < 0.994) {
  baseColor.a = 1.0;
}
`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#if defined(DIFFUSE) && defined(VERTEXCOLOR)
if (vColor.r <= 3.0 && eaRawAlpha >= 0.45 && eaRawAlpha < 0.994) {
  float eaLum = clamp(dot(eaRawRgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
  vec3 eaLit = max(vColor.rgb, vec3(0.42, 0.40, 0.46));
  if (eaRawAlpha >= 0.980) {
    float eaPhase = (vPositionW.x * 0.12 + vPositionW.y * 0.14) - uEnchantTime * 3.0;
    float eaBand = botrunPattern(vPositionW.xy, uEnchantTime, pow(0.5 + 0.5 * sin(eaPhase), 7.0), 0.0, 1.0);
    float eaRim = 0.08 + 0.05 * sin(uEnchantTime * 3.6 + vPositionW.y * 0.08);
    vec3 eaTint = mix(eaRawRgb, vec3(1.00, 0.24, 0.48), (0.16 + eaRim * 0.4) * 0.67);
    baseColor.rgb = eaTint * vColor.rgb + vec3(1.00, 0.20, 0.46) * (eaBand * (0.28 + 0.36 * eaLum)) * 0.67 * eaLit;
  } else if (eaRawAlpha >= 0.964) {
    float eaPhase = (vPositionW.x * 0.11 + vPositionW.y * 0.15) - uEnchantTime * 4.2;
    float eaBand = botrunPattern(vPositionW.xy, uEnchantTime, pow(0.5 + 0.5 * sin(eaPhase), 6.0), 0.0, 2.0);
    float eaPulse = 0.5 + 0.5 * sin(uEnchantTime * 5.0 + vPositionW.y * 0.10);
    vec3 eaTint = mix(eaRawRgb, vec3(0.76, 0.38, 1.00), 0.24 + 0.10 * eaPulse);
    baseColor.rgb = eaTint * vColor.rgb + (vec3(0.76, 0.34, 1.00) * (0.14 + 0.12 * eaPulse) + vec3(0.98, 0.78, 1.00) * eaBand * (0.45 + 0.42 * eaLum)) * eaLit;
  } else {
    float eaPhase1 = (vPositionW.x * 0.13 + vPositionW.y * 0.16) - uEnchantTime * 5.2;
    float eaPhase2 = (vPositionW.x * 0.16 - vPositionW.y * 0.13) + uEnchantTime * 4.1;
    float eaBand = botrunPattern(vPositionW.xy, uEnchantTime, pow(0.5 + 0.5 * sin(eaPhase1), 5.0), 0.0, 3.0);
    float eaGold = botrunPattern(vPositionW.xy, uEnchantTime, pow(0.5 + 0.5 * sin(eaPhase2), 10.0), 1.0, 3.0);
    float eaPulse = 0.5 + 0.5 * sin(uEnchantTime * 6.4);
    vec3 eaShift = mix(vec3(0.95, 0.16, 0.54), vec3(0.66, 0.20, 1.00), 0.5 + 0.5 * sin(uEnchantTime * 3.4 + vPositionW.y * 0.12));
    vec3 eaTint = mix(eaRawRgb, eaShift, 0.30 + 0.12 * eaPulse);
    vec3 eaGlow = eaShift * (0.20 + 0.16 * eaPulse) + vec3(1.00, 0.46, 0.76) * eaBand * (0.50 + 0.45 * eaLum) + vec3(1.00, 0.88, 0.36) * eaGold * (0.55 + 0.45 * eaLum);
    baseColor.rgb = eaTint * vColor.rgb + eaGlow * max(vColor.rgb, vec3(0.58, 0.50, 0.58));
  }
}
#endif
`,
    };
  }
}

function attachEnchantArmorShader(mat: StandardMaterial): void {
  if (mat.pluginManager?.getPlugin(EnchantArmorPlugin.Name)) return;
  new EnchantArmorPlugin(mat);
}

/**
 * Abyssal Vortex shader plugin for dropped Chaos Gems (`loot-chaos-gem`).
 * Strictly respects sprite transparency (`avRawAlpha < 0.45` discard).
 */
class AbyssalVortexPlugin extends MaterialPluginBase {
  static readonly Name = "AbyssalVortexGem";

  constructor(material: StandardMaterial) {
    super(material, AbyssalVortexPlugin.Name, 174, undefined, true, false);
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._enable(true);
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override getClassName(): string {
    return "AbyssalVortexPlugin";
  }

  override getUniforms() {
    return {
      externalUniforms: ["uVortexTime"],
    };
  }

  private bindUniforms(subMesh: SubMesh): void {
    subMesh.effect?.setFloat("uVortexTime", worldFogState.time);
  }

  override bindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindUniforms(subMesh);
  }

  override hardBindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindUniforms(subMesh);
  }

  override getCustomCode(shaderType: string, shaderLanguage = ShaderLanguage.GLSL) {
    if (shaderType !== "fragment" || shaderLanguage !== ShaderLanguage.GLSL) return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
uniform float uVortexTime;
`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
vec3 avRawRgb = vec3(0.0);
float avRawAlpha = 0.0;
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
avRawRgb = baseColor.rgb;
avRawAlpha = baseColor.a;
`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef DIFFUSE
if (avRawAlpha < 0.45) discard;
vec2 avP = vDiffuseUV - vec2(0.5, 0.5);
float avR = length(avP);
float avAng = atan(avP.y, avP.x);
float avSpiral = 0.5 + 0.5 * sin(avAng * 3.0 - avR * 18.0 + uVortexTime * 5.2);
float avRing = exp(-pow((avR - 0.24) * 9.0, 2.0));
float avCore = exp(-avR * 5.5);
float avPulse = 0.82 + 0.24 * sin(uVortexTime * 5.8);
vec3 avCol = mix(vec3(0.76, 0.14, 0.96), vec3(1.00, 0.20, 0.56), avSpiral);
baseColor.rgb = avRawRgb * (0.95 + 0.22 * avPulse) + avCol * (avSpiral * 0.36 + avRing * 0.48) + vec3(1.00, 0.86, 0.42) * avCore * 0.35;
#endif
`,
    };
  }
}

function attachAbyssalVortexShader(mat: StandardMaterial): void {
  if (mat.pluginManager?.getPlugin(AbyssalVortexPlugin.Name)) return;
  new AbyssalVortexPlugin(mat);
}

export function createActorFactory(
  textures: PreloadedEntityTextures,
  fireTint: (color: Color3, x: number, z: number) => void
) {
  const maxWorldZ = depth(MAP_MIN_ROW);
  const worldMaxX = isEditorMode ? 640 : PLAY_CHUNK_WIDTH;
  let minWorldZ = 24;
  function setMinWorldZ(z: number) {
    minWorldZ = Number.isFinite(z) ? z : 24;
  }
  const hpBarMatCache = new Map<string, StandardMaterial>();
  // Adaptive viewport-pooled compositor for NPC humans (<= 6 sheets total; Player keeps 1 dedicated ActorSheet).
  const npcSheetPool = new ActorSheetPool(HUMAN_ATLAS_URL, textures.baseHumanTex, 6);
  const enemyBuckets: Actor[][] = [];
  const enabledEnemies = new Set<Actor>();
  let nextActorUid = 1;

  const scratchTint = new Color3(1, 1, 1);

  function makeActorBatchMaterial(name: string, tex: Texture, enableEnchant = false): StandardMaterial {
    const m = new StandardMaterial(name, scene);
    m.diffuseTexture = tex;
    m.diffuseTexture.hasAlpha = true;
    m.alphaCutOff = 0.45;
    m.disableLighting = true;
    m.emissiveColor = Color3.White();
    m.specularColor = Color3.Black();
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
    attachGoldenMobShader(m);
    if (enableEnchant) attachEnchantArmorShader(m);
    attachWorldFog(m);
    return m;
  }

  interface BatchPair {
    readonly vis: ActorQuadBatch;
    readonly shad: ActorQuadBatch;
  }

  function makeBatchPair(baseName: string, mat: StandardMaterial, initialCap: number): BatchPair {
    return {
      vis: createActorQuadBatch(baseName, mat, false, true, initialCap, false),
      shad: createActorQuadBatch(baseName + "_Shadow", mat, true, false, Math.min(initialCap, 44), false),
    };
  }

  const heroMat = makeActorBatchMaterial("HeroBatchMat", textures.baseHumanTex, true);
  const heroPair = makeBatchPair("HeroBatch", heroMat, 2);
  const baseHumanPair = makeBatchPair(
    "HumanBaseBatch",
    makeActorBatchMaterial("HumanBaseMat", textures.baseHumanTex),
    32
  );
  const humanSlotPairs: BatchPair[] = Array.from({ length: npcSheetPool.maxSlots }, (_, idx) =>
    makeBatchPair(
      `HumanSquadBatch_${idx}`,
      makeActorBatchMaterial(`HumanSquadMat_${idx}`, npcSheetPool.getSlotTexture(idx)!, true),
      32
    )
  );
  const mobPairs = Object.fromEntries(
    SHARED_MOB_KINDS.map(kind => [
      kind,
      makeBatchPair(
        `MobBatch_${kind}`,
        makeActorBatchMaterial(`MobMat_${kind}`, textures.sharedMobTex[kind]!),
        kind === "goblin_trader" || kind === "trader_mule" ? 2 : 32
      ),
    ])
  ) as Record<(typeof SHARED_MOB_KINDS)[number], BatchPair>;

  // 1-draw-call ground oval ContactShadowBatch for visible overflow actors beyond the nearest 40 sun-shadow casters.
  const contactShadowTex = new DynamicTexture(
    "ActorContactShadowTex",
    { width: 64, height: 64 },
    scene,
    false,
    Texture.BILINEAR_SAMPLINGMODE
  );
  {
    contactShadowTex.hasAlpha = true;
    const g = contactShadowTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 64);
    const grad = g.createRadialGradient(32, 32, 3, 32, 32, 30);
    grad.addColorStop(0, "rgba(10, 12, 18, 0.40)");
    grad.addColorStop(0.55, "rgba(10, 12, 18, 0.25)");
    grad.addColorStop(0.85, "rgba(10, 12, 18, 0.08)");
    grad.addColorStop(1, "rgba(10, 12, 18, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    contactShadowTex.update(true);
  }
  const contactShadowMat = new StandardMaterial("ActorContactShadowMat", scene);
  contactShadowMat.diffuseTexture = contactShadowTex;
  contactShadowMat.diffuseTexture.hasAlpha = true;
  contactShadowMat.useAlphaFromDiffuseTexture = true;
  contactShadowMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  contactShadowMat.disableLighting = true;
  contactShadowMat.emissiveColor = Color3.White();
  contactShadowMat.specularColor = Color3.Black();
  contactShadowMat.disableDepthWrite = true;
  contactShadowMat.backFaceCulling = false;
  attachWorldFog(contactShadowMat);
  const contactShadowBatch = createActorQuadBatch(
    "ActorContactShadowBatch",
    contactShadowMat,
    false,
    false,
    128,
    true
  );
  const enchantTrails = createEnchantTrailSystem();
  const weaponCards = createWeaponCardSystem(enchantTrails);
  void weaponCards.preload();
  const backCards = createBackCardSystem(enchantTrails);
  void backCards.preload();

  // 1-draw-call HpBarBatch (4x4 solid white DynamicTexture + per-quad RGB ColorKind; damaged/leader/target/hero only).
  const hpWhiteTex = new DynamicTexture(
    "HpBarBatchWhiteTex",
    { width: 4, height: 4 },
    scene,
    false,
    Texture.NEAREST_SAMPLINGMODE
  );
  {
    hpWhiteTex.hasAlpha = false;
    const g = hpWhiteTex.getContext() as unknown as CanvasRenderingContext2D;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 4, 4);
    hpWhiteTex.update(true);
  }
  const hpBarBatchMat = new StandardMaterial("HpBarBatchMat", scene);
  hpBarBatchMat.diffuseTexture = hpWhiteTex;
  hpBarBatchMat.disableLighting = true;
  hpBarBatchMat.emissiveColor = Color3.White();
  hpBarBatchMat.specularColor = Color3.Black();
  hpBarBatchMat.backFaceCulling = false;
  attachWorldFog(hpBarBatchMat);
  const hpBarBatch = createActorQuadBatch("HpBarBatch", hpBarBatchMat, false, true, 128, true);

  const HP_BG_RGB = Color3.FromHexString("#141611");
  const HERO_BAR_RGB = Color3.FromHexString("#67dc72");
  const MOB_BAR_RGB = Object.fromEntries(
    (Object.keys(CREATURES) as MobKind[]).map(k => [k, Color3.FromHexString(CREATURES[k].barColor)])
  ) as Record<MobKind, Color3>;

  // 1-draw-call overhead NameTagBatch (cached 160x32 slots on a single 640x512 DynamicTexture) for
  // mutated wildlife prefixes & Bandit Leader names rendered directly above their HP bars.
  const TAG_COLS = 4;
  const TAG_ROWS = 16;
  const TAG_CELL_W = 160;
  const TAG_CELL_H = 32;
  const nameTagTex = new DynamicTexture(
    "OverheadNameTagTex",
    { width: TAG_COLS * TAG_CELL_W, height: TAG_ROWS * TAG_CELL_H },
    scene,
    false,
    Texture.NEAREST_SAMPLINGMODE
  );
  nameTagTex.hasAlpha = true;
  {
    const g = nameTagTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, TAG_COLS * TAG_CELL_W, TAG_ROWS * TAG_CELL_H);
    nameTagTex.update(true);
  }
  const nameTagMat = new StandardMaterial("OverheadNameTagMat", scene);
  nameTagMat.diffuseTexture = nameTagTex;
  nameTagMat.useAlphaFromDiffuseTexture = true;
  nameTagMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  nameTagMat.disableLighting = true;
  nameTagMat.emissiveColor = Color3.White();
  nameTagMat.specularColor = Color3.Black();
  nameTagMat.disableDepthWrite = true;
  nameTagMat.backFaceCulling = false;
  attachWorldFog(nameTagMat);
  const nameTagBatch = createActorQuadBatch("OverheadNameTagBatch", nameTagMat, false, false, 64, false);

  interface TagUv {
    u0: number;
    u1: number;
    vBot: number;
    vTop: number;
  }
  const nameTagCache = new Map<string, TagUv>();
  let nextNameTagSlot = 0;

  function getOverheadTagUv(text: string, colorHex: string): TagUv | null {
    const key = `${text}|${colorHex}`;
    const existing = nameTagCache.get(key);
    if (existing) return existing;
    if (nextNameTagSlot >= TAG_COLS * TAG_ROWS) return null;
    const slot = nextNameTagSlot++;
    const col = slot % TAG_COLS;
    const row = Math.floor(slot / TAG_COLS);
    const ox = col * TAG_CELL_W;
    const oy = row * TAG_CELL_H;
    const g = nameTagTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(ox, oy, TAG_CELL_W, TAG_CELL_H);
    g.font = "900 17px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 4;
    g.strokeStyle = "rgba(8, 6, 4, 0.96)";
    const cx = ox + TAG_CELL_W * 0.5;
    const cy = oy + TAG_CELL_H * 0.54;
    g.strokeText(text, cx, cy, TAG_CELL_W - 8);
    g.fillStyle = colorHex;
    g.fillText(text, cx, cy, TAG_CELL_W - 8);
    nameTagTex.update(true);
    const uv: TagUv = {
      u0: col / TAG_COLS,
      u1: (col + 1) / TAG_COLS,
      vTop: 1 - row / TAG_ROWS,
      vBot: 1 - (row + 1) / TAG_ROWS,
    };
    nameTagCache.set(key, uv);
    return uv;
  }

  // Zero-GC per-frame buffered render records (populated by `draw(...)` and flushed by `commitActorFrame(state)`).
  let bufCap = 256;
  const bufActors: Actor[] = new Array(bufCap);
  let bufCol = new Int16Array(bufCap);
  let bufRow = new Int8Array(bufCap);
  let bufTime = new Float64Array(bufCap);
  let bufDistSq = new Float32Array(bufCap);
  let bufSunShadow = new Uint8Array(bufCap);
  let enemyIdxBuf = new Int32Array(bufCap);
  let bufCount = 0;
  let frameDirty = false;
  let pendingState: RunState | null = null;
  let drawFrameStamp = 1;
  const actorFrameIndex = new WeakMap<Actor, { stamp: number; idx: number }>();

  const hordeStats: HordeStats = {
    visibleMobs: 0,
    visibleHumans: 0,
    sunShadowCasters: 0,
    contactShadows: 0,
    hpBars: 0,
  };

  function growRenderBuf(need: number) {
    while (bufCap < need) bufCap *= 2;
    const nc = new Int16Array(bufCap); nc.set(bufCol); bufCol = nc;
    const nr = new Int8Array(bufCap); nr.set(bufRow); bufRow = nr;
    const nt = new Float64Array(bufCap); nt.set(bufTime); bufTime = nt;
    const nd = new Float32Array(bufCap); nd.set(bufDistSq); bufDistSq = nd;
    const ns = new Uint8Array(bufCap); ns.set(bufSunShadow); bufSunShadow = ns;
    const ni = new Int32Array(bufCap); ni.set(enemyIdxBuf); enemyIdxBuf = ni;
  }

  function compareShadowCandidate(idxA: number, idxB: number): number {
    const diff = bufDistSq[idxA] - bufDistSq[idxB];
    if (diff !== 0) return diff;
    return bufActors[idxA].uid - bufActors[idxB].uid;
  }

  /** In-place zero-GC Quickselect partitioning the `k` nearest actors to `hero` into `indices[0..k-1]`. */
  function selectNearestK(indices: Int32Array, length: number, k: number): void {
    let left = 0;
    let right = length - 1;
    while (left < right) {
      const mid = (left + right) >>> 1;
      if (compareShadowCandidate(indices[mid], indices[left]) < 0) {
        const tmp = indices[left]; indices[left] = indices[mid]; indices[mid] = tmp;
      }
      if (compareShadowCandidate(indices[right], indices[left]) < 0) {
        const tmp = indices[left]; indices[left] = indices[right]; indices[right] = tmp;
      }
      if (compareShadowCandidate(indices[right], indices[mid]) < 0) {
        const tmp = indices[mid]; indices[mid] = indices[right]; indices[right] = tmp;
      }
      const pivotIdx = indices[mid];
      indices[mid] = indices[right];
      indices[right] = pivotIdx;
      let store = left;
      for (let i = left; i < right; i++) {
        if (compareShadowCandidate(indices[i], pivotIdx) < 0) {
          const tmp = indices[store];
          indices[store] = indices[i];
          indices[i] = tmp;
          store++;
        }
      }
      indices[right] = indices[store];
      indices[store] = pivotIdx;
      if (store === k) return;
      if (store < k) left = store + 1;
      else right = store - 1;
    }
  }

  function hasAnyEquipment(eq: EquippedMap): boolean {
    for (const k in eq) {
      if (eq[k as keyof EquippedMap]) return true;
    }
    return false;
  }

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
    exactX?: number;
    equipped?: EquippedMap;
    danger?: number;
    baseHp?: number;
    baseDmg?: number;
    speed?: number;
    aggro?: number;
    xp?: number;
    friendly?: boolean;
    registerBucket?: boolean;
    isLeader?: boolean;
    isBoss?: boolean;
    isStressMob?: boolean;
    level?: number;
    allocatedStats?: Actor["allocatedStats"];
    actorStats?: Actor["actorStats"];
    mutation?: Actor["mutation"];
    visualScale?: number;
    isTreasureMob?: boolean;
    packCount?: number;
  }): Actor {
    const def = CREATURES[options.kind];
    const spec = def.sheet;
    const isPlayer = options.name === "Player";
    let actorSheet: ActorSheet | null = null;
    if (options.kind === "human" && isPlayer) {
      actorSheet = new ActorSheet(options.name, HUMAN_ATLAS_URL);
      heroMat.diffuseTexture = actorSheet.texture;
      heroMat.diffuseTexture.hasAlpha = true;
    }
    const equipped = options.equipped ?? {};
    const equipStats = sumEquipmentStats(equipped);
    const level = Math.max(1, options.level ?? 1);
    const allocatedStats = options.allocatedStats ?? allocateNpcStatPoints(options.kind, level);
    const computed =
      options.actorStats ??
      (isPlayer
        ? undefined
        : computeNpcOrBeastStats({
            kind: options.kind,
            level,
            strength01: options.danger ?? 0.35,
            equipped,
            allocated: allocatedStats,
          }));
    const maxHp = computed ? computed.maxHp : (options.baseHp ?? 300) + equipStats.hp;
    const maxEp = computed ? computed.maxEp : 50 + equipStats.ep;
    const rawX = options.exactX !== undefined ? options.exactX : road(options.row) + (options.offsetX ?? 0);
    const x = Math.max(36, Math.min(worldMaxX - 36, rawX));
    const actor: Actor = {
      uid: nextActorUid++,
      name: options.name,
      kind: options.kind,
      spec,
      sheet: actorSheet,
      equipped,
      ...(isPlayer ? { equippedEnchants: {} } : {}),
      equipStats,
      cell: -1,
      spawnRow: options.row,
      provokedUntil: 0,
      offsetX: options.offsetX ?? 0,
      danger: options.danger ?? 0,
      baseHp: options.baseHp ?? Math.max(30, maxHp - equipStats.hp),
      baseDmg:
        options.baseDmg ??
        (computed ? Math.round((computed.minBasicAtkDmg + computed.maxBasicAtkDmg) * 0.5) : 10),
      baseSpeed: options.speed ?? (computed ? Math.round(computed.moveSpeed) : 48),
      aggro: options.aggro ?? 105,
      xpReward: options.xp ?? 20,
      x,
      z: depth(options.row),
      hp: maxHp,
      maxHp,
      level,
      ep: maxEp,
      maxEp,
      allocatedStats,
      actorStats: computed,
      stunUntil: 0,
      slowUntil: 0,
      slowFactor: 1,
      dotUntil: 0,
      dotDps: 0,
      dotKind: null,
      dotNextTickAt: 0,
      dotSource: null,
      specialReadyAt: 1.4 + Math.random() * 2.4,
      rangedReadyAt: 0.5 + Math.random() * 0.9,
      specialCast: null,
      mutation: options.mutation ?? null,
      visualScale: options.visualScale ?? 1,
      isTreasureMob: Boolean(options.isTreasureMob),
      treasureAnnounced: false,
      packCount: options.packCount ?? 1,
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
      ...(options.isLeader ? { isLeader: true } : {}),
      ...(options.isBoss ? { isBoss: true } : {}),
      ...(options.isStressMob ? { isStressMob: true } : {}),
      ...(options.kind === "human" && !isPlayer
        ? { skinTone: Math.floor(Math.random() * HUMAN_SKIN_TONE_COUNT) }
        : {}),
    };
    if (options.registerBucket) {
      syncEnemyBucket(actor);
    }
    return actor;
  }

  function disableOffscreenEnemy(a: Actor, releaseSheet = false) {
    enabledEnemies.delete(a);
    if (releaseSheet && a.kind === "human" && !a.sheet) {
      npcSheetPool.release(a);
    }
  }

  function disposeActor(a: Actor) {
    a.disposed = true;
    removeEnemyBucket(a);
    if (a.kind === "human" && !a.sheet) {
      npcSheetPool.release(a);
    }
    a.sheet?.dispose();
  }

  function pose(a: Actor, action: Action, t: number) {
    if (a.action !== action) {
      a.action = action;
      a.start = t;
      a.animPhase = 0;
    }
  }

  function canActorFlyOverWater(a: Actor): boolean {
    return Boolean(a.kind === "human" && a.hp > 0 && a.equipped.wings && (ITEMS[a.equipped.wings]?.star ?? 0) >= 2);
  }

  function move(a: Actor, x: number, z: number, speed: number, dt: number): boolean {
    const dx = x - a.x;
    const dz = z - a.z;
    const d = Math.hypot(dx, dz * Math.SQRT1_2);
    if (d < 0.25) return false;
    const step = Math.min(1, (speed * dt) / d);
    const maxZ = isEditorMode ? maxWorldZ - 24 : Number.POSITIVE_INFINITY;
    a.dir = face(dx, dz);
    const rawX = Math.max(24, Math.min(worldMaxX - 24, a.x + dx * step));
    const rawZ = Math.max(minWorldZ, Math.min(maxZ, a.z + dz * step));
    const safePos = canActorFlyOverWater(a) ? { x: rawX, z: rawZ } : resolveWaterWalkable(a.x, a.z, rawX, rawZ);
    a.x = safePos.x;
    a.z = safePos.z;
    if (a.zBucket !== undefined) syncEnemyBucket(a);
    return true;
  }

  function beginActorFrame(): void {
    bufCount = 0;
    frameDirty = true;
    drawFrameStamp++;
  }

  function draw(a: Actor, t: number, state: RunState, dtStep = 0) {
    if (a.disposed) return;
    if (a.isAmbushHidden && a.hp > 0) {
      if (a.zBucket !== undefined) enabledEnemies.delete(a);
      return;
    }
    const z = a.z;
    const clip = a.spec.clips[a.action];
    if (a.action === "move" && dtStep > 0) {
      a.animPhase += dtStep * clip.fps * a.animScale;
    }
    const dzScreen = Math.abs(z - state.lastCamZ) * Math.SQRT1_2;
    const orthoTop = actorViewTop();
    const isPooledHuman = a.kind === "human" && !a.sheet;
    if (isPooledHuman && dzScreen > orthoTop + 420) {
      npcSheetPool.release(a);
    }

    const inView = a === state.hero || dzScreen <= orthoTop + 260;
    if (!inView) {
      if (a.zBucket !== undefined) enabledEnemies.delete(a);
      return;
    }
    if (a.zBucket !== undefined) enabledEnemies.add(a);
    if (a.hp <= 0 && baseSpecies(a.kind) === "chicken") return;

    const step = a.action === "move" ? Math.floor(a.animPhase) : Math.floor((t - a.start) * clip.fps);
    const wingDefDraw = a.kind === "human" && a.hp > 0 && a.equipped.wings ? ITEMS[a.equipped.wings] : undefined;
    const isWingFloatingDraw = Boolean(wingDefDraw && wingDefDraw.star >= 2);
    const fastFlight = isWingFloatingDraw && Boolean(a.sprinting || (a.actorStats && a.actorStats.moveSpeed >= 122));
    const column =
      a.action === "move" && isWingFloatingDraw
        ? fastFlight
          ? 1
          : 3
        : clip.column + (a.hp > 0 ? step % clip.count : Math.min(step, clip.count - 1));
    const row = DIR_ROW_MAP[a.dir];
    const safeRow = row !== undefined ? row : 2;
    a.cell = safeRow * a.spec.cols + column;

    pendingState = state;
    frameDirty = true;

    let slot = actorFrameIndex.get(a);
    let idx: number;
    if (slot && slot.stamp === drawFrameStamp) {
      idx = slot.idx;
    } else {
      if (bufCount >= bufCap) growRenderBuf(bufCount + 1);
      idx = bufCount++;
      if (slot) {
        slot.stamp = drawFrameStamp;
        slot.idx = idx;
      } else {
        actorFrameIndex.set(a, { stamp: drawFrameStamp, idx });
      }
    }
    bufActors[idx] = a;
    bufCol[idx] = column;
    bufRow[idx] = safeRow;
    bufTime[idx] = t;
  }

  let hordeModeLatched = false;
  let hordeModeHoldUntil = 0;
  let heroPreview: HeroPreviewRenderer | null = null;
  let previewHeroProxy: Actor | null = null;

  function setHeroPreview(preview: HeroPreviewRenderer | null): void {
    heroPreview = preview;
  }

  function commitActorFrame(state: RunState): void {
    const n = bufCount;
    let capturedHeroPreview = false;

    heroPair.vis.begin();
    heroPair.shad.begin();
    baseHumanPair.vis.begin();
    baseHumanPair.shad.begin();
    for (let i = 0; i < humanSlotPairs.length; i++) {
      humanSlotPairs[i].vis.begin();
      humanSlotPairs[i].shad.begin();
    }
    for (let i = 0; i < SHARED_MOB_KINDS.length; i++) {
      const pair = mobPairs[SHARED_MOB_KINDS[i]];
      pair.vis.begin();
      pair.shad.begin();
    }
    contactShadowBatch.begin();
    hpBarBatch.begin();
    nameTagBatch.begin();
    weaponCards.begin(state.time);
    backCards.begin(state.time);
    const mainEl = (beginActorFrame as { _main?: Element | null })._main ?? ((beginActorFrame as { _main?: Element | null })._main = document.querySelector("main"));
    const invOpenNow = Boolean(mainEl?.classList.contains("inv-open"));
    const landscapeNow = Boolean(mainEl?.classList.contains("landscape"));
    enchantTrails.updateAndBegin(state.time, invOpenNow);

    const hero = state.hero;
    const preview = DEV_SANDBOX_DEFAULT && state.mode === "dev" && hero.hp > 0 && !invOpenNow ? state.devBot : undefined;
    const bodyTexture = preview?.texture ?? hero.sheet?.texture ?? textures.baseHumanTex;
    if (heroMat.diffuseTexture !== bodyTexture) heroMat.diffuseTexture = bodyTexture;
    const heroX = hero.x;
    const heroZ = hero.z;
    const priorityTarget = state.priorityTarget;
    const heroInvuln = hasBuff(state, "invuln");

    let visibleMobs = 0;
    let visibleHumans = 0;
    let dressedHumans = 0;
    let leader1: Actor | null = null;
    let leader2: Actor | null = null;
    let leader1Score = -Infinity;
    let leader2Score = -Infinity;

    let mandatoryCasters = 0;
    let enemyCasterCount = 0;
    let anyStressMobVisible = false;

    for (let i = 0; i < n; i++) {
      const a = bufActors[i];
      const isHero = a === hero;
      const isTrader = a === state.goblinTrader || a === state.traderMule;
      if (a.isStressMob && a.hp > 0) anyStressMobVisible = true;

      if (!isHero && !a.friendly && a.hp > 0) {
        visibleMobs++;
      }
      if (!isHero && a.kind === "human" && !a.sheet) {
        if (a.hp > 0) visibleHumans++;
        if (hasAnyEquipment(a.equipped)) {
          dressedHumans++;
          // Reserve unique 8 MB Leader slots 4..5 strictly for actual Leaders or the hero's priorityTarget
          // so dying fodder grunts never trigger 2592x768 gl.texImage2D re-uploads in 60-mob hordes.
          if (a === priorityTarget || a.isLeader || a.isTreasureMob) {
            const score =
              (a === priorityTarget ? 1000 : 0) +
              (a.isTreasureMob ? 750 : 0) +
              (a.isLeader ? 500 : 0) +
              a.danger -
              a.uid * 1e-6;
            if (score > leader1Score) {
              leader2 = leader1;
              leader2Score = leader1Score;
              leader1 = a;
              leader1Score = score;
            } else if (score > leader2Score) {
              leader2 = a;
              leader2Score = score;
            }
          }
        }
      }

      if (isHero || isTrader) {
        bufSunShadow[i] = 1;
        mandatoryCasters++;
      } else {
        bufSunShadow[i] = 0;
        const dx = a.x - heroX;
        const dz = (a.z - heroZ) * Math.SQRT1_2;
        bufDistSq[i] = dx * dx + dz * dz;
        enemyIdxBuf[enemyCasterCount++] = i;
      }
    }

    // Hysteresis latch: prevents 6 <-> 7 dressed-human oscillation in 60-mob packs from thrashing 8 MB `2592x768` sheet uploads!
    if (dressedHumans > npcSheetPool.maxSlots || visibleMobs >= 16 || anyStressMobVisible) {
      hordeModeLatched = true;
      hordeModeHoldUntil = state.time + 3.5;
    } else if (hordeModeLatched && dressedHumans <= 3 && visibleMobs <= 8 && state.time >= hordeModeHoldUntil) {
      hordeModeLatched = false;
    }
    const hordeMode = hordeModeLatched;
    const enemyShadowBudget = Math.max(0, MAX_ACTOR_SUN_SHADOWS - mandatoryCasters);
    if (enemyCasterCount <= enemyShadowBudget) {
      for (let j = 0; j < enemyCasterCount; j++) {
        bufSunShadow[enemyIdxBuf[j]] = 1;
      }
    } else if (enemyShadowBudget > 0) {
      selectNearestK(enemyIdxBuf, enemyCasterCount, enemyShadowBudget);
      for (let j = 0; j < enemyShadowBudget; j++) {
        bufSunShadow[enemyIdxBuf[j]] = 1;
      }
    }

    let sunShadowCasters = 0;
    let contactShadows = 0;
    let hpBars = 0;
    const cScale = getCreatureScaleInfo();
    const devCScaleActive = cScale.creatureTexelPx !== cScale.worldTexelPx;

    for (let i = 0; i < n; i++) {
      const a = bufActors[i];
      const t = bufTime[i];
      const col = bufCol[i];
      const trial = a === hero ? preview : undefined;
      const safeRow = trial?.facing ?? bufRow[i];
      const spec = a.spec;
      const x = a.x;
      const z = a.z;
      const y = height(x, z);

      const tie01 = (a.uid * 0.6180339) % 1;
      const zTie = z + tie01 * 0.04;
      const applyCScale = devCScaleActive && (cScale.scope === "all" || a.kind !== "human");
      const baseVScale = a.visualScale ?? 1;
      // Quantize scaled actors to exact integer physical pixels per sprite texel so pixels never jumble.
      const vScale = (applyCScale
        ? Math.max(1, Math.round(baseVScale * cScale.creatureTexelPx)) / cScale.worldTexelPx
        : baseVScale) * (trial?.scale ?? 1);
      const halfW = spec.cardSize * 0.5 * vScale;
      const halfH = halfW * Math.SQRT2;
      const wingDefRender = !trial && a.kind === "human" && a.hp > 0 && a.equipped.wings ? ITEMS[a.equipped.wings] : undefined;
      const floatWingStar = wingDefRender && wingDefRender.star >= 2 ? wingDefRender.star : 0;
      const hoverLift =
        floatWingStar >= 2
          ? ((floatWingStar >= 3 ? 9.5 : 6.4) + Math.sin(t * 2.7 + a.uid * 1.3) * 1.65) * vScale
          : 0;
      const extraLift =
        (a.action === "death" ? (spec.deathLiftY ?? 0) : a.action === "attack2" ? (spec.atk2LiftY ?? 0) : 0) * vScale +
        hoverLift;
      const centerY = y + spec.footY * vScale + extraLift;
      let x0 = x - halfW;
      let x1 = x + halfW;
      let y0 = centerY - halfH;
      let y1 = centerY + halfH;
      let wepX = x;
      let wepY = y;
      if (applyCScale && pixelsPerUnit > 0) {
        const ppu = pixelsPerUnit;
        const snappedX0 = Math.round(x0 * ppu) / ppu;
        const dxSnap = snappedX0 - x0;
        x0 = snappedX0;
        x1 = snappedX0 + halfW * 2;
        const rawScrBot = (y0 + zTie) * Math.SQRT1_2;
        const snappedScrBot = Math.round(rawScrBot * ppu) / ppu;
        const newY0 = snappedScrBot * Math.SQRT2 - zTie;
        const dySnap = newY0 - y0;
        y0 = newY0;
        y1 = newY0 + halfH * 2;
        wepX = x + dxSnap;
        wepY = y + dySnap;
      }

      const invCols = 1 / spec.cols;
      const u0 = trial ? 0 : col * invCols;
      const u1 = trial ? 1 : (col + 1) * invCols;
      const vBot = (7 - safeRow) * 0.125;
      const vTop = (8 - safeRow) * 0.125;

      fireTint(scratchTint, x, z);
      const envR = scratchTint.r;
      const envG = scratchTint.g;
      const envB = scratchTint.b;
      let r = envR;
      let g = envG;
      let b = envB;
      if (a.hp > 0 && a.kind === "lantern_shroom") {
        // Bioluminescent Lantern Shroom softly self-illuminates with warm golden light at night.
        r = Math.max(r, 1.05);
        g = Math.max(g, 0.92);
        b = Math.max(b, 0.62);
      }
      if (a.hp > 0) {
        if (!a.isTreasureMob && a.mutation) {
          const mutStrength = 0.72 + a.mutation.star * 0.14;
          if (a.mutation.kind === "rabid") {
            // Vivid blood-crimson recolor for Rabid / Frenzied beasts.
            r = Math.min(1.48, r * (1.16 + 0.18 * mutStrength));
            g *= 1 - 0.34 * mutStrength;
            b *= 1 - 0.38 * mutStrength;
          } else if (a.mutation.kind === "hardened") {
            // Cool forged iron-slate blue recolor for Hardened / Ironhide beasts.
            r *= 1 - 0.28 * mutStrength;
            g *= 1 - 0.1 * mutStrength;
            b = Math.min(1.45, b * (1.16 + 0.18 * mutStrength));
          } else if (a.mutation.kind === "spitter") {
            // Toxic emerald-green recolor for Venom / Spitter beasts.
            r *= 1 - 0.32 * mutStrength;
            g = Math.min(1.48, g * (1.16 + 0.18 * mutStrength));
            b *= 1 - 0.26 * mutStrength;
          } else if (a.mutation.kind === "alpha") {
            // Rich russet-bronze coat recolor (paired with larger Alpha scale).
            r = Math.min(1.36, r * (1.1 + 0.12 * mutStrength));
            g *= 1 - 0.04 * mutStrength;
            b *= 1 - 0.28 * mutStrength;
          }
        }
        if (t < a.stunUntil) {
          const daze = 0.18 + 0.14 * Math.sin(t * 26);
          r = Math.min(1.4, r + daze);
          g = Math.min(1.36, g + daze * 0.95);
          b = Math.min(1.3, b + daze * 0.7);
        } else if (t < a.slowUntil) {
          r *= 0.72;
          g = Math.min(1.24, g * 0.96 + 0.08);
          b = Math.min(1.38, b + 0.34);
        }
        if (t < a.dotUntil && a.dotKind) {
          const dotPulse = 0.1 + 0.08 * Math.sin(t * 14);
          if (a.dotKind === "venom") {
            r *= 0.84;
            g = Math.min(1.34, g + dotPulse * 1.4);
            b *= 0.82;
          } else {
            r = Math.min(1.38, r + dotPulse * 1.45);
            g *= 0.84;
            b *= 0.8;
          }
        }
      }
      if (t < a.hitFlashUntil) {
        r = Math.min(1.35, r + 0.55);
        g *= 0.45;
        b *= 0.42;
      }
      if (a === hero && heroInvuln) {
        const shimmer = 0.22 + 0.22 * Math.sin(t * 18);
        r = Math.min(1.35, r + shimmer);
        g = Math.min(1.25, g + shimmer * 0.92);
        b = Math.min(1.15, b + shimmer * 0.65);
      }
      const rawWepR = r;
      const rawWepG = g;
      const rawWepB = b;
      if (a.isTreasureMob) {
        if (a.hp <= 0) {
          r *= 0.82;
          g *= 0.82;
          b *= 0.82;
        }
        // Encode per-quad Mu Online 24k Golden Shader flag (`vColor.r > 3.0`) while preserving dynamic lighting/flash tint.
        r = Math.min(1.8, Math.max(0, r)) + 4.0;
      }

      let pair: BatchPair;
      if (a.sheet) {
        pair = heroPair;
      } else if (a.kind === "human") {
        const isLeader = a === leader1 || a === leader2;
        const slotIdx = npcSheetPool.resolveSheetSlot(a, hordeMode, isLeader);
        pair = slotIdx >= 0 ? humanSlotPairs[slotIdx] : baseHumanPair;
      } else {
        pair = mobPairs[a.kind];
      }

      // Keep the inventory mirror on the equipped sheet and its original card bounds.
      const previewFrame = trial?.frames[safeRow];
      const drawHalf = previewFrame ? previewFrame.width * vScale * 0.5 : halfW;
      const drawLeft = previewFrame ? wepX - drawHalf : x0;
      const drawRight = previewFrame ? wepX + drawHalf : x1;
      const drawBottom = previewFrame ? wepY + previewFrame.bottom * vScale * Math.SQRT2 : y0;
      const drawTop = previewFrame ? drawBottom + drawHalf * 2 * Math.SQRT2 : y1;
      pair.vis.pushUpright(drawLeft, drawRight, drawBottom, drawTop, zTie, u0, u1, vBot, vTop, r, g, b);

      const captureHeroNow = a === hero && heroPreview !== null && heroPreview.isActive();

      if (!trial && a.kind === "human" && a.hp > 0 && (a.equipped.weapon1 || a.equipped.weapon2)) {
        weaponCards.pushActorWeapons({
          actor: a,
          isHero: a === hero,
          safeRow,
          col,
          t,
          x: wepX,
          y: wepY,
          zTie,
          vScale,
          extraLift,
          r: rawWepR,
          g: rawWepG,
          b: rawWepB,
          castSunShadow: bufSunShadow[i] === 1,
          state,
        });
      }
      if (!trial && a.kind === "human" && a.hp > 0 && (a.equipped.back || a.equipped.wings)) {
        backCards.pushActorBackGear({
          actor: a,
          isHero: a === hero,
          safeRow,
          col,
          t,
          x: wepX,
          y: wepY,
          zTie,
          vScale,
          extraLift,
          r: rawWepR,
          g: rawWepG,
          b: rawWepB,
          castSunShadow: bufSunShadow[i] === 1,
          state,
        });
      }

      if (captureHeroNow && heroPreview) {
        capturedHeroPreview = true;
        // Owner confirmed: lock Inventory character preview strictly to direct front view (South = 2) in calm idle pose (never sync combat/walk animations).
        const previewSafeRow = 2;
        const previewCol = 0;
        const previewLift = hoverLift;
        const previewCenterY = wepY + spec.footY * vScale + previewLift;
        const previewY0 = previewCenterY - halfH;
        const previewY1 = previewCenterY + halfH;
        if (!previewHeroProxy) previewHeroProxy = { ...a };
        previewHeroProxy.uid = a.uid;
        previewHeroProxy.kind = a.kind;
        previewHeroProxy.spec = a.spec;
        previewHeroProxy.equipped = a.equipped;
        previewHeroProxy.equippedEnchants = a.equippedEnchants;
        previewHeroProxy.equippedQualities = a.equippedQualities;
        previewHeroProxy.hp = a.maxHp;
        previewHeroProxy.maxHp = a.maxHp;
        previewHeroProxy.action = "idle";
        previewHeroProxy.dir = "south";
        previewHeroProxy.sprinting = false;
        previewHeroProxy.lastSwing = null;
        previewHeroProxy.specialCast = null;
        previewHeroProxy.start = 0;
        previewHeroProxy.x = wepX;
        previewHeroProxy.z = zTie;
        // Compensate for levitation hoverLift & grand 2★–3★ wing arch height so floating winged Bots stay centered in preview.
        const wingStar = wingDefRender ? wingDefRender.star : -1;
        const wingFrameShift =
          wingStar >= 3
            ? hoverLift * 0.82 + 11.5 * vScale
            : wingStar === 2
              ? hoverLift * 0.82 + 8.0 * vScale
              : wingStar === 1
                ? 3.0 * vScale
                : wingStar === 0
                  ? 1.5 * vScale
                  : 0;
        const previewAnchorY = wepY + wingFrameShift;
        heroPreview.beginCapture({
          anchorX: wepX,
          anchorY: previewAnchorY,
          anchorZ: zTie,
          vScale,
          safeRow: previewSafeRow,
          col: previewCol,
          bodyX0: x0,
          bodyX1: x1,
          bodyY0: previewY0,
          bodyY1: previewY1,
          envR,
          envG,
          envB,
          heroR: envR,
          heroG: envG,
          heroB: envB,
        });
        if (a.hp > 0 && (a.equipped.weapon1 || a.equipped.weapon2)) {
          weaponCards.pushActorWeapons({
            actor: previewHeroProxy,
            isHero: true,
            safeRow: previewSafeRow,
            col: previewCol,
            t,
            x: wepX,
            y: wepY,
            zTie,
            vScale,
            extraLift: previewLift,
            r: envR,
            g: envG,
            b: envB,
            castSunShadow: false,
            state,
            previewSink: heroPreview.weaponSink,
            previewOnly: true,
          });
        }
        if (a.hp > 0 && (a.equipped.back || a.equipped.wings)) {
          backCards.pushActorBackGear({
            actor: previewHeroProxy,
            isHero: true,
            safeRow: previewSafeRow,
            col: previewCol,
            t,
            x: wepX,
            y: wepY,
            zTie,
            vScale,
            extraLift: previewLift,
            r: envR,
            g: envG,
            b: envB,
            castSunShadow: false,
            state,
            previewSink: heroPreview.backSink,
            previewGlowSink: heroPreview.wingGlowSink,
            previewOnly: true,
          });
        }
      }
      if (
        !trial &&
        a.kind === "human" &&
        a.hp > 0 &&
        a.equippedEnchants &&
        (a === hero || Boolean(a.isBoss) || a === leader1 || a === leader2)
      ) {
        const ae = a.equippedEnchants;
        const hasBackOrWingTrail = (ae.wings ?? 0) >= 1 || (ae.back ?? 0) >= 1;
        const armorMult = (a === hero ? 1.0 : 0.5) * (hasBackOrWingTrail ? 0.42 : 1.0);
        const baseZ = zTie - 1.4;
        if (ae.head && ae.head >= 1) {
          enchantTrails.emitSource(a.uid * 16 + 7, wepX, wepY + 55 * Math.SQRT2 * vScale + extraLift, baseZ, ae.head, 4.0 * vScale, 0.55 * armorMult);
        }
        if (ae.shoulders && ae.shoulders >= 1) {
          enchantTrails.emitSource(a.uid * 16 + 8, wepX, wepY + 45 * Math.SQRT2 * vScale + extraLift, baseZ, ae.shoulders, 6.5 * vScale, 0.55 * armorMult);
        }
        if (ae.chest && ae.chest >= 1) {
          enchantTrails.emitSource(a.uid * 16 + 9, wepX, wepY + 35 * Math.SQRT2 * vScale + extraLift, baseZ, ae.chest, 6.0 * vScale, 0.65 * armorMult);
        }
        if (ae.gloves && ae.gloves >= 1) {
          enchantTrails.emitSource(a.uid * 16 + 10, wepX, wepY + 29 * Math.SQRT2 * vScale + extraLift, baseZ, ae.gloves, 7.5 * vScale, 0.50 * armorMult);
        }
        if (ae.pants && ae.pants >= 1) {
          enchantTrails.emitSource(a.uid * 16 + 11, wepX, wepY + 19 * Math.SQRT2 * vScale + extraLift, baseZ, ae.pants, 5.5 * vScale, 0.55 * armorMult);
        }
        if (ae.boots && ae.boots >= 1) {
          enchantTrails.emitSource(a.uid * 16 + 12, wepX, wepY + 6 * Math.SQRT2 * vScale + extraLift, baseZ, ae.boots, 5.5 * vScale, 0.60 * armorMult);
        }
      }

      if (!trial && a === hero && a.hp > 0 && a.equippedQualities) {
        const q = a.equippedQualities;
        const k = -(a.uid * 16 + 32);
        const unit = Math.SQRT2 * vScale;
        const z = zTie - 1.8;
        const emit = (slot: keyof typeof q, offset: number, height: number, radius: number, dx = 0) => {
          const grade = q[slot] ?? 1;
          if (grade > 1 && a.equipped?.[slot]) enchantTrails.emitQuality(k - offset, wepX + dx * vScale, wepY + height * unit + extraLift, z, grade, radius * vScale);
        };
        emit("head",1,55,5); emit("shoulders",2,45,7); emit("chest",3,35,7);
        emit("gloves",4,29,8); emit("pants",5,19,6); emit("boots",6,6,6);
        // Weapons and back gear emit from their own animated geometry.
      }

      if (bufSunShadow[i] === 1) {
        pair.shad.pushShadowUpright(drawLeft, drawRight, drawBottom, drawTop, zTie, u0, u1, vBot, vTop);
        sunShadowCasters++;
      } else {
        const csHalfW = spec.cardSize * 0.22 * vScale;
        const csHalfZ = spec.cardSize * 0.11 * Math.SQRT2 * vScale;
        const csCenterZ = z + csHalfZ * 0.22;
        const csY = y + 0.08 + tie01 * 0.015;
        contactShadowBatch.pushFlatOval(
          x - csHalfW,
          x + csHalfW,
          csY,
          csCenterZ - csHalfZ,
          csCenterZ + csHalfZ
        );
        contactShadows++;
      }

      const isHero = a === hero;
      const isCastingSpecial = Boolean(a.specialCast && t < a.specialCast.fireAt);
      const showBar =
        a.hp > 0 &&
        (isHero ||
          (!a.friendly &&
            (a.hp < a.maxHp ||
              a === priorityTarget ||
              Boolean(a.isTestDummy) ||
              Boolean(a.isLeader) ||
              Boolean(a.isTreasureMob) ||
              Boolean(a.mutation) ||
              isCastingSpecial)));
      if (showBar) {
        hpBars++;
        const barCenterY = y + spec.barY * vScale;
        // Dev 3D camera: keep bars/tags at their normal on-screen size (1 when the 3D camera is off).
        const ls = labelScaleAt(x, barCenterY, z);
        // Disjoint depth buckets (step 0.14 > 0.09 gap) prevent fill/bg Z-fighting even on 16-bit mobile depth buffers.
        const barBucketOff = (a.uid & 15) * 0.14;
        const zBar = z - 0.8 - barBucketOff;
        const zFill = zBar - 0.09;
        hpBarBatch.pushColorRect(
          x - 13 * ls,
          x + 13 * ls,
          barCenterY - 2.5 * ls,
          barCenterY + 2.5 * ls,
          zBar,
          HP_BG_RGB.r,
          HP_BG_RGB.g,
          HP_BG_RGB.b
        );
        const ratio = Math.max(0, Math.min(1, a.hp / Math.max(1, a.maxHp)));
        if (ratio > 0) {
          const fillRgb = isHero
            ? HERO_BAR_RGB
            : a.isTreasureMob
              ? { r: 1.0, g: 0.85, b: 0.22 }
              : MOB_BAR_RGB[a.kind];
          hpBarBatch.pushColorRect(
            x - 12 * ls,
            x + (-12 + 24 * ratio) * ls,
            barCenterY - 1.5 * ls,
            barCenterY + 1.5 * ls,
            zFill,
            fillRgb.r,
            fillRgb.g,
            fillRgb.b
          );
        }
        const showHeroEpBar = isHero && landscapeNow;
        if (showHeroEpBar) {
          const epBarY = barCenterY - 4.2 * ls;
          hpBarBatch.pushColorRect(
            x - 13 * ls,
            x + 13 * ls,
            epBarY - 1.7 * ls,
            epBarY + 1.7 * ls,
            zBar,
            0.06,
            0.08,
            0.14
          );
          const epRatio = Math.max(0, Math.min(1, state.ep / Math.max(1, state.maxEp)));
          if (epRatio > 0) {
            hpBarBatch.pushColorRect(
              x - 12 * ls,
              x + (-12 + 24 * epRatio) * ls,
              epBarY - 1.0 * ls,
              epBarY + 1.0 * ls,
              zFill,
              0.2,
              0.72,
              1.0
            );
          }
        }
        if (isCastingSpecial && a.specialCast) {
          const castProg = Math.max(
            0.03,
            Math.min(1, (t - a.specialCast.startedAt) / Math.max(0.1, a.specialCast.duration))
          );
          const cBarY = barCenterY - (showHeroEpBar ? 7.4 : 5.2) * ls;
          hpBarBatch.pushColorRect(x - 13 * ls, x + 13 * ls, cBarY - 1.6 * ls, cBarY + 1.6 * ls, zBar, 0.08, 0.04, 0.04);
          hpBarBatch.pushColorRect(
            x - 12 * ls,
            x + (-12 + 24 * castProg) * ls,
            cBarY - 0.9 * ls,
            cBarY + 0.9 * ls,
            zFill,
            1.0,
            0.34 + castProg * 0.42,
            0.22
          );
        }
        // Overhead tag directly above HP bar for Mutated beasts, Bandit Leaders, and Golden Lucky Mobs.
        if (!isHero) {
          let tagText = "";
          let tagColor = "#ffe27a";
          if (a.isTestDummy) {
            tagText = "Test Dummy";
            tagColor = "#a8e6ff";
          } else if (a.isTreasureMob) {
            tagText = "Golden";
            tagColor = "#ffe36e";
          } else if (a.mutation) {
            tagText = a.mutation.prefix;
            tagColor =
              a.mutation.kind === "rabid"
                ? "#ff7a70"
                : a.mutation.kind === "hardened"
                  ? "#93ceff"
                  : a.mutation.kind === "spitter"
                    ? "#78f084"
                    : "#f8c860";
          } else if (a.kind === "human" && a.isLeader) {
            tagText = a.name.replace(/\s+\d+$/, "");
            tagColor = "#ffd96a";
          }
          if (tagText) {
            const uv = getOverheadTagUv(tagText, tagColor);
            if (uv) {
              const tagHalfW = 36 * ls;
              const tagH = 14.4 * Math.SQRT2 * ls;
              const tagY0 = barCenterY + 2.8 * ls;
              nameTagBatch.pushUpright(
                x - tagHalfW,
                x + tagHalfW,
                tagY0,
                tagY0 + tagH,
                zFill - 0.04,
                uv.u0,
                uv.u1,
                uv.vBot,
                uv.vTop,
                1,
                1,
                1
              );
            }
          }
        }
      }
    }

    heroPair.vis.commit();
    heroPair.shad.commit();
    baseHumanPair.vis.commit();
    baseHumanPair.shad.commit();
    for (let i = 0; i < humanSlotPairs.length; i++) {
      humanSlotPairs[i].vis.commit();
      humanSlotPairs[i].shad.commit();
    }
    for (let i = 0; i < SHARED_MOB_KINDS.length; i++) {
      const pair = mobPairs[SHARED_MOB_KINDS[i]];
      pair.vis.commit();
      pair.shad.commit();
    }
    contactShadowBatch.commit();
    hpBarBatch.commit();
    nameTagBatch.commit();
    weaponCards.commit();
    backCards.commit();
    enchantTrails.commit();
    if (capturedHeroPreview && heroPreview) {
      heroPreview.render(
        state.paused ? performance.now() * 0.001 : worldFogState.time,
        backCards.getAtlasSource(),
        weaponCards.getAtlasSource(),
        hero.equipped,
        hero.equippedEnchants ?? {}
      );
    }

    hordeStats.visibleMobs = visibleMobs;
    hordeStats.visibleHumans = visibleHumans;
    hordeStats.sunShadowCasters = sunShadowCasters;
    hordeStats.contactShadows = contactShadows;
    hordeStats.hpBars = hpBars;

    for (let i = 0; i < n; i++) {
      (bufActors as (Actor | undefined)[])[i] = undefined;
    }
    bufCount = 0;
    frameDirty = false;
    drawFrameStamp++;
  }

  // Fallback flush if any caller (e.g. startup shader pre-warm) invokes `draw(...)` followed directly by `scene.render()`.
  scene.onBeforeRenderObservable.add(() => {
    if (frameDirty && pendingState) {
      commitActorFrame(pendingState);
    }
  });

  function getHordeStats(): Readonly<HordeStats> {
    return hordeStats;
  }

  return {
    npcSheetPool,
    enemyBuckets,
    enabledEnemies,
    syncEnemyBucket,
    disableOffscreenEnemy,
    getHpBarMat,
    setHeroPreview,
    makeActor,
    disposeActor,
    pose,
    move,
    draw,
    beginActorFrame,
    commitActorFrame,
    getHordeStats,
    setMinWorldZ,
    preloadWeaponCards: () => Promise.all([weaponCards.preload(), backCards.preload()]).then(() => {}),
    rebaseWeaponCardsZ: (shiftZ: number) => {
      weaponCards.rebaseZ(shiftZ);
      backCards.rebaseZ(shiftZ);
      enchantTrails.rebaseZ(shiftZ);
    },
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
  const worldMaxX = isEditorMode ? 640 : PLAY_CHUNK_WIDTH;
  const worldCenterX = worldMaxX * 0.5;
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
    beginActorFrame,
    commitActorFrame: factoryCommitActorFrame,
    getHordeStats,
  } = actorFactory;

  function commitActorFrame(s: RunState = state): void {
    factoryCommitActorFrame(s);
  }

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
        if (!en || (en.isAmbushHidden && en.hp > 0)) continue;
        fn(en);
      }
    }
  }

  function springChunkAmbush(chunkId: number | undefined) {
    sfx.play("npc_telegraph", 0.78);
    let snappedSnare = false;
    for (let i = 0; i < state.enemies.length; i++) {
      const other = state.enemies[i];
      if (!other.isAmbushHidden || other.hp <= 0) continue;
      if (chunkId !== undefined && other.chunkId !== chunkId) continue;
      other.isAmbushHidden = false;
      if (other.ambushSnare) snappedSnare = true;
      other.provokedUntil = state.time + 16;
      other.start = state.time;
      other.next = state.time + 0.25;
      vfx.spawnBurst(
        other.x,
        other.z,
        new Color4(0.92, 0.72, 0.34, 1),
        14,
        15,
        new Color4(1, 0.94, 0.72, 1)
      );
    }
    if (snappedSnare && state.hero.hp > 0 && !hasBuff(state, "invuln")) {
      const ccBreak = Math.min(0.85, Math.max(0, getLiveHeroStats(state).ccBreak));
      const snareDur = 1.75 * (1 - ccBreak);
      if (snareDur > 0.12) {
        state.hero.slowUntil = Math.max(state.hero.slowUntil, state.time + snareDur);
        state.hero.slowFactor = Math.min(state.hero.slowFactor, 0.45);
      }
      sfx.play("parry_clang", 0.78);
      vfx.spawnAbilityRing(
        state.hero.x,
        state.hero.z,
        10,
        36,
        0.42,
        "#d87a42",
        0,
        0,
        0.92,
        1.15
      );
      vfx.spawnFloatingText(
        state.hero.x,
        height(state.hero.x, state.hero.z) + 42,
        state.hero.z,
        "SNARED!",
        "hurt"
      );
    }
  }

  /**
   * Simulate & draw only enemies within active Z-buckets around the hero and camera (`O(viewport)`),
   * while cleanly disabling any previously-visible enemies left behind after camera warps.
   */
  function tickActiveEnemies(simFn: (en: Actor) => void) {
    const orthoTop = actorViewTop();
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
          if (en.isAmbushHidden && en.hp > 0) {
            if (!state.paused && state.hero.hp > 0 && !state.atCamp) {
              const trigX = en.ambushTriggerX ?? en.x;
              const trigZ = depth(en.ambushTriggerRow ?? en.spawnRow);
              const dTrig = Math.hypot(state.hero.x - trigX, (state.hero.z - trigZ) * Math.SQRT1_2);
              if (dTrig <= 76 || distTo(state.hero, en) <= 60 || en.hp < en.maxHp) {
                springChunkAmbush(en.chunkId);
              } else {
                continue;
              }
            } else {
              continue;
            }
          }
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
    const side = spot.x < worldCenterX ? 1 : -1;
    const gx = Math.max(44, Math.min(worldMaxX - 44, spot.x + side * 34));
    const gz = depth(spot.row) + 10;
    const mx = Math.max(44, Math.min(worldMaxX - 44, gx + side * 28));
    const mz = gz - 14;
    return { gx, gz, mx, mz };
  };

  function buildTraderPath(fromX: number, fromZ: number, targetIdx: number): { x: number; z: number }[] {
    const targetSpot = fires[targetIdx];
    if (!targetSpot) return [];
    const fromRow = rowFromZ(fromZ);
    const toRow = targetSpot.row;
    const steps = 3 + Math.floor(Math.random() * 3);
    const pts: { x: number; z: number }[] = [];
    for (let i = 1; i < steps; i++) {
      const k = i / steps;
      const r = fromRow + (toRow - fromRow) * k + (Math.random() - 0.5) * 140;
      const clampedRow = isEditorMode
        ? Math.max(MAP_MIN_ROW + 240, Math.min(3440, r))
        : Math.min(state.southClampRow - 40, r);
      const rx = road(clampedRow);
      let wx: number;
      if (Math.random() < 0.28) {
        wx = rx + (Math.random() - 0.5) * 30;
      } else {
        const side = Math.random() < 0.5 ? -1 : 1;
        wx = rx + side * (74 + Math.random() * 90);
      }
      pts.push({ x: Math.max(46, Math.min(worldMaxX - 46, wx)), z: depth(clampedRow) });
    }
    const end = campStandPos(targetSpot);
    pts.push({ x: end.gx, z: end.gz });
    return pts;
  }

  function isCampfireActivelyOverrun(spot: FireSpot): boolean {
    if (!state.overrunCampCleared && state.overrunCampFire === spot) return true;
    if (spot.isOverrun && state.enemies.some(e => e.isCampGuard && e.chunkId === spot.chunkId && e.hp > 0)) {
      return true;
    }
    return false;
  }

  function pickSafeTraderCampIdx(excludeIdx = -1): number {
    if (fires.length === 0) return 0;
    const candidates: number[] = [];
    for (let i = 0; i < fires.length; i++) {
      if (i === excludeIdx) continue;
      if (isCampfireActivelyOverrun(fires[i])) continue;
      candidates.push(i);
    }
    if (candidates.length === 0) {
      return excludeIdx >= 0 && fires.length > 1 ? (excludeIdx + 1) % fires.length : 0;
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function spawnGoblinTrader(nowSec = 0) {
    if (fires.length === 0) return;
    const { goblinTrader, traderMule } = state;
    if (Math.random() < 0.75) {
      traderCampIdx = pickSafeTraderCampIdx();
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
      traderCampIdx = pickSafeTraderCampIdx();
      const rawStartRow = fires[traderCampIdx].row + (Math.random() < 0.5 ? 360 : -360);
      const startRow = isEditorMode
        ? Math.max(MAP_MIN_ROW + 400, Math.min(3100, rawStartRow))
        : Math.min(state.southClampRow - 80, rawStartRow);
      const onRoad = Math.random() < 0.45;
      const sx = onRoad
        ? road(startRow) + (Math.random() - 0.5) * 26
        : Math.max(52, Math.min(worldMaxX - 52, road(startRow) + (Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 65)));
      goblinTrader.x = sx;
      goblinTrader.z = depth(startRow);
      goblinTrader.dir = "south";
      traderMule.x = Math.max(46, Math.min(worldMaxX - 46, sx + 26));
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
          traderCampIdx = pickSafeTraderCampIdx(traderCampIdx);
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

  function applyRolledUnitToActor(en: Actor, u: RolledUnitSpec, row: number, offsetX: number) {
    en.name = u.name;
    en.level = u.level;
    en.danger = u.danger;
    en.baseHp = u.baseHp;
    en.baseDmg = u.baseDmg;
    en.baseSpeed = u.speed;
    en.aggro = u.aggro;
    en.xpReward = u.xp;
    en.equipped = u.equipped;
    en.equipStats = sumEquipmentStats(u.equipped);
    en.allocatedStats = u.allocatedStats;
    en.actorStats = u.actorStats;
    en.maxHp = u.actorStats.maxHp;
    en.hp = en.maxHp;
    en.maxEp = u.actorStats.maxEp;
    en.ep = en.maxEp;
    en.isLeader = u.isLeader;
    en.isBoss = Boolean(u.isBoss);
    en.isTreasureMob = u.isTreasureMob;
    en.treasureAnnounced = false;
    en.mutation = u.mutation;
    en.visualScale = u.visualScale;
    en.packCount = u.packCount;
    en.isStressMob = false;
    en.isCampGuard = false;
    en.spawnRow = row;
    en.offsetX = offsetX;
    en.x = Math.max(40, Math.min(worldMaxX - 40, road(row) + offsetX));
    en.z = depth(row);
    syncEnemyBucket(en);
    en.dir = "south";
    en.action = "idle";
    en.start = state.time;
    en.next = state.time;
    en.respawnAt = 0;
    resetActorRuntimeState(state, en);
  }

  function makeActorFromRolledUnit(
    u: RolledUnitSpec,
    baseRow: number,
    baseOffsetX: number,
    exactBaseX?: number
  ): Actor {
    const clampedRow = isEditorMode
      ? Math.max(MAP_MIN_ROW + 240, Math.min(3340, baseRow + u.rowDelta))
      : baseRow + u.rowDelta;
    const offsetX = baseOffsetX + u.offsetXDelta;
    const exactX = exactBaseX !== undefined ? exactBaseX + u.offsetXDelta : undefined;
    return makeActor({
      name: u.name,
      kind: u.kind,
      row: clampedRow,
      offsetX,
      exactX,
      equipped: u.equipped,
      danger: u.danger,
      baseHp: u.baseHp,
      baseDmg: u.baseDmg,
      speed: u.speed,
      aggro: u.aggro,
      xp: u.xp,
      registerBucket: true,
      isLeader: u.isLeader,
      isBoss: u.isBoss,
      level: u.level,
      allocatedStats: u.allocatedStats,
      actorStats: u.actorStats,
      mutation: u.mutation,
      visualScale: u.visualScale,
      isTreasureMob: u.isTreasureMob,
      packCount: u.packCount,
    });
  }

  /**
   * Pick one mid-stretch roadside camp (never the first south-meadow starter camp at row ~2805),
   * extinguish its campfire, and garrison it with a Bandit Chieftain Boss + Bandit Raiders.
   */
  function spawnOverrunCampGarrison(currentStretch: number): Actor[] {
    state.overrunCampFire = null;
    state.overrunCampCleared = false;
    if (fires.length === 0) return [];

    // Prefer mid-road camps (row 690 north meadow or row -1840 mid-forest) so every test run encounters it naturally
    // after passing safe starter camp(s) first.
    const preferred = fires.filter(f => f.row <= 1000 && f.row >= -2400);
    const fallback = fires.filter(f => f.row <= 2000);
    const pool = preferred.length > 0 ? preferred : fallback.length > 0 ? fallback : fires;
    const spot = pool[Math.floor(Math.random() * pool.length)];
    state.overrunCampFire = spot;
    setCampfireCold(spot);

    // Guarantee at least one safe non-overrun camp stays lit (preferring the south meadow starter camp).
    const safeFires = fires.filter(f => f !== spot);
    if (safeFires.length > 0 && !safeFires.some(f => f.burnRemaining > 0)) {
      const southFirst = [...safeFires].sort((a, b) => b.row - a.row)[0];
      lightCampfire(southFirst, 2);
    }
    // If Goblin Trader happened to pick this camp before garrison setup, relocate him to a safe camp.
    if (fires[traderCampIdx] === spot && safeFires.length > 0) {
      spawnGoblinTrader(state.time);
    }

    const units = rollOverrunCampGarrison({
      campRow: spot.row,
      campX: spot.x,
      roadAtCampX: road(spot.row),
      stretch: currentStretch,
    });
    const out: Actor[] = [];
    for (let i = 0; i < units.length; i++) {
      const actor = makeActorFromRolledUnit(units[i], spot.row, 0);
      actor.isCampGuard = true;
      actor.start = state.time;
      actor.next = state.time;
      out.push(actor);
    }
    return out;
  }

  function spawnTestDummy() {
    const { enemies, hero } = state;
    let write = 0;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.isTestDummy) {
        clearActorTargetRefs(en);
        disposeActor(en);
      } else {
        enemies[write++] = en;
      }
    }
    enemies.length = write;
    // Test dummy auto-spawn disabled for clean local/phone preview gameplay.
    return;

    const heroRow = Math.round(rowFromZ(hero.z));
    const dummyRow = Math.max(MAP_MIN_ROW + 80, heroRow - 34);
    const wx = Math.max(40, Math.min(worldMaxX - 40, hero.x + 26));
    const wz = depth(dummyRow);
    const offsetX = Math.round(wx - road(dummyRow));
    const dummy = makeActor({
      name: "Test Dummy",
      kind: "human",
      row: dummyRow,
      offsetX,
      equipped: {},
      danger: 0,
      baseHp: 9999,
      baseDmg: 0,
      speed: 0,
      aggro: 0,
      xp: 0,
      registerBucket: true,
      level: 1,
    });
    dummy.isTestDummy = true;
    dummy.x = wx;
    dummy.z = wz;
    dummy.wanderX = wx;
    dummy.wanderZ = wz;
    dummy.dir = "south-west";
    syncEnemyBucket(dummy);
    enemies.push(dummy);
  }

  function spawnInitialEnemies() {
    const packExtras: Actor[] = [];
    let stretchHasTreasure = false;
    for (let i = 0; i < ENCOUNTER_SLOTS.length; i++) {
      const slot = ENCOUNTER_SLOTS[i];
      const zoneHint = i / (ENCOUNTER_SLOTS.length - 1);
      const group = rollEpbEncounterGroup({
        kind: slot.kind,
        zoneProgress01: zoneHint,
        stretch: 1,
        heroLuckMult: 1,
        allowTreasure: !stretchHasTreasure,
      });
      if (group.some(u => u.isTreasureMob)) stretchHasTreasure = true;
      const primary = group[0];
      state.enemies.push(makeActorFromRolledUnit({ ...primary, offsetXDelta: 0, rowDelta: 0 }, slot.row, slot.offsetX));
      for (let j = 1; j < group.length; j++) {
        packExtras.push(makeActorFromRolledUnit(group[j], slot.row, slot.offsetX));
      }
    }
    for (let k = 0; k < packExtras.length; k++) {
      state.enemies.push(packExtras[k]);
    }
    const garrison = spawnOverrunCampGarrison(1);
    for (let g = 0; g < garrison.length; g++) {
      state.enemies.push(garrison[g]);
    }
  }

  async function composeAllHumanSheets(): Promise<void> {
    const orthoTop = camera.orthoTop ?? 360;
    const nearHumans = state.enemies.filter(
      e => e.kind === "human" && Math.abs(e.z - state.hero.z) * Math.SQRT1_2 <= orthoTop + 420
    );
    await Promise.all([
      actorFactory.preloadWeaponCards(),
      state.hero.sheet!.compose(state.hero.equipped, 0, state.hero.equippedEnchants),
      ...nearHumans.map(e => npcSheetPool.acquire(e)),
    ]);
  }

  function respawnDormantEnemy(en: Actor) {
    const zoneHint = Math.max(0, Math.min(1, (3100 - en.spawnRow) / 10000));
    const heroLuckMult = getLiveHeroStats(state).rareFindMult;
    const anyTreasureAlive = state.enemies.some(e => e.hp > 0 && e.isTreasureMob);
    const [u] = rollEpbEncounterGroup({
      kind: en.kind,
      zoneProgress01: zoneHint,
      stretch: state.stretch,
      heroLuckMult,
      forceSingle: true,
      allowTreasure: !anyTreasureAlive,
    });
    applyRolledUnitToActor(en, u, en.spawnRow, en.offsetX);
    en.moraleThreshold = undefined; en.fledOnce = false; en.fleeUntil = 0;
    if (en.sheet) void en.sheet.compose(en.equipped, en.skinTone ?? 0, en.equippedEnchants);
    else if (en.kind === "human") npcSheetPool.refreshIfOwned(en);
  }

  function clearActorTargetRefs(en: Actor) {
    if (state.priorityTarget === en) state.priorityTarget = null;
    if (state.pendingSpecial?.target === en) state.pendingSpecial = null;
    if (state.bowShot?.target === en) state.bowShot = null;
  }

  /** Dispose all Dev Horde Stress Test mobs (`isStressMob`) while preserving base `ENCOUNTER_SLOTS` order. */
  function clearStressMobs(): void {
    const { enemies } = state;
    let write = 0;
    for (let read = 0; read < enemies.length; read++) {
      const en = enemies[read];
      if (en.isStressMob) {
        clearActorTargetRefs(en);
        disposeActor(en);
      } else {
        enemies[write++] = en;
      }
    }
    enemies.length = write;
  }

  function pickStressMobKind(): MobKind {
    const r = Math.random();
    if (r < 0.32) return "human";
    if (r < 0.46) return "skeleton";
    if (r < 0.58) return "wolf";
    if (r < 0.68) return "slime";
    if (r < 0.78) return "spider";
    if (r < 0.87) return "boar";
    if (r < 0.93) return "shroom";
    if (r < 0.97) return "chicken";
    return "bear";
  }

  /**
   * Spawn or top-up an active mixed horde around `state.hero` (`110..560 px` north & flanks)
   * for the Dev `60 / 150 Mobs + Bullet Wave` Stress Test (~38% dressed Human Bandits across varied gear tiers
   * + ~62% Wolves, Slimes, Spiders, Boars, Bears, Shrooms, Chickens, tagging 2 large Bandits/Bears `isLeader = true`).
   */
  function spawnHordeStressWave(targetCount: number): { totalActive: number; spawned: number } {
    const want = Math.max(1, Math.min(240, Math.round(targetCount)));
    const { hero, enemies, time } = state;

    // 1) Purge dead or far-drifted stress mobs so repeated wave taps produce a fresh live horde around the Bot.
    let write = 0;
    for (let read = 0; read < enemies.length; read++) {
      const en = enemies[read];
      if (en.isStressMob && (en.hp <= 0 || distTo(hero, en) > 760)) {
        clearActorTargetRefs(en);
        disposeActor(en);
      } else {
        enemies[write++] = en;
      }
    }
    enemies.length = write;

    // 2) Count living active enemies currently near the Bot.
    let activeNearby = 0;
    let activeLeaders = 0;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.hp <= 0 || en.friendly || en.isTestDummy) continue;
      if (distTo(hero, en) <= 680) {
        activeNearby++;
        if (en.isLeader) activeLeaders++;
      }
    }

    // 3) If stepping down (e.g. 150 -> 60), trim excess non-leader stress mobs first so totalActive matches targetCount.
    if (activeNearby > want) {
      let toTrim = activeNearby - want;
      for (const trimLeaders of [false, true]) {
        if (toTrim <= 0) break;
        for (let i = enemies.length - 1; i >= 0 && toTrim > 0; i--) {
          const en = enemies[i];
          if (!en.isStressMob || en.hp <= 0) continue;
          if (!trimLeaders && en.isLeader) continue;
          if (distTo(hero, en) <= 680) {
            clearActorTargetRefs(en);
            disposeActor(en);
            enemies[i] = null as unknown as Actor;
            activeNearby--;
            toTrim--;
          }
        }
      }
      let compact = 0;
      for (let i = 0; i < enemies.length; i++) {
        if (enemies[i]) enemies[compact++] = enemies[i];
      }
      enemies.length = compact;
      return { totalActive: activeNearby, spawned: 0 };
    }

    const need = want - activeNearby;
    if (need <= 0) {
      return { totalActive: activeNearby, spawned: 0 };
    }

    const wantLeaders = want >= 4 ? Math.max(0, 2 - activeLeaders) : 0;
    let leadersSpawned = 0;

    for (let i = 0; i < need; i++) {
      const isLeader = leadersSpawned < wantLeaders;
      let kind: MobKind;
      if (isLeader) {
        kind = leadersSpawned === 0 ? "human" : Math.random() < 0.55 ? "bear" : "human";
        leadersSpawned++;
      } else {
        kind = pickStressMobKind();
      }

      const tierHint = isLeader ? 0.96 : 0.1 + ((i * 0.381966 + Math.random() * 0.18) % 0.88);
      const st = rollCreatureStats(kind, tierHint);
      let equipped: EquippedMap = {};
      if (kind === "human") {
        if (isLeader) {
          // Deterministic 2-archetype leader kits so stress refills hit cached slots 4..5 with 0 `8 MB` texture uploads.
          const useWarlordKit = (activeLeaders + leadersSpawned) % 2 === 1;
          equipped = useWarlordKit
            ? {
                head: "cloth-head-3",
                shoulders: "cloth-shoulders-3",
                chest: "cloth-chest-3",
                gloves: "cloth-hands-3",
                pants: "cloth-pants-3",
                boots: "cloth-boots-3",
                weapon1: STRESS_LEADER_WEAPONS[0],
              }
            : {
                head: "cloth-head-2",
                shoulders: "cloth-shoulders-2",
                chest: "cloth-chest-3",
                gloves: "cloth-hands-2",
                pants: "cloth-pants-2",
                boots: "cloth-boots-2",
                weapon1: STRESS_LEADER_WEAPONS[1],
                weapon2: "weapon-sword-2",
              };
        } else {
          equipped = rollNpcEquipment(tierHint);
        }
      }

      // Distribute across 110..560 px north & flanks around `hero` using golden-angle arc so mobs surround cleanly.
      const u = (i + 0.5) / need;
      const rad = 112 + Math.min(448, (u * 0.78 + Math.random() * 0.22) * 448);
      const phi = ((i * 2.39996323) % (Math.PI * 1.52)) - Math.PI * 0.76;
      let dx = Math.sin(phi) * rad;
      let dzScreen = Math.cos(phi) * rad;
      if (hero.x + dx < 34 || hero.x + dx > worldMaxX - 34) dx = -dx;
      const wx = Math.max(30, Math.min(worldMaxX - 30, hero.x + dx + (Math.random() - 0.5) * 16));
      const minStressZ = isEditorMode ? 36 : depth(state.southClampRow + 40);
      const maxStressZ = isEditorMode ? maxWorldZ - 36 : hero.z + 8000;
      if (isEditorMode && hero.z + dzScreen * Math.SQRT2 > maxWorldZ - 48) {
        dzScreen = -Math.max(115, Math.abs(dzScreen));
      }
      let wz = Math.max(minStressZ, Math.min(maxStressZ, hero.z + dzScreen * Math.SQRT2));
      const dHero = Math.hypot(wx - hero.x, (wz - hero.z) * Math.SQRT1_2);
      if (dHero < 110) {
        const pushDir = !isEditorMode || hero.z + 165 < maxWorldZ - 36 ? 1 : -1;
        const needDzScreen = Math.sqrt(Math.max(4, 112 * 112 - (wx - hero.x) * (wx - hero.x)));
        wz = Math.max(minStressZ, Math.min(maxStressZ, hero.z + pushDir * needDzScreen * Math.SQRT2));
      }

      const spawnRow = Math.round(rowFromZ(wz));
      const offsetX = Math.round(wx - road(spawnRow));
      const stressLevel = isLeader ? Math.max(4, state.level + 2) : Math.max(1, Math.round(1 + tierHint * Math.max(2, state.level)));
      const mutRoll = kind !== "human" && !isLeader && tierHint > 0.55 ? rollBeastMutation(kind, tierHint * 7) : null;
      const baseHp = isLeader ? Math.round(st.baseHp * (baseSpecies(kind) === "bear" ? 1.35 : 2.1)) : st.baseHp;
      const label = isLeader
        ? baseSpecies(kind) === "bear"
          ? `Alpha ${MOB_NAMES[kind]}`
          : leadersSpawned === 1
            ? "Bandit Warlord"
            : "Bandit Captain"
        : mutRoll?.mutation
          ? `${mutRoll.mutation.prefix} ${MOB_NAMES[kind]}`
          : `${MOB_NAMES[kind]} ${enemies.length + 1}`;

      const actor = makeActor({
        name: label,
        kind,
        row: spawnRow,
        offsetX,
        equipped,
        danger: isLeader ? 0.98 : st.strength,
        baseHp,
        baseDmg: isLeader ? Math.round(st.baseDmg * 1.25) : st.baseDmg,
        speed: st.speed,
        aggro: kind === "chicken" || kind === "speckled_hen" ? 90 : Math.max(st.aggro, 480),
        xp: isLeader ? 3 : i % 8 === 0 ? 1 : 0,
        registerBucket: true,
        isLeader,
        isStressMob: true,
        level: stressLevel,
        mutation: isLeader && baseSpecies(kind) === "bear" ? { kind: "alpha", star: 3, prefix: "Alpha" } : (mutRoll?.mutation ?? null),
        visualScale: isLeader && baseSpecies(kind) === "bear" ? 1.24 : (mutRoll?.visualScale ?? 1),
      });
      actor.x = wx;
      actor.z = wz;
      actor.wanderX = wx;
      actor.wanderZ = wz;
      syncEnemyBucket(actor);
      actor.dir = face(hero.x - wx, hero.z - wz);
      actor.animPhase = Math.random() * 6;
      actor.start = time - Math.random() * 0.4;
      actor.next = time + Math.random() * 0.35;
      if (kind !== "chicken") {
        actor.provokedUntil = time + 45;
      }
      enemies.push(actor);
    }

    return { totalActive: activeNearby + need, spawned: need };
  }

  function respawnAllEnemies(currentStretch: number) {
    clearStressMobs();
    const { enemies } = state;
    while (enemies.length > ENCOUNTER_SLOTS.length) {
      const extra = enemies.pop()!;
      clearActorTargetRefs(extra);
      disposeActor(extra);
    }

    const heroLuckMult = getLiveHeroStats(state).rareFindMult;
    const packExtras: Actor[] = [];
    let stretchHasTreasure = false;
    enemies.forEach((e, i) => {
      const slot = ENCOUNTER_SLOTS[i] ?? { row: e.spawnRow, kind: e.kind, offsetX: e.offsetX };
      const zoneHint = i / Math.max(1, ENCOUNTER_SLOTS.length - 1);
      const group = rollEpbEncounterGroup({
        kind: slot.kind,
        zoneProgress01: zoneHint,
        stretch: currentStretch,
        heroLuckMult,
        allowTreasure: !stretchHasTreasure,
      });
      if (group.some(u => u.isTreasureMob)) stretchHasTreasure = true;
      applyRolledUnitToActor(e, { ...group[0], offsetXDelta: 0, rowDelta: 0 }, slot.row, slot.offsetX);
      if (e.sheet) void e.sheet.compose(e.equipped, e.skinTone ?? 0, e.equippedEnchants);
      else if (e.kind === "human") npcSheetPool.release(e);
      for (let j = 1; j < group.length; j++) {
        packExtras.push(makeActorFromRolledUnit(group[j], slot.row, slot.offsetX));
      }
    });
    for (let k = 0; k < packExtras.length; k++) {
      enemies.push(packExtras[k]);
    }

    const garrison = spawnOverrunCampGarrison(currentStretch);
    for (let g = 0; g < garrison.length; g++) {
      enemies.push(garrison[g]);
    }

    // Keep the 3-chunk test stretch sparse even on subsequent loops (at most 1-2 extra solo roamers).
    if (currentStretch > 1) {
      const extraRoamers = Math.min(2, currentStretch - 1);
      for (let i = 0; i < extraRoamers; i++) {
        const pool = BIOME_SPAWN_POOLS[(currentStretch + i) % BIOME_SPAWN_POOLS.length];
        const kind = pool.kinds[Math.floor(Math.random() * pool.kinds.length)];
        const row = pickSafeSpawnRow(pool.minRow, pool.maxRow);
        const zoneHint = Math.max(0, Math.min(1, (3100 - row) / 10000));
        const baseOffsetX = Math.round((Math.random() - 0.5) * 36);
        const [unit] = rollEpbEncounterGroup({
          kind,
          zoneProgress01: zoneHint,
          stretch: currentStretch,
          heroLuckMult,
          forceSingle: true,
          allowTreasure: !stretchHasTreasure,
        });
        if (unit.isTreasureMob) stretchHasTreasure = true;
        const actor = makeActorFromRolledUnit(unit, row, baseOffsetX);
        actor.start = state.time;
        actor.next = state.time;
        enemies.push(actor);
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
      if (itemId === "loot-chaos-gem") {
        attachAbyssalVortexShader(m);
      }
      itemDropMatCache.set(cacheKey, m);
    }
    return m;
  }

  // 1-draw-call ContainerBatch + <=12 SHADOW_ONLY twin batch for all visible ChestDrops, Loot Bags, and GoldDrops.
  const MAX_CONTAINER_SHADOWS = 12;
  const MAX_CONTAINER_AURAS = 10;
  const MAX_ITEM_GLINT_EMITTERS = 8;

  const containerMat = new StandardMaterial("ContainerDropBatchMat", scene);
  containerMat.diffuseTexture = textures.containerAtlas;
  containerMat.diffuseTexture.hasAlpha = true;
  containerMat.alphaCutOff = 0.45;
  containerMat.disableLighting = true;
  containerMat.emissiveColor = Color3.White();
  containerMat.specularColor = Color3.Black();
  containerMat.backFaceCulling = false;
  containerMat.twoSidedLighting = true;
  attachWorldFog(containerMat);

  const containerBatch = createActorQuadBatch("ContainerBatch", containerMat, false, true, 32, false);
  const containerShadowBatch = createActorQuadBatch(
    "ContainerBatch_Shadow",
    containerMat,
    true,
    false,
    16,
    false
  );

  // Shared 1-draw-call LootAuraBatch (crisp white bubble + vertical shimmer aura, capped to <= 10 nearest containers).
  const lootAuraTex = new DynamicTexture(
    "LootBubbleAuraTex",
    { width: 64, height: 80 },
    scene,
    false,
    Texture.BILINEAR_SAMPLINGMODE
  );
  {
    lootAuraTex.hasAlpha = true;
    const g = lootAuraTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 80);

    // 1) Soft upward white light beacon rising behind the container
    const beam = g.createLinearGradient(0, 66, 0, 2);
    beam.addColorStop(0, "rgba(255, 255, 255, 0.34)");
    beam.addColorStop(0.55, "rgba(246, 250, 255, 0.16)");
    beam.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(11, 66);
    g.lineTo(20, 4);
    g.lineTo(44, 4);
    g.lineTo(53, 66);
    g.closePath();
    g.fill();

    // 2) Clean white radial halo around the container (soft center so pixel art stays crisp inside the bubble)
    const cx = 32;
    const cy = 50;
    const halo = g.createRadialGradient(cx, cy, 8, cx, cy, 31);
    halo.addColorStop(0, "rgba(255, 255, 255, 0.14)");
    halo.addColorStop(0.58, "rgba(248, 251, 255, 0.24)");
    halo.addColorStop(0.84, "rgba(240, 246, 255, 0.12)");
    halo.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = halo;
    g.fillRect(0, 18, 64, 62);

    // 3) Translucent white bubble rim + glossy top-left specular arc
    const rim = g.createRadialGradient(cx, cy, 18, cx, cy, 26.8);
    rim.addColorStop(0, "rgba(255, 255, 255, 0)");
    rim.addColorStop(0.68, "rgba(244, 248, 255, 0.72)");
    rim.addColorStop(0.87, "rgba(255, 255, 255, 0.96)");
    rim.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = rim;
    g.beginPath();
    g.arc(cx, cy, 27, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = "rgba(255, 255, 255, 0.92)";
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.beginPath();
    g.arc(cx, cy, 22, Math.PI * 1.08, Math.PI * 1.56);
    g.stroke();

    lootAuraTex.update(true);
  }
  const lootAuraMat = new StandardMaterial("LootBubbleAuraMat", scene);
  lootAuraMat.diffuseTexture = lootAuraTex;
  lootAuraMat.diffuseTexture.hasAlpha = true;
  lootAuraMat.useAlphaFromDiffuseTexture = true;
  lootAuraMat.opacityTexture = lootAuraTex;
  lootAuraMat.alphaMode = Engine.ALPHA_ADD;
  lootAuraMat.disableLighting = true;
  lootAuraMat.disableDepthWrite = true;
  lootAuraMat.backFaceCulling = false;
  lootAuraMat.emissiveColor = Color3.White();

  const lootAuraBatch = createActorQuadBatch("LootAuraBatch", lootAuraMat, false, true, 16, true);

  let nextDropUid = 1;

  type GoldDrop = {
    uid: number;
    kind: "gold";
    x: number;
    z: number;
    baseY: number;
    zBucket: number;
    value: number;
    pileIdx: number;
    size: number;
    chunkId?: number;
  };
  type ItemDrop = {
    uid: number;
    kind: "item";
    x: number;
    z: number;
    zBucket: number;
    itemId: string;
    meta?: Record<string, unknown>;
    mesh: ReturnType<typeof upright>;
    shine: ParticleSystem;
    baseRate: number;
    guardUntil: number;
    activeGuardUntil: number;
    chunkId?: number;
  };
  type ChestDrop = {
    uid: number;
    kind: "chest";
    x: number;
    z: number;
    baseY: number;
    zBucket: number;
    chestId: string;
    maxStar: 0 | 1 | 2 | 3;
    totalGold: number;
    auraBaseW: number;
    phase: number;
    guardUntil: number;
    activeGuardUntil: number;
    parcels: ContainerParcel[];
    unqueuedCount: number;
    botAutoCollect: boolean;
    requireClosePickup?: boolean;
    chunkId?: number;
  };
  type AnyDrop = GoldDrop | ItemDrop | ChestDrop;

  type DropPickupCallbacks = {
    addBagItem: (id: string, parcel?: ContainerParcel, meta?: Record<string, unknown>) => boolean;
    getBagCapacity: () => number;
    addGold: (delta: number) => void;
    updateBagLabel: () => void;
    showToast: (text: string, duration?: number, iconUrl?: string) => void;
    showLootToast: (iconUrl: string, duration?: number, qty?: number) => void;
  };

  const allDrops: AnyDrop[] = [];
  const dropBuckets: AnyDrop[][] = [];
  const enabledDrops = new Set<AnyDrop>();
  let nextBagFullToastAt = 0;

  // Zero-GC buffers for nearest-12 container shadow selection & nearest-10 golden bubble aura selection.
  let visChestsCap = 64;
  const visChests: ChestDrop[] = new Array(visChestsCap);
  let visChestDistSq = new Float32Array(visChestsCap);
  let visChestOrder = new Int32Array(visChestsCap);
  let visChestShadowFlag = new Uint8Array(visChestsCap);
  let visChestAuraFlag = new Uint8Array(visChestsCap);

  function growVisChestsBuf(need: number) {
    while (visChestsCap < need) visChestsCap *= 2;
    const nd = new Float32Array(visChestsCap); nd.set(visChestDistSq); visChestDistSq = nd;
    const no = new Int32Array(visChestsCap); no.set(visChestOrder); visChestOrder = no;
    const ns = new Uint8Array(visChestsCap); ns.set(visChestShadowFlag); visChestShadowFlag = ns;
    const na = new Uint8Array(visChestsCap); na.set(visChestAuraFlag); visChestAuraFlag = na;
  }

  function compareVisChestDist(idxA: number, idxB: number): number {
    const diff = visChestDistSq[idxA] - visChestDistSq[idxB];
    if (diff !== 0) return diff;
    return visChests[idxA].uid - visChests[idxB].uid;
  }

  function selectNearestContainersK(indices: Int32Array, length: number, k: number): void {
    let left = 0;
    let right = length - 1;
    while (left < right) {
      const mid = (left + right) >>> 1;
      if (compareVisChestDist(indices[mid], indices[left]) < 0) {
        const tmp = indices[left]; indices[left] = indices[mid]; indices[mid] = tmp;
      }
      if (compareVisChestDist(indices[right], indices[left]) < 0) {
        const tmp = indices[left]; indices[left] = indices[right]; indices[right] = tmp;
      }
      if (compareVisChestDist(indices[right], indices[mid]) < 0) {
        const tmp = indices[mid]; indices[mid] = indices[right]; indices[right] = tmp;
      }
      const pivotIdx = indices[mid];
      indices[mid] = indices[right];
      indices[right] = pivotIdx;
      let store = left;
      for (let i = left; i < right; i++) {
        if (compareVisChestDist(indices[i], pivotIdx) < 0) {
          const tmp = indices[store];
          indices[store] = indices[i];
          indices[i] = tmp;
          store++;
        }
      }
      indices[right] = indices[store];
      indices[store] = pivotIdx;
      if (store === k) return;
      if (store < k) left = store + 1;
      else right = store - 1;
    }
  }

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
    if (drop.kind === "item") {
      drop.shine.dispose(false);
      drop.mesh.dispose();
    }
  }

  function setDropEnabled(drop: AnyDrop, enabled: boolean) {
    if (drop.kind === "item" && drop.mesh.isEnabled() !== enabled) {
      drop.mesh.setEnabled(enabled);
      drop.shine.emitRate = enabled ? drop.baseRate : 0;
    }
    if (enabled) enabledDrops.add(drop);
    else enabledDrops.delete(drop);
  }

  function dropGold(x: number, z: number, value = 1, chunkId?: number): GoldDrop {
    const pileIdx = Math.floor(Math.random() * Math.max(1, piles.length));
    const pile = piles[pileIdx];
    return registerDrop({
      uid: nextDropUid++,
      kind: "gold",
      x,
      z,
      baseY: height(x, z) + 0.2,
      zBucket: bucketOf(z),
      value,
      pileIdx,
      size: pile?.size ?? 16,
      chunkId,
    });
  }

  function dropItem(
    itemId: string,
    x: number,
    z: number,
    guardUntil = 0,
    chunkId?: number,
    meta?: Record<string, unknown>
  ): ItemDrop {
    const loot = LOOT[itemId];
    const mat = getItemDropMat(itemId);
    const isChaos = Boolean(loot?.isEnchantMat);
    const isSpecialDrop = Boolean(loot?.unlockAbility || loot?.grantGrace || isChaos);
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
    const tint = isChaos
      ? new Color4(0.88, 0.28, 1.0, 1)
      : loot?.unlockAbility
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
    const activeGuardUntil = guardUntil > 0 ? Math.min(guardUntil, state.time + 0.6) : 0;
    return registerDrop({
      uid: nextDropUid++,
      kind: "item",
      x,
      z,
      zBucket: bucketOf(z),
      itemId,
      ...(meta ? { meta: { ...meta } } : {}),
      mesh,
      shine,
      baseRate,
      guardUntil,
      activeGuardUntil,
      chunkId,
    });
  }

  function findNearbyMergeableContainer(x: number, z: number, isPack: boolean): ChestDrop | null {
    if (dropBuckets.length === 0) return null;
    const mergeRadius = enabledDrops.size >= 14 ? 160 : enabledDrops.size >= 8 ? 56 : 32;
    const radiusZ = mergeRadius * Math.SQRT2 + 12;
    const b0 = bucketOf(z - radiusZ);
    const b1 = Math.min(dropBuckets.length - 1, bucketOf(z + radiusZ));
    let best: ChestDrop | null = null;
    let bestD = mergeRadius;
    const now = state.time;

    for (let b = b0; b <= b1; b++) {
      const bucket = dropBuckets[b];
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const d = bucket[i];
        if (d.kind !== "chest") continue;
        if (d.guardUntil > 0 && now < d.guardUntil) continue;
        if (isMaterialPack(d.chestId) !== isPack) continue;
        if (isFishingCrate(d.chestId)) continue;
        const dist = Math.hypot(x - d.x, (z - d.z) * Math.SQRT1_2);
        if (dist <= bestD) {
          bestD = dist;
          best = d;
        }
      }
    }
    return best;
  }

  function dropChestWithMerge(
    chestId: string,
    x: number,
    z: number,
    guardUntil = 0,
    parcel?: ContainerParcel,
    botAutoCollect = true,
    chunkId?: number,
    requireClosePickup = false
  ): { drop: ChestDrop; merged: boolean } {
    const isPack = isMaterialPack(chestId);
    const isCrate = isFishingCrate(chestId);
    const newStar = (CHESTS[chestId]?.star ?? 0) as 0 | 1 | 2 | 3;

    if (!isCrate && guardUntil <= 0 && chunkId === undefined && !requireClosePickup) {
      const existing = findNearbyMergeableContainer(x, z, isPack);
      if (existing) {
        if (parcel) {
          existing.parcels.push(parcel);
          existing.totalGold += parcel.gold;
        } else {
          existing.unqueuedCount++;
        }
        existing.botAutoCollect = existing.botAutoCollect || botAutoCollect;
        if (newStar > existing.maxStar) existing.maxStar = newStar;
        const totalUnits = existing.parcels.length + existing.unqueuedCount;
        const upgradedStar = Math.min(3, existing.maxStar + (totalUnits >= 6 ? 1 : 0)) as 0 | 1 | 2 | 3;
        existing.chestId = isPack ? `pack-${upgradedStar}` : CHEST_IDS_BY_STAR[upgradedStar];
        existing.auraBaseW = (isPack ? 58 : 64) + upgradedStar * 5;
        return { drop: existing, merged: true };
      }
    }

    const baseY = height(x, z) + 0.1;
    const auraBaseW = (isPack ? 58 : 64) + newStar * 5;
    const phase = (x * 0.13 + z * 0.09) % (Math.PI * 2);
    const activeGuardUntil = guardUntil > 0 ? Math.min(guardUntil, state.time + 0.6) : 0;
    const created = registerDrop({
      uid: nextDropUid++,
      kind: "chest",
      x,
      z,
      baseY,
      zBucket: bucketOf(z),
      chestId,
      maxStar: newStar,
      totalGold: parcel?.gold ?? 0,
      auraBaseW,
      phase,
      guardUntil,
      activeGuardUntil,
      parcels: parcel ? [parcel] : [],
      unqueuedCount: parcel ? 0 : 1,
      botAutoCollect,
      requireClosePickup: requireClosePickup || undefined,
      chunkId,
    });
    return { drop: created, merged: false };
  }

  function dropChest(
    chestId: string,
    x: number,
    z: number,
    guardUntil = 0,
    parcel?: ContainerParcel,
    botAutoCollect = true,
    chunkId?: number,
    requireClosePickup = false
  ): ChestDrop {
    return dropChestWithMerge(chestId, x, z, guardUntil, parcel, botAutoCollect, chunkId, requireClosePickup).drop;
  }

  function clearDrops() {
    nextBagFullToastAt = 0;
    while (allDrops.length) {
      const d = allDrops.pop()!;
      if (d.kind === "item") {
        d.shine.dispose(false);
        d.mesh.dispose();
      }
    }
    dropBuckets.length = 0;
    enabledDrops.clear();
    containerBatch.begin();
    containerBatch.commit();
    containerShadowBatch.begin();
    containerShadowBatch.commit();
    lootAuraBatch.begin();
    lootAuraBatch.commit();
  }

  function spawnDropsAroundHero(
    itemId: string,
    count: number,
    guardSec: number,
    parcels?: readonly ContainerParcel[],
    meta?: Record<string, unknown>
  ) {
    const guardUntil = guardSec > 0 ? state.time + guardSec : 0;
    const minZ = isEditorMode ? 24 : depth(state.southClampRow + 40);
    const maxZ = isEditorMode ? maxWorldZ - 24 : state.hero.z + 4096;
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.PI * 0.75;
      const rad = count > 1 ? 24 + (i % 2) * 8 : 24;
      const dx = Math.max(24, Math.min(worldMaxX - 24, state.hero.x + Math.cos(ang) * rad));
      const dz = Math.max(minZ, Math.min(maxZ, state.hero.z - Math.abs(Math.sin(ang)) * rad - 8));
      if (CHESTS[itemId]) {
        dropChest(itemId, dx, dz, guardUntil, parcels?.[i], true);
      } else {
        dropItem(itemId, dx, dz, guardUntil, undefined, meta);
      }
    }
  }

  function spillOverflowToGround(itemId: string, count: number, meta?: Record<string, unknown>) {
    spawnDropsAroundHero(itemId, count, 1.5, undefined, meta);
  }

  function findNearestDrop(radius: number): { x: number; z: number } | null {
    if (dropBuckets.length === 0) return null;
    const { hero, time, bag } = state;
    const searchRadius = Math.max(radius, 88);
    const radiusZ = searchRadius * Math.SQRT2 + 16;
    const b0 = bucketOf(hero.z - radiusZ);
    const b1 = Math.min(dropBuckets.length - 1, bucketOf(hero.z + radiusZ));
    let best: { x: number; z: number } | null = null;
    let bestD = Infinity;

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
        const maxD =
          d.kind === "chest"
            ? d.requireClosePickup
              ? Math.min(radius, 64)
              : searchRadius
            : radius;
        const dist = Math.hypot(hero.x - d.x, (hero.z - d.z) * Math.SQRT1_2);
        if (dist < maxD && dist < bestD) {
          bestD = dist;
          best = { x: d.x, z: d.z };
        }
      }
    }
    return best;
  }

  function collectDropInstance(
    d: AnyDrop,
    callbacks: DropPickupCallbacks,
    withPlayerVfx = false
  ): boolean {
    const { time } = state;
    if (d.kind === "gold") {
      callbacks.addGold(d.value);
      sfx.play("coin_pickup");
      if (withPlayerVfx) {
        vfx.spawnBurst(d.x, d.z, new Color4(1, 0.88, 0.32, 1), 10, 11, new Color4(1, 0.98, 0.82, 1));
      }
      destroyDrop(d);
      return true;
    }
    if (d.kind === "item") {
      if (callbacks.addBagItem(d.itemId, undefined, d.meta)) {
        const loot = LOOT[d.itemId];
        sfx.play(loot?.unlockAbility || loot?.grantGrace || loot?.isEnchantMat ? "combine_upgrade" : "equip_gear", 0.72);
        callbacks.updateBagLabel();
        const lootIco = getItemIcon(d.itemId);
        if (lootIco) callbacks.showLootToast(lootIco, loot?.unlockAbility || loot?.grantGrace ? 2.0 : 1.4);
        if (withPlayerVfx) {
          vfx.spawnBurst(d.x, d.z, new Color4(1, 0.92, 0.62, 1), 9, 10);
        }
        destroyDrop(d);
        return true;
      }
      if (time >= nextBagFullToastAt) {
        nextBagFullToastAt = time + 4.5;
        callbacks.showToast(STRINGS.run.bagFull(state.bag.length, callbacks.getBagCapacity()), 1.8);
      }
      return false;
    }

    let addedCount = 0;
    while (d.parcels.length > 0) {
      const nextParcel = d.parcels[0];
      if (!callbacks.addBagItem(d.chestId, nextParcel)) break;
      d.parcels.shift();
      d.totalGold = Math.max(0, d.totalGold - nextParcel.gold);
      addedCount++;
    }
    while (d.parcels.length === 0 && d.unqueuedCount > 0) {
      if (!callbacks.addBagItem(d.chestId, undefined)) break;
      d.unqueuedCount--;
      addedCount++;
    }

    if (addedCount > 0) {
      if (d.requireClosePickup && d.chunkId !== undefined) {
        springChunkAmbush(d.chunkId);
      }
      const cDef = CHESTS[d.chestId];
      sfx.play(cDef.star >= 2 ? "combine_upgrade" : "coin_pickup", cDef.star >= 2 ? 0.7 : 0.9);
      callbacks.updateBagLabel();
      callbacks.showLootToast(cDef.frames[0], 1.5, addedCount);
      if (withPlayerVfx) {
        const burstCol =
          cDef.star >= 3
            ? new Color4(0.66, 0.92, 1, 1)
            : cDef.star === 2
              ? new Color4(1, 0.56, 0.32, 1)
              : new Color4(1, 0.88, 0.36, 1);
        vfx.spawnBurst(d.x, d.z, burstCol, 12, 12, new Color4(1, 0.97, 0.82, 1));
      }
      if (d.parcels.length === 0 && d.unqueuedCount <= 0) {
        destroyDrop(d);
      } else if (time >= nextBagFullToastAt) {
        nextBagFullToastAt = time + 4.5;
        callbacks.showToast(STRINGS.run.bagFull(state.bag.length, callbacks.getBagCapacity()), 1.8);
      }
      return true;
    }
    if (time >= nextBagFullToastAt) {
      nextBagFullToastAt = time + 4.5;
      callbacks.showToast(STRINGS.run.bagFull(state.bag.length, callbacks.getBagCapacity()), 1.8);
    }
    return false;
  }

  function projectDropClientPos(d: AnyDrop, vpRect: DOMRect): { cx: number; cy: number } | null {
    const orthoRight = camera.orthoRight;
    const orthoTop = camera.orthoTop;
    if (!orthoRight || !orthoTop || vpRect.width <= 0 || vpRect.height <= 0) return null;
    const liftPx = d.kind === "chest" ? (isMaterialPack(d.chestId) ? 13 : 15) : 12;
    if (isDevPerspActive()) {
      // 3D camera: project the drop's true 3D position.
      const p = projectArtPointToViewport(d.x, liftPx, d.z, vpRect.width, vpRect.height);
      return p ? { cx: vpRect.left + p.x, cy: vpRect.top + p.y } : null;
    }
    const u = 0.5 + (d.x - state.lastCamX) / (2 * orthoRight);
    const v = 0.5 - ((d.z - state.lastCamZ) * Math.SQRT1_2 + liftPx) / (2 * orthoTop);
    return {
      cx: vpRect.left + u * vpRect.width,
      cy: vpRect.top + v * vpRect.height,
    };
  }

  const CLOSE_CHEST_PICKUP_DIST = 56;
  let nextCloseChestToastAt = 0;
  function isBlockedByCloseChest(d: AnyDrop): boolean {
    if (d.kind !== "chest" || !d.requireClosePickup) return false;
    const dist = Math.hypot(state.hero.x - d.x, (state.hero.z - d.z) * Math.SQRT1_2);
    return dist > CLOSE_CHEST_PICKUP_DIST;
  }

  /** Active player single-point touch/tap pickup in screen CSS pixels (collects closest hit drop without moving the Bot). */
  function collectDropsAtClient(
    clientX: number,
    clientY: number,
    vpRect: DOMRect,
    radiusCssPx: number,
    callbacks: DropPickupCallbacks
  ): number {
    if (enabledDrops.size === 0) return 0;
    const { time } = state;
    let bestDrop: AnyDrop | null = null;
    let bestDistSq = radiusCssPx * radiusCssPx;
    for (const d of enabledDrops) {
      if (d.kind !== "gold" && time < d.activeGuardUntil) continue;
      if (isBlockedByCloseChest(d)) continue;
      const pt = projectDropClientPos(d, vpRect);
      if (!pt) continue;
      const dx = pt.cx - clientX;
      const dy = pt.cy - clientY;
      const dSq = dx * dx + dy * dy;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestDrop = d;
      }
    }
    if (!bestDrop) return 0;
    return collectDropInstance(bestDrop, callbacks, true) ? 1 : 0;
  }

  /** Active player swipe-segment sweep in screen CSS pixels (never tunnels fast thumb flicks; zero Bot steer or Bow cancel). */
  function collectDropsAlongClientSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    vpRect: DOMRect,
    radiusCssPx: number,
    callbacks: DropPickupCallbacks
  ): number {
    if (enabledDrops.size === 0) return 0;
    const { time } = state;
    const segDx = x1 - x0;
    const segDy = y1 - y0;
    const segLenSq = segDx * segDx + segDy * segDy;
    const rSq = radiusCssPx * radiusCssPx;
    const candidates = Array.from(enabledDrops);
    let collected = 0;
    let blockedCloseChest = false;
    for (let i = 0; i < candidates.length; i++) {
      const d = candidates[i];
      if (!enabledDrops.has(d)) continue;
      if (d.kind !== "gold" && time < d.activeGuardUntil) continue;
      const pt = projectDropClientPos(d, vpRect);
      if (!pt) continue;
      let tProj = 0;
      if (segLenSq > 0.0001) {
        tProj = Math.max(0, Math.min(1, ((pt.cx - x0) * segDx + (pt.cy - y0) * segDy) / segLenSq));
      }
      const nearX = x0 + segDx * tProj;
      const nearY = y0 + segDy * tProj;
      const dx = pt.cx - nearX;
      const dy = pt.cy - nearY;
      if (dx * dx + dy * dy <= rSq) {
        if (isBlockedByCloseChest(d)) {
          blockedCloseChest = true;
          continue;
        }
        if (collectDropInstance(d, callbacks, true)) collected++;
      }
    }
    if (blockedCloseChest && collected === 0 && time >= nextCloseChestToastAt) {
      nextCloseChestToastAt = time + 1.8;
      callbacks.showToast("Step closer to open this chest", 1.5, CHESTS["chest-red"].frames[0]);
    }
    return collected;
  }

  function tickDrops(callbacks: DropPickupCallbacks) {
    containerBatch.begin();
    containerShadowBatch.begin();
    lootAuraBatch.begin();

    if (allDrops.length === 0) {
      containerBatch.commit();
      containerShadowBatch.commit();
      lootAuraBatch.commit();
      return;
    }

    const { hero, time, lastCamZ } = state;
    const dropCullScreen = (camera.orthoTop ?? 340) + 200;
    const dropCullZ = dropCullScreen * Math.SQRT2;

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

    // 2) Check Bot step-over & close-range pickup in the 1–2 Z-buckets overlapping the hero (`O(1)` spatial pickup).
    //    The Bot collects ALL loot it steps over or passes closely (never deliberately misses drops).
    const hb0 = bucketOf(hero.z - 52);
    const hb1 = Math.min(dropBuckets.length - 1, bucketOf(hero.z + 52));
    for (let b = hb0; b <= hb1; b++) {
      const bucket = dropBuckets[b];
      if (!bucket) continue;
      for (let i = bucket.length - 1; i >= 0; i--) {
        const d = bucket[i];
        const dist = Math.hypot(hero.x - d.x, (hero.z - d.z) * Math.SQRT1_2);
        if (d.kind === "gold") {
          if (dist < 24) collectDropInstance(d, callbacks, false);
          continue;
        }
        if (time < d.guardUntil || dist >= 26) continue;
        collectDropInstance(d, callbacks, false);
      }
    }

    // 3) Assemble 1-draw-call ContainerBatch + <=12 nearest shadow casters + <=10 nearest golden bubble auras.
    let visChestCount = 0;
    let itemGlintCount = 0;
    const heroX = hero.x;
    const heroZ = hero.z;

    for (const d of enabledDrops) {
      if (d.kind === "gold") {
        const uv = textures.pileAtlasUVs[d.pileIdx] ?? textures.pileAtlasUVs[0];
        if (!uv) continue;
        const halfW = d.size * 0.5;
        const y0 = d.baseY;
        const y1 = y0 + d.size * Math.SQRT2;
        const zDrop = d.z - 0.5 + ((d.uid * 0.6180339) % 1) * 0.03;
        containerBatch.pushUpright(
          d.x - halfW,
          d.x + halfW,
          y0,
          y1,
          zDrop,
          uv.u0,
          uv.u1,
          uv.vBot,
          uv.vTop,
          1,
          1,
          1
        );
      } else if (d.kind === "item") {
        const wantRate = itemGlintCount < MAX_ITEM_GLINT_EMITTERS ? d.baseRate : 0;
        if (d.shine.emitRate !== wantRate) d.shine.emitRate = wantRate;
        itemGlintCount++;
      } else {
        if (visChestCount >= visChestsCap) growVisChestsBuf(visChestCount + 1);
        const idx = visChestCount++;
        visChests[idx] = d;
        const dx = d.x - heroX;
        const dz = (d.z - heroZ) * Math.SQRT1_2;
        visChestDistSq[idx] = dx * dx + dz * dz;
        visChestOrder[idx] = idx;
        visChestShadowFlag[idx] = 0;
        visChestAuraFlag[idx] = 0;
      }
    }

    if (visChestCount > 0) {
      if (visChestCount <= MAX_CONTAINER_AURAS) {
        for (let i = 0; i < visChestCount; i++) {
          visChestShadowFlag[i] = 1;
          visChestAuraFlag[i] = 1;
        }
      } else if (visChestCount <= MAX_CONTAINER_SHADOWS) {
        for (let i = 0; i < visChestCount; i++) visChestShadowFlag[i] = 1;
        selectNearestContainersK(visChestOrder, visChestCount, MAX_CONTAINER_AURAS);
        for (let i = 0; i < MAX_CONTAINER_AURAS; i++) {
          visChestAuraFlag[visChestOrder[i]] = 1;
        }
      } else {
        selectNearestContainersK(visChestOrder, visChestCount, MAX_CONTAINER_SHADOWS);
        for (let i = 0; i < MAX_CONTAINER_SHADOWS; i++) {
          visChestShadowFlag[visChestOrder[i]] = 1;
        }
        selectNearestContainersK(visChestOrder, MAX_CONTAINER_SHADOWS, MAX_CONTAINER_AURAS);
        for (let i = 0; i < MAX_CONTAINER_AURAS; i++) {
          visChestAuraFlag[visChestOrder[i]] = 1;
        }
      }

      const crowdDim =
        visChestCount > 4 ? Math.max(0.45, 1 - (visChestCount - 4) * 0.08) : 1;
      const auraR = 1.0 * crowdDim;
      const auraG = 1.0 * crowdDim;
      const auraB = 1.0 * crowdDim;
      const chestSpin = Math.floor(time * 5.5);

      for (let i = 0; i < visChestCount; i++) {
        const d = visChests[i];
        const frames = textures.chestAtlasUVs[d.chestId];
        if (frames && frames.length > 0) {
          const uv = frames[frames.length > 1 ? chestSpin % frames.length : 0];
          const isPack = isMaterialPack(d.chestId);
          const size = isPack ? 30 : 34;
          const halfW = size * 0.5;
          const bob = (0.5 + 0.5 * Math.sin(time * 3.4 + d.phase)) * 1.4;
          const y0 = d.baseY + bob;
          const y1 = y0 + size * Math.SQRT2;
          const tie = ((d.uid * 0.6180339) % 1) * 0.03;
          const zDrop = d.z - 0.6 + tie;

          containerBatch.pushUpright(
            d.x - halfW,
            d.x + halfW,
            y0,
            y1,
            zDrop,
            uv.u0,
            uv.u1,
            uv.vBot,
            uv.vTop,
            1,
            0.98,
            0.9
          );

          if (visChestShadowFlag[i] === 1) {
            containerShadowBatch.pushShadowUpright(
              d.x - halfW,
              d.x + halfW,
              y0,
              y1,
              zDrop,
              uv.u0,
              uv.u1,
              uv.vBot,
              uv.vTop
            );
          }

          if (visChestAuraFlag[i] === 1) {
            const pulse = 1 + Math.sin(time * 4.4 + d.phase) * 0.085;
            const w = d.auraBaseW * pulse;
            const hWorld = w * Math.SQRT2;
            const centerY = y0 + size * 0.48 * Math.SQRT2;
            lootAuraBatch.pushColorRect(
              d.x - w * 0.5,
              d.x + w * 0.5,
              centerY - hWorld * 0.46875,
              centerY + hWorld * 0.78125,
              d.z - 0.75 + tie,
              auraR,
              auraG,
              auraB
            );
          }
        }
        (visChests as (ChestDrop | undefined)[])[i] = undefined;
      }
    }

    containerBatch.commit();
    containerShadowBatch.commit();
    lootAuraBatch.commit();
  }

  function getGroundItemIds(): string[] {
    const out: string[] = [];
    for (let i = 0; i < allDrops.length; i++) {
      const d = allDrops[i];
      if (d.kind === "item") {
        out.push(d.itemId);
      } else if (d.kind === "chest") {
        for (let p = 0; p < d.parcels.length; p++) {
          const items = d.parcels[p].items;
          for (let j = 0; j < items.length; j++) out.push(items[j]);
        }
      }
    }
    return out;
  }

  function pickArmedCorpseChestId(wornGoldValue: number, hasSpecialDiscovery: boolean, rareFindMult: number): string {
    if (hasSpecialDiscovery || wornGoldValue >= 125) return "chest-prismatic";
    let star: 0 | 1 | 2 | 3 = wornGoldValue >= 70 ? 2 : wornGoldValue >= 32 ? 1 : 0;
    const luckBump = Math.min(0.28, Math.max(0, rareFindMult - 1) * 0.18);
    if (star < 3 && Math.random() < luckBump) star = (star + 1) as 1 | 2 | 3;
    return (["chest-wooden", "chest-iron", "chest-red", "chest-prismatic"] as const)[star];
  }

  function pickWildlifePackId(
    tier: "weak" | "mid" | "bandit" | "boss",
    danger: number,
    distinctItemCount: number,
    goldVal: number,
    hasSpecialDiscovery: boolean,
    rareFindMult: number
  ): string {
    if (hasSpecialDiscovery) return "pack-3";
    let star: 0 | 1 | 2 | 3;
    if (tier === "boss") {
      star = danger >= 0.55 || distinctItemCount >= 3 ? 3 : 2;
    } else if (tier === "mid") {
      star = danger >= 0.62 || goldVal > 0 || distinctItemCount >= 3 ? 2 : 1;
    } else {
      star = danger >= 0.68 || distinctItemCount >= 4 ? 1 : 0;
    }
    const luckBump = Math.min(0.25, Math.max(0, rareFindMult - 1) * 0.16);
    if (star < 3 && Math.random() < luckBump) star = (star + 1) as 1 | 2 | 3;
    return `pack-${star}`;
  }

  let dropVfxWindowStart = -1;
  let dropVfxWindowCount = 0;

  function handleEnemyDeath(
    b: Actor,
    t: number,
    onAwardXp: (xp: number) => void,
    onCampLiberated?: () => void,
    onSiegeCleared?: () => void
  ) {
    state.kills++;
    if (b.xpReward > 0) onAwardXp(b.xpReward);
    if (state.priorityTarget === b) state.priorityTarget = null;
    if (b.isCampGuard) {
      const stillGuarded = state.enemies.some(
        e => e !== b && e.isCampGuard && e.chunkId === b.chunkId && e.hp > 0
      );
      if (!stillGuarded) {
        if (!state.overrunCampFire || state.overrunCampFire.chunkId === b.chunkId) {
          state.overrunCampCleared = true;
        }
        onCampLiberated?.();
      }
    }
    if (b.isSiegeRaider) {
      const stillSieged = state.enemies.some(e => e !== b && e.isSiegeRaider && e.hp > 0);
      if (!stillSieged) {
        dropGold(state.goblinTrader.x, state.goblinTrader.z - 10, 25);
        vfx.spawnBurst(
          state.goblinTrader.x,
          state.goblinTrader.z,
          new Color4(1, 0.88, 0.34, 1),
          20,
          16,
          new Color4(1, 0.98, 0.78, 1)
        );
        onSiegeCleared?.();
      }
    }

    const def = CREATURES[b.kind];
    if (def.combat.deathSfx) sfx.play(def.combat.deathSfx);
    if (def.combat.deathVfx === "feathers") {
      vfx.spawnBurst(b.x, b.z, new Color4(1, 0.98, 0.92, 1), 22, 14, new Color4(0.93, 0.88, 0.76, 1));
    } else if (def.combat.deathSplatterCount > 0) {
      vfx.spawnSplatter(b.x, b.z, def.combat.splatter, def.combat.deathSplatterCount, 1.15);
    }

    // Test horde monsters drop containers only ~7% of the time (leaders always drop) to keep stress runs crisp & readable.
    if (b.isStressMob && !b.isLeader && Math.random() >= 0.07) {
      if (b.kind === "human") {
        let stripped = false;
        for (const k in b.equipped) {
          if (b.equipped[k as keyof EquippedMap]) {
            delete b.equipped[k as keyof EquippedMap];
            stripped = true;
          }
        }
        if (stripped) {
          if (b.sheet) void b.sheet.compose(b.equipped, b.skinTone ?? 0, b.equippedEnchants);
          else npcSheetPool.refreshIfOwned(b);
        }
      }
      pose(b, "death", t);
      return;
    }

    const st = getLiveHeroStats(state);
    const mobStats = b.actorStats;
    const mobDropMult = mobStats ? mobStats.dropRateMult : 1;
    const mobRareMult = mobStats ? mobStats.rareFindMult : 1;
    const isTreasure = Boolean(b.isTreasureMob);
    const packCount = Math.max(1, b.packCount ?? 1);
    const packScale = isTreasure || b.isLeader ? 1 : getPackItemDropScale(packCount);
    const effDropMult = st.dropRateMult * (isTreasure ? 1.85 : 1) * (1 + (mobDropMult - 1) * 0.35);
    const effRareMult = st.rareFindMult * (isTreasure ? 2.25 : 1) * (1 + (mobRareMult - 1) * 0.45);

    const rawBaseGold = def.loot.baseGold ? def.loot.baseGold(b.danger) : 0;
    const packBonusGold = !isTreasure && packCount >= 3 && rawBaseGold === 0 && b.isLeader ? Math.min(12, packCount * 2) : 0;
    const treasureBaseGold = isTreasure ? Math.max(24, (rawBaseGold || 10) * 3.5) : rawBaseGold + packBonusGold;
    const goldVal =
      treasureBaseGold > 0
        ? Math.max(1, Math.round(treasureBaseGold * (1 + (effRareMult - 1) * 0.38)))
        : 0;

    // Consolidated pack drops: large non-leader swarm minions sometimes skip dropping extra empty bags so 200-slot bags stay clean.
    if (!isTreasure && !b.isLeader && packCount >= 4 && b.kind !== "human" && goldVal <= 0 && Math.random() > Math.max(0.35, packScale)) {
      pose(b, "death", t);
      return;
    }

    const parcelItems: string[] = [];
    let wornGoldValue = 0;

    if (b.kind === "human") {
      const worn = Object.entries(b.equipped).filter(([, id]) => Boolean(id)) as [keyof EquippedMap, string][];
      const intactOdds = Math.min(isTreasure ? 0.72 : 0.55, (0.3 * effDropMult + (isTreasure ? 0.2 : 0)) * packScale);
      for (let i = 0; i < worn.length; i++) {
        const [slot, id] = worn[i];
        wornGoldValue += ITEMS[id]?.price ?? 0;
        const intact = Math.random() < intactOdds;
        const dropId = intact ? id : rollDestroyedScrapId(id);
        if (intact || isTreasure || packCount <= 2 || Math.random() < packScale * 1.25) {
          parcelItems.push(dropId);
        }
        if (!intact && hasWoodenHaft(id) && dropId !== "loot-wood-scraps" && Math.random() < 0.65 * packScale) {
          parcelItems.push("loot-wood-scraps");
        }
        delete b.equipped[slot];
      }
      if (worn.length) {
        if (b.sheet) void b.sheet.compose(b.equipped, b.skinTone ?? 0, b.equippedEnchants);
        else npcSheetPool.refreshIfOwned(b);
      }
    }

    let rolledCharacteristic = false;
    for (const spec of def.loot.characteristic) {
      if (spec.chance === "always") {
        const lo = spec.minQty ?? 1;
        const hi = Math.max(lo, spec.maxQty ?? lo);
        const rawQty = lo + Math.floor(Math.random() * (hi - lo + 1));
        const qty = Math.max(1, Math.round(rawQty * (packCount >= 3 && !isTreasure ? Math.max(0.5, packScale) : 1)));
        for (let i = 0; i < qty; i++) parcelItems.push(spec.id);
        rolledCharacteristic = true;
      } else if (Math.random() < Math.min(0.95, spec.chance * effDropMult * packScale)) {
        parcelItems.push(spec.id);
        rolledCharacteristic = true;
      }
    }
    // Guarantee every wildlife Material Pack holds that exact killed creature's signature drop (never empty).
    if (b.kind !== "human" && !rolledCharacteristic && def.loot.characteristic.length > 0) {
      parcelItems.push(def.loot.characteristic[0].id);
    }

    const woodChance = def.loot.woodChance * effDropMult * packScale;
    const grassChance = def.loot.grassChance * effDropMult * packScale;
    if (woodChance > 0 && Math.random() < Math.min(0.85, woodChance)) {
      parcelItems.push("loot-firewood");
    } else if (grassChance > 0 && Math.random() < Math.min(0.85, grassChance)) {
      parcelItems.push("loot-dry-grass");
    }

    if (def.loot.bonusFeatherChance > 0 && Math.random() < Math.min(0.6, def.loot.bonusFeatherChance * effDropMult * packScale)) {
      const n = 1 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) parcelItems.push("loot-feather");
    }
    if (Math.random() < Math.min(0.32, 0.1 * effDropMult * packScale)) {
      parcelItems.push("loot-stone");
    }
    if (
      (isTreasure || b.kind === "human" || baseSpecies(b.kind) === "bear" || baseSpecies(b.kind) === "shroom" || b.kind === "amber_ooze") &&
      Math.random() < Math.min(isTreasure ? 0.65 : 0.25, (isTreasure ? 0.35 : 0.07) * effRareMult * packScale)
    ) {
      parcelItems.push("loot-bronze");
    }

    const discoveryCtx = getDiscoveryCtx(state, getGroundItemIds());
    if (isTreasure) {
      discoveryCtx.luckMult = (discoveryCtx.luckMult ?? 1) * 3.2;
      // Mu Online Golden Monster bonus: guarantee rare wearable equipment / high-tier crafting loot!
      const goldenGearIds = Object.keys(ITEMS).filter(id => {
        const it = ITEMS[id];
        return it && (it.star === 2 || (it.star === 1 && Math.random() < 0.6) || (it.star === 3 && Math.random() < 0.28));
      });
      if (goldenGearIds.length > 0) {
        parcelItems.push(goldenGearIds[Math.floor(Math.random() * goldenGearIds.length)]);
      }
      if (!parcelItems.includes("loot-bronze")) {
        parcelItems.push(Math.random() < 0.65 ? "loot-bronze" : "loot-metal-scraps");
      }
    }
    const discoveryDrop = rollEnemyDiscoveryDrop(
      isTreasure && def.loot.discoveryTier === "weak" ? "bandit" : def.loot.discoveryTier,
      discoveryCtx
    );
    if (discoveryDrop) {
      if (discoveryDrop === "loot-gold-shot") {
        const stackQty =
          def.loot.discoveryTier === "boss"
            ? 5 + Math.floor(Math.random() * 4)
            : def.loot.discoveryTier === "bandit"
              ? 3 + Math.floor(Math.random() * 3)
              : 2 + Math.floor(Math.random() * 3);
        for (let k = 0; k < stackQty; k++) parcelItems.push(discoveryDrop);
      } else {
        parcelItems.push(discoveryDrop);
      }
    }

    const cleanSource = b.name.replace(/\s+\d+$/, "");
    const distinctTypes = new Set(parcelItems).size;
    let containerId =
      b.kind === "human"
        ? pickArmedCorpseChestId(wornGoldValue + (isTreasure ? 75 : 0), Boolean(discoveryDrop), effRareMult)
        : pickWildlifePackId(
            isTreasure || b.isBoss ? "boss" : def.loot.discoveryTier,
            b.danger,
            distinctTypes,
            goldVal,
            Boolean(discoveryDrop),
            effRareMult
          );
    if (isTreasure && containerId === "chest-wooden") containerId = "chest-red";
    if (isTreasure && containerId === "chest-iron") containerId = "chest-red";
    if (isTreasure && (containerId === "pack-0" || containerId === "pack-1")) containerId = "pack-2";

    // Chaos Gem drops:
    // - Bosses ALWAYS drop 1..3 Chaos Gems (higher odds of 2 or 3 on tougher bosses).
    // - Armed corpse chests (`0★–3★`) scale with chest rarity + bandit strength.
    // - Tougher wildlife loot bags scale smoothly with species potency, mutations, danger & elite status.
    if (!b.isStressMob) {
      if (b.isBoss) {
        const bossToughness01 = Math.max(
          0,
          Math.min(
            1,
            (b.level - 2) * 0.065 +
              Math.max(0, b.danger - 0.45) * 0.48 +
              Math.max(0, ((SPECIES_BASE_COST[b.kind] ?? 11) - 11) * 0.01)
          )
        );
        const bossGemQty = rollBossChaosGemCount(bossToughness01, effRareMult);
        for (let k = 0; k < bossGemQty; k++) parcelItems.push("loot-chaos-gem");
        // Boss Trophy Drops (~48% base * rareMult): Wings (lower-lvl bosses favor 0★–1★; high-lvl bosses favor 2★–3★) & Long/Grand Capes!
        const bossTrophyChance = Math.min(0.75, 0.48 * effRareMult);
        if (Math.random() < bossTrophyChance) {
          const dropWings = Math.random() < 0.58;
          const rTier = Math.random();
          if (dropWings) {
            const wStar: 0 | 1 | 2 | 3 =
              bossToughness01 < 0.35
                ? (rTier < 0.60 ? 0 : rTier < 0.92 ? 1 : 2)
                : bossToughness01 < 0.70
                  ? (rTier < 0.15 ? 0 : rTier < 0.60 ? 1 : rTier < 0.93 ? 2 : 3)
                  : (rTier < 0.12 ? 1 : rTier < 0.65 ? 2 : 3);
            const sp = baseSpecies(b.kind);
            const theme: "seraph" | "abyss" | "astral" =
              sp === "skeleton" || sp === "spider" || sp === "boar"
                ? "abyss"
                : sp === "shroom" || sp === "slime" || sp === "wolf"
                  ? "astral"
                  : Math.random() < 0.65
                    ? "seraph"
                    : "abyss";
            parcelItems.push(`wings-${theme}-${wStar}`);
          } else {
            const capePool =
              bossToughness01 < 0.35
                ? (rTier < 0.55
                    ? ["back-cape-1", "back-cloak-1", "back-mantle-1"]
                    : ["back-cape-2", "back-cloak-2", "back-mantle-2", "back-quiver-1", "back-pack-1"])
                : bossToughness01 < 0.70
                  ? (rTier < 0.20
                      ? ["back-cape-1", "back-cloak-1", "back-mantle-1"]
                      : rTier < 0.80
                        ? ["back-cape-2", "back-cloak-2", "back-mantle-2", "back-quiver-2", "back-pack-2"]
                        : ["back-cape-3", "back-cloak-3", "back-mantle-3"])
                  : (rTier < 0.35
                      ? ["back-cape-2", "back-cloak-2", "back-mantle-2", "back-quiver-2", "back-pack-2"]
                      : ["back-cape-3", "back-cloak-3", "back-mantle-3", "back-quiver-3", "back-pack-3"]);
            parcelItems.push(capePool[Math.floor(Math.random() * capePool.length)]);
          }
        }
        if (b.kind === "human" && (containerId === "chest-wooden" || containerId === "chest-iron")) {
          containerId = "chest-red";
        } else if (b.kind !== "human" && (CHESTS[containerId]?.star ?? 0) < 3) {
          containerId = "pack-3";
        }
      } else {
        let chaosChance = 0;
        if (isTreasure) {
          chaosChance = Math.min(0.85, 0.5 * effRareMult);
        } else if (b.kind === "human") {
          const chestStar = (CHESTS[containerId]?.star ?? 0) as 0 | 1 | 2 | 3;
          const chestBase = CHEST_CHAOS_GEM_CHANCE[chestStar];
          const foeBonus =
            Math.max(0, b.danger - 0.2) * 0.02 + (b.level - 1) * 0.003 + (b.isLeader ? 0.045 : 0);
          chaosChance = Math.min(
            0.85,
            Math.max(chestBase * 0.55 * effRareMult, (chestBase + foeBonus) * effRareMult * packScale)
          );
        } else {
          const baseChance = computeWildlifeChaosGemChance({
            kind: b.kind,
            mutationStar: (b.mutation?.star ?? 0) as 0 | 1 | 2 | 3,
            danger: b.danger,
            isLeader: Boolean(b.isLeader),
          });
          chaosChance = Math.min(0.85, baseChance * effRareMult * packScale);
        }
        if (chaosChance > 0 && Math.random() < chaosChance) {
          parcelItems.push("loot-chaos-gem");
          if (b.kind !== "human" && containerId === "pack-0") {
            containerId = "pack-1";
          }
        }
        // Theme-matched Wing drops from Rare Monsters (Golden Treasure Mobs, 2★–3★ Mutated Beasts, Elite Leaders)
        const mutStar = b.mutation?.star ?? 0;
        const rareWingChance = isTreasure
          ? Math.min(0.48, 0.26 * effRareMult)
          : mutStar >= 3
            ? Math.min(0.30, 0.14 * effRareMult)
            : mutStar >= 2 || b.isLeader
              ? Math.min(0.16, 0.06 * effRareMult)
              : 0;
        if (rareWingChance > 0 && Math.random() < rareWingChance) {
          const sp = baseSpecies(b.kind);
          const theme: "seraph" | "abyss" | "astral" =
            sp === "skeleton" || sp === "spider" || sp === "boar" || b.mutation?.kind === "rabid"
              ? "abyss"
              : sp === "shroom" || sp === "slime" || sp === "wolf"
                ? "astral"
                : "seraph";
          const rw = Math.random();
          const wStar: 0 | 1 | 2 | 3 =
            isTreasure && b.danger >= 1.25 && rw < 0.14
              ? 3
              : (b.danger >= 0.72 || isTreasure) && rw < 0.42
                ? 2
                : b.danger >= 0.35 || rw < 0.48
                  ? 1
                  : 0;
          parcelItems.push(`wings-${theme}-${wStar}`);
          if (b.kind !== "human" && (CHESTS[containerId]?.star ?? 0) < 2) {
            containerId = "pack-2";
          }
        }
      }
    }

    if (b.kind === "human" && parcelItems.length === 0) {
      parcelItems.push("loot-scraps");
    }
    const botAutoCollect = true;
    const minDropZ = isEditorMode ? 24 : depth(state.southClampRow + 40);
    const dropZ = Math.max(minDropZ, b.z - 6);
    const { merged } = dropChestWithMerge(
      containerId,
      b.x,
      dropZ,
      0,
      { items: parcelItems, gold: goldVal, source: cleanSource },
      botAutoCollect
    );
    const cStar = CHESTS[containerId]?.star ?? 0;
    if (!merged) {
      if (t - dropVfxWindowStart > 0.15) {
        dropVfxWindowStart = t;
        dropVfxWindowCount = 0;
      }
      if (dropVfxWindowCount < 2) {
        dropVfxWindowCount++;
        sfx.playLootDrop(cStar);
        vfx.spawnAbilityRing(
          b.x,
          dropZ,
          10,
          cStar >= 2 ? 46 : 36,
          0.36,
          cStar >= 3 ? "#e8fbff" : "#ffffff",
          0,
          0,
          0.9,
          1.1
        );
        vfx.spawnBurst(
          b.x,
          dropZ,
          cStar >= 3 ? new Color4(0.86, 0.96, 1, 1) : new Color4(1, 1, 1, 1),
          cStar >= 2 ? 16 : 11,
          13,
          new Color4(1, 1, 1, 1)
        );
      }
    } else if (cStar >= 2) {
      sfx.playLootDrop(cStar);
    }

    pose(b, "death", t);
  }

  function buildPlacedChestParcel(chestId: string, plan: ChunkPlan, dropIdx: number): ContainerParcel {
    const rng = createRng(hashSeed(plan.runSeed, "placed-chest-loot", plan.chunkIndex, dropIdx));
    const star = (CHESTS[chestId]?.star ?? 0) as 0 | 1 | 2 | 3;
    const items: string[] = [];
    if (isMaterialPack(chestId)) {
      const foodPool = ["loot-wolf-meat", "loot-pork-chop", "loot-raw-chicken", "loot-egg", "loot-cow-milk"];
      items.push(rng.pick(foodPool));
      items.push(star >= 2 ? "loot-metal-scraps" : "loot-wood-scraps");
      if (star >= 1 || rng.chance(0.5)) items.push("loot-firewood");
      if (PACK_CHAOS_GEM_CHANCE[star] > 0 && rng.chance(Math.min(0.65, PACK_CHAOS_GEM_CHANCE[star] * plan.rareMult))) {
        items.push("loot-chaos-gem");
      }
      return {
        items,
        gold: Math.round(rng.int(4, 10 + star * 6) * plan.rareMult),
        source: plan.weirdEvent?.title ?? "Roadside Pack",
      };
    }
    const targetGearStar = Math.min(3, Math.max(0, star + (rng.chance(0.28 * plan.rareMult) ? 1 : 0)));
    const gearPool = Object.keys(ITEMS).filter(id => {
      const it = ITEMS[id];
      if (!it || it.noStar || it.star !== targetGearStar) return false;
      if (it.slot === "wings") return false;
      if (it.backKind === "cape" && it.star >= 2) return false;
      return true;
    });
    if (gearPool.length > 0) {
      items.push(rng.pick(gearPool));
    }
    if (star >= 3 && rng.chance(0.26 * plan.rareMult)) {
      const eventTrophies = [
        "back-cape-2", "back-cloak-2", "back-mantle-2",
        "back-cape-3", "back-cloak-3", "back-mantle-3",
        "wings-seraph-1", "wings-abyss-1", "wings-astral-1",
        "wings-seraph-2", "wings-abyss-2", "wings-astral-2",
      ] as const;
      items.push(rng.pick(eventTrophies));
    }
    if (star >= 3 && rng.chance(0.5)) {
      items.push("loot-gold-ore");
    } else if (star >= 2 && rng.chance(0.55)) {
      items.push(rng.chance(0.6) ? "loot-bronze" : "loot-iron-ore");
    } else {
      items.push(rng.pick(["loot-iron-ore", "loot-metal-scraps", "loot-leather-scraps", "loot-stone", "loot-wood-scraps"] as const));
    }
    if (rng.chance(0.45)) {
      items.push(rng.pick(["ammo-arrow-1", "ammo-arrow-2", "loot-cow-milk"] as const));
    }
    if (rng.chance(Math.min(0.75, CHEST_CHAOS_GEM_CHANCE[star] * plan.rareMult))) {
      items.push("loot-chaos-gem");
    }
    const baseGold = star >= 3 ? rng.int(28, 52) : star === 2 ? rng.int(18, 34) : star === 1 ? rng.int(11, 22) : rng.int(6, 14);
    return {
      items,
      gold: Math.max(4, Math.round(baseGold * plan.rareMult)),
      source: plan.weirdEvent?.title ?? "Roadside Chest",
    };
  }

  function evictChunkEntities(chunkId: number) {
    const { enemies } = state;
    let write = 0;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.friendly && !en.isStressMob && en.chunkId === chunkId) {
        clearActorTargetRefs(en);
        disposeActor(en);
      } else {
        enemies[write++] = en;
      }
    }
    enemies.length = write;

    for (let i = allDrops.length - 1; i >= 0; i--) {
      if (allDrops[i].chunkId === chunkId) {
        destroyDrop(allDrops[i]);
      }
    }
  }

  function spawnChunkEntities(plan: ChunkPlan) {
    evictChunkEntities(plan.chunkIndex);
    actorFactory.setMinWorldZ(isEditorMode ? 24 : depth(state.southClampRow + 60));
    if (plan.chunkIndex < 0) return;

    const heroLuckMult = getLiveHeroStats(state).rareFindMult * plan.rareMult;
    // ~2.5x slower progression cadence along the procedural road.
    const effStretch = 1 + Math.floor(plan.chunkIndex / 8);
    const zoneProgress01 = Math.min(1, plan.chunkIndex * 0.045);
    let chunkHasTreasure = state.enemies.some(e => e.hp > 0 && e.isTreasureMob);

    for (let i = 0; i < plan.encounters.length; i++) {
      const enc = plan.encounters[i];
      if (enc.isOverrunGarrison) {
        const spot =
          fires.find(f => f.chunkId === plan.chunkIndex && f.isOverrun) ??
          fires.find(f => f.chunkId === plan.chunkIndex) ??
          null;
        if (spot) {
          setCampfireCold(spot);
          state.overrunCampFire = spot;
          state.overrunCampCleared = false;
        }
        const cRow = spot ? spot.row : enc.row;
        const cX = spot ? spot.x : enc.x;
        const units = rollOverrunCampGarrison({
          campRow: cRow,
          campX: cX,
          roadAtCampX: plan.evalRoadX(cRow),
          stretch: effStretch,
        });
        for (let uIdx = 0; uIdx < units.length; uIdx++) {
          const u = units[uIdx];
          const exactBaseX = plan.evalRoadX(cRow);
          const actor = makeActorFromRolledUnit(u, cRow, 0, exactBaseX);
          actor.chunkId = plan.chunkIndex;
          actor.isCampGuard = true;
          actor.start = state.time;
          actor.next = state.time;
          state.enemies.push(actor);
        }
        continue;
      }

      const allowTreasure =
        !chunkHasTreasure &&
        !enc.brawlFaction &&
        !enc.isAmbushHidden &&
        !enc.isSiegeRaider &&
        plan.chunkIndex >= 1;
      const group = rollEpbEncounterGroup({
        kind: enc.kind,
        zoneProgress01,
        stretch: effStretch,
        heroLuckMult,
        branchMult: enc.epbMult ?? 1,
        forceSingle: enc.forceSingle,
        minCountOverride: enc.minCountOverride,
        maxCountOverride: enc.maxCountOverride,
        allowTreasure,
        shortRoadSparse: enc.forceShortSparse ?? (plan.chunkIndex <= 2),
        forceTreasure: enc.forceTreasure,
        forceLeader: enc.forceLeader,
        customTitle: enc.customTitle,
      });
      if (group.some(u => u.isTreasureMob)) chunkHasTreasure = true;

      const baseRoadX = plan.evalRoadX(enc.row);
      const baseOffsetX = enc.x - baseRoadX;
      for (let g = 0; g < group.length; g++) {
        const u = g === 0 ? { ...group[0], offsetXDelta: 0, rowDelta: 0 } : group[g];
        const actor = makeActorFromRolledUnit(u, enc.row, baseOffsetX, enc.x);
        actor.chunkId = plan.chunkIndex;
        actor.brawlFaction = enc.brawlFaction;
        actor.isAmbushHidden = enc.isAmbushHidden;
        actor.ambushTriggerX = enc.ambushTriggerX;
        actor.ambushTriggerRow = enc.ambushTriggerRow;
        actor.ambushSnare = enc.ambushSnare;
        actor.isSiegeRaider = enc.isSiegeRaider;
        actor.start = state.time;
        actor.next = state.time;
        state.enemies.push(actor);
      }
    }

    for (let i = 0; i < plan.groundDrops.length; i++) {
      const gd = plan.groundDrops[i];
      const dz = depth(gd.row);
      if (gd.kind === "gold") {
        dropGold(gd.x, dz, gd.goldValue ?? 5, plan.chunkIndex);
      } else if (gd.kind === "item" && gd.itemId) {
        dropItem(gd.itemId, gd.x, dz, 0, plan.chunkIndex);
      } else if (gd.kind === "chest" && gd.chestId) {
        dropChest(
          gd.chestId,
          gd.x,
          dz,
          0,
          buildPlacedChestParcel(gd.chestId, plan, i),
          true,
          plan.chunkIndex,
          Boolean(gd.requireClosePickup)
        );
      }
    }

    if (
      plan.weirdEvent?.id === "sieged_trader" &&
      plan.weirdEvent.siegedTraderX !== undefined &&
      plan.weirdEvent.siegedTraderRow !== undefined
    ) {
      const tx = Math.max(46, Math.min(worldMaxX - 46, plan.weirdEvent.siegedTraderX));
      const tz = depth(plan.weirdEvent.siegedTraderRow);
      state.goblinTrader.x = tx;
      state.goblinTrader.z = tz;
      state.goblinTrader.dir = "south";
      state.traderMule.x = Math.max(46, Math.min(worldMaxX - 46, tx + (tx < worldCenterX ? -24 : 24)));
      state.traderMule.z = tz + 14;
      state.traderMule.dir = "south";
      traderState = "camp";
      traderWaypoints = [];
      traderStayUntil = state.time + 360;
    }
  }

  function evictEntitiesSouthOf(maxSouthRow: number) {
    actorFactory.setMinWorldZ(isEditorMode ? 24 : depth(state.southClampRow + 60));
    const cutoffRow = maxSouthRow + 160;
    const { enemies } = state;
    let write = 0;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.friendly && rowFromZ(en.z) > cutoffRow) {
        clearActorTargetRefs(en);
        disposeActor(en);
      } else {
        enemies[write++] = en;
      }
    }
    enemies.length = write;

    for (let i = allDrops.length - 1; i >= 0; i--) {
      if (rowFromZ(allDrops[i].z) > cutoffRow) {
        destroyDrop(allDrops[i]);
      }
    }
  }

  /** Guardrail #8: Recycle the singleton Goblin Trader + Pack Mule ahead when `> 1.5` chunks south of the Bot. */
  function recycleTraderIfFarSouth() {
    if (isEditorMode) return;
    if (state.enemies.some(e => e.isSiegeRaider && e.hp > 0)) return;
    const thresholdZ = (1.5 * PLAY_CHUNK_HEIGHT) / Math.SQRT1_2;
    if (state.hero.z - state.goblinTrader.z <= thresholdZ) return;

    const aheadCamps: number[] = [];
    for (let i = 0; i < fires.length; i++) {
      if (isCampfireActivelyOverrun(fires[i])) continue;
      if (depth(fires[i].row) >= state.hero.z - 220) {
        aheadCamps.push(i);
      }
    }
    if (aheadCamps.length > 0) {
      traderCampIdx = aheadCamps[Math.floor(Math.random() * aheadCamps.length)];
      const pos = campStandPos(fires[traderCampIdx]);
      state.goblinTrader.x = pos.gx;
      state.goblinTrader.z = pos.gz;
      state.goblinTrader.dir = "south";
      state.traderMule.x = pos.mx;
      state.traderMule.z = pos.mz;
      state.traderMule.dir = "south-west";
      traderState = "camp";
      traderWaypoints = [];
      traderStayUntil = state.time + TRADER_STAY_MIN + Math.random() * (TRADER_STAY_MAX - TRADER_STAY_MIN);
      return;
    }

    const aheadRow = rowFromZ(state.hero.z) - 920;
    const side = Math.random() < 0.5 ? -1 : 1;
    const gx = Math.max(54, Math.min(worldMaxX - 54, road(aheadRow) + side * 66));
    const gz = depth(aheadRow);
    state.goblinTrader.x = gx;
    state.goblinTrader.z = gz;
    state.goblinTrader.dir = "south";
    state.traderMule.x = Math.max(46, Math.min(worldMaxX - 46, gx + side * 24));
    state.traderMule.z = gz + 14;
    state.traderMule.dir = "south";
    traderState = "camp";
    traderWaypoints = [];
    traderStayUntil = state.time + 120;
  }

  function rebaseZ(shiftZ: number) {
    if (shiftZ === 0) return;
    actorFactory.setMinWorldZ(isEditorMode ? 24 : depth(state.southClampRow + 60));
    actorFactory.rebaseWeaponCardsZ(shiftZ);
    state.hero.z += shiftZ;
    state.hero.wanderZ += shiftZ;
    state.goblinTrader.z += shiftZ;
    state.goblinTrader.wanderZ += shiftZ;
    state.traderMule.z += shiftZ;
    state.traderMule.wanderZ += shiftZ;
    for (let i = 0; i < traderWaypoints.length; i++) {
      traderWaypoints[i].z += shiftZ;
    }

    enemyBuckets.length = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      const en = state.enemies[i];
      en.z += shiftZ;
      en.wanderZ += shiftZ;
      en.zBucket = undefined;
      if (en.specialCast) {
        en.specialCast.originZ += shiftZ;
        en.specialCast.aimZ += shiftZ;
      }
      syncEnemyBucket(en);
    }

    dropBuckets.length = 0;
    for (let i = 0; i < allDrops.length; i++) {
      const d = allDrops[i];
      d.z += shiftZ;
      d.zBucket = bucketOf(d.z);
      let bucket = dropBuckets[d.zBucket];
      if (!bucket) dropBuckets[d.zBucket] = bucket = [];
      bucket.push(d);
      if (d.kind === "item") {
        d.mesh.position.z += shiftZ;
        (d.shine.emitter as InstanceType<typeof V>).z += shiftZ;
      }
    }
  }

  const colActors: Actor[] = [];
  const colRad: number[] = [];
  const colInvMass: number[] = [];
  const colDx: number[] = [];
  const colDz: number[] = [];

  /**
   * Zero-GC StarCraft-style exclusion principle: keeps live mobs and the Bot from stacking on top of each other.
   * Uses a preallocated buffer over active Z-buckets (`O(N)` neighborhood) with higher effective mass on
   * attacking/stationary frontline units so arriving reinforcements naturally flow around and surround the target.
   */
  function resolveActorCollisions(dt: number): void {
    if (dt <= 0) return;
    colActors.length = 0;
    const hero = state.hero;
    const heroCanFly = Boolean(
      hero.hp > 0 && hero.equipped.wings && (ITEMS[hero.equipped.wings]?.star ?? 0) >= 2
    );
    if (hero.hp > 0) {
      colActors.push(hero);
    }
    const orthoTop = camera.orthoTop ?? 340;
    const scanRadZ = (orthoTop + 260) * Math.SQRT2;
    const stamp = ++visitStamp;
    if (enemyBuckets.length > 0) {
      const b0 = bucketOf(hero.z - scanRadZ);
      const b1 = Math.min(enemyBuckets.length - 1, bucketOf(hero.z + scanRadZ));
      for (let b = b0; b <= b1; b++) {
        const bucket = enemyBuckets[b];
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const en = bucket[i];
          if (!en || en.hp <= 0 || en.isAmbushHidden || visitedActors.get(en) === stamp) continue;
          visitedActors.set(en, stamp);
          colActors.push(en);
        }
      }
    }
    const n = colActors.length;
    if (n <= 1) return;

    for (let i = 0; i < n; i++) {
      const a = colActors[i];
      colRad[i] = actorCollisionRadius(a);
      let invM = 1.0;
      if (a === hero) {
        invM = heroCanFly ? 0.14 : state.steerTarget || state.atCamp || state.atPond ? 0.26 : 0.48;
      } else if (a.isTestDummy) {
        invM = 0.0;
      } else if (a.isBoss) {
        invM = 0.28;
      } else if (a.isLeader) {
        invM = 0.48;
      }
      // Stationary or mid-swing frontline fighters resist being shoved so incoming mobs wrap around them.
      if (a !== hero && invM > 0 && (a.action === "attack1" || a.action === "attack2" || a.action === "idle")) {
        invM = Math.min(invM, 0.48);
      }
      colInvMass[i] = invM;
      colDx[i] = 0;
      colDz[i] = 0;
    }

    const stiffness = Math.min(1, 0.58 + dt * 6.5);
    for (let i = 0; i < n; i++) {
      const a = colActors[i];
      const ra = colRad[i];
      const ia = colInvMass[i];
      const ax = a.x;
      const az = a.z;
      for (let j = i + 1; j < n; j++) {
        const b = colActors[j];
        const ib = colInvMass[j];
        const invSum = ia + ib;
        if (invSum <= 0) continue;
        // Skip hero-vs-enemy collision while hero is soaring overhead on 2★–3★ wings
        if (heroCanFly && (a === hero || b === hero)) continue;
        const minDist = ra + colRad[j];
        const dx = b.x - ax;
        if (Math.abs(dx) >= minDist) continue;
        const dzIso = (b.z - az) * Math.SQRT1_2;
        if (Math.abs(dzIso) >= minDist) continue;
        const dSq = dx * dx + dzIso * dzIso;
        if (dSq >= minDist * minDist) continue;
        let nx: number;
        let nzIso: number;
        let dist: number;
        if (dSq > 0.0004) {
          dist = Math.sqrt(dSq);
          nx = dx / dist;
          nzIso = dzIso / dist;
        } else {
          const ang = ((a.uid * 1.6180339 + b.uid * 2.3999632) % (Math.PI * 2));
          nx = Math.cos(ang);
          nzIso = Math.sin(ang);
          dist = 0;
        }
        const overlap = (minDist - dist) * stiffness;
        let pushA: number;
        let pushB: number;
        if (a === hero) {
          // Player Bot never pushes mobs around; hero yields and smoothly skirts past.
          pushA = overlap;
          pushB = 0;
          if (Math.abs(nx) < 0.4) {
            const side = Math.abs(dx) > 0.5 ? (dx > 0 ? -1 : 1) : b.uid & 1 ? 1 : -1;
            const slide = overlap * 0.32 * side;
            colDx[i] += -nzIso * slide;
            colDz[i] += nx * Math.SQRT2 * slide;
          }
        } else if (b === hero) {
          pushA = 0;
          pushB = overlap;
          if (Math.abs(nx) < 0.4) {
            const side = Math.abs(dx) > 0.5 ? (dx > 0 ? 1 : -1) : a.uid & 1 ? 1 : -1;
            const slide = overlap * 0.32 * side;
            colDx[j] += -nzIso * slide;
            colDz[j] += nx * Math.SQRT2 * slide;
          }
        } else {
          pushA = overlap * (ia / invSum);
          pushB = overlap * (ib / invSum);
        }
        colDx[i] -= nx * pushA;
        colDz[i] -= nzIso * Math.SQRT2 * pushA;
        colDx[j] += nx * pushB;
        colDz[j] += nzIso * Math.SQRT2 * pushB;
      }
    }

    const minZBound = isEditorMode ? 24 : depth(state.southClampRow + 60);
    for (let i = 0; i < n; i++) {
      const pdx = colDx[i];
      const pdz = colDz[i];
      if (Math.abs(pdx) < 0.02 && Math.abs(pdz) < 0.02) continue;
      const a = colActors[i];
      const prevX = a.x;
      const prevZ = a.z;
      const clampX = Math.max(24, Math.min(worldMaxX - 24, prevX + Math.max(-18, Math.min(18, pdx))));
      const clampZ = Math.max(minZBound, Math.min(maxWorldZ, prevZ + Math.max(-24, Math.min(24, pdz))));
      const canFly = a === hero && heroCanFly;
      if (canFly) {
        a.x = clampX;
        a.z = clampZ;
      } else {
        const res = resolveWaterWalkable(prevX, prevZ, clampX, clampZ);
        a.x = res.x;
        a.z = res.z;
      }
      if (a !== hero) syncEnemyBucket(a);
    }
  }

  return {
    getHpBarMat: actorFactory.getHpBarMat,
    setHeroPreview: actorFactory.setHeroPreview,
    beginActorFrame,
    commitActorFrame,
    getHordeStats,
    spawnHordeStressWave,
    clearStressMobs,
    makeActor,
    disposeActor,
    pose,
    move,
    draw,
    forEachEnemyNearZ,
    tickActiveEnemies,
    resolveActorCollisions,
    spawnGoblinTrader,
    tickGoblinTrader,
    spawnTestDummy,
    spawnInitialEnemies,
    spawnChunkEntities,
    evictChunkEntities,
    evictEntitiesSouthOf,
    recycleTraderIfFarSouth,
    rebaseZ,
    composeAllHumanSheets,
    respawnDormantEnemy,
    respawnAllEnemies,
    tickCoinHudIcon,
    clearDrops,
    dropGold,
    spawnDropsAroundHero,
    spillOverflowToGround,
    findNearestDrop,
    collectDropsAtClient,
    collectDropsAlongClientSegment,
    tickDrops,
    handleEnemyDeath,
  };
}

export type SpawnerSystem = ReturnType<typeof createSpawnerSystem>;
