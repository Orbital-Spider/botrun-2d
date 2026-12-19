import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Vector3 as V } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { sfx } from "./audio";
import { type EnchantLevel, ITEMS } from "./data/items";
import type { EnchantTrailSystem } from "./enchant-trails";
import type { AtlasCanvasSource, HeroQuadSink } from "./hero-preview";
import type { Actor, RunState } from "./state";
import { attachWorldFog, worldFogState } from "./weather";
import { SHADOW_ONLY, cast, scene } from "./world";

const ATLAS_SIZE = 512;
const SQRT2 = Math.SQRT2;
const SQRT1_2 = Math.SQRT1_2;

// 8-direction 3D ground heading angles (+X = East, +Z = North, -Z = South) matching human-combat.png rows 0..7.
const ROW_THETA: readonly number[] = [
  0,                  // 0: east
  -Math.PI * 0.25,    // 1: south-east
  -Math.PI * 0.5,     // 2: south
  -Math.PI * 0.75,    // 3: south-west
  Math.PI,            // 4: west
  Math.PI * 0.75,     // 5: north-west
  Math.PI * 0.5,      // 6: north
  Math.PI * 0.25,     // 7: north-east
];

// Calibrated 8-dir x 7-col (col 0 idle + cols 1..6 running) 3D shoulder-blade back sockets on 96x96 human-combat.png
// Tuple: [px, py, camDepthOffset (<0 front of torso, >0 behind torso), strideRollRad]
type BackSocketTuple = readonly [number, number, number, number];
const BACK_3D_SOCKET: readonly (readonly BackSocketTuple[])[] = [
  // 0: East (back faces West / screen-left)
  [[44.2, 38.5, 0.8, 0], [43.6, 37.2, 0.8, 0.06], [43.4, 36.6, 0.8, 0.09], [44.0, 37.8, 0.8, 0.02], [44.4, 37.2, 0.8, -0.06], [44.6, 36.6, 0.8, -0.09], [44.2, 37.9, 0.8, -0.02]],
  // 1: South-East (back faces North-West, behind torso)
  [[46.2, 38.5, 2.2, 0], [45.8, 37.2, 2.2, 0.05], [45.6, 36.6, 2.2, 0.08], [46.0, 37.8, 2.2, 0.02], [46.4, 37.2, 2.2, -0.05], [46.6, 36.7, 2.2, -0.08], [46.2, 37.8, 2.2, -0.02]],
  // 2: South (back faces North, behind torso)
  [[48.0, 38.5, 2.6, 0], [47.7, 37.3, 2.6, 0.05], [47.6, 36.8, 2.6, 0.07], [48.0, 37.9, 2.6, 0.01], [48.3, 37.3, 2.6, -0.05], [48.4, 36.8, 2.6, -0.07], [48.0, 37.9, 2.6, -0.01]],
  // 3: South-West (back faces North-East, behind torso)
  [[49.8, 38.5, 2.2, 0], [49.4, 37.2, 2.2, -0.05], [49.2, 36.7, 2.2, -0.08], [49.6, 37.8, 2.2, -0.02], [50.2, 37.2, 2.2, 0.05], [50.4, 36.6, 2.2, 0.08], [50.0, 37.8, 2.2, 0.02]],
  // 4: West (back faces East / screen-right)
  [[51.8, 38.5, 0.8, 0], [51.4, 37.2, 0.8, -0.06], [51.2, 36.6, 0.8, -0.09], [51.8, 37.9, 0.8, -0.02], [52.4, 37.2, 0.8, 0.06], [52.6, 36.6, 0.8, 0.09], [52.0, 37.8, 0.8, 0.02]],
  // 5: North-West (back faces South-East, in front of torso)
  [[49.8, 38.5, -2.2, 0], [49.4, 37.3, -2.2, -0.05], [49.3, 36.7, -2.2, -0.08], [49.8, 37.8, -2.2, -0.02], [50.2, 37.3, -2.2, 0.05], [50.3, 36.7, -2.2, 0.08], [49.8, 37.8, -2.2, 0.02]],
  // 6: North (back faces South / camera, in front of torso)
  [[48.0, 38.5, -2.6, 0], [47.7, 37.3, -2.6, 0.05], [47.6, 36.8, -2.6, 0.07], [48.0, 37.9, -2.6, 0.01], [48.3, 37.3, -2.6, -0.05], [48.4, 36.8, -2.6, -0.07], [48.0, 37.9, -2.6, -0.01]],
  // 7: North-East (back faces South-West, in front of torso)
  [[46.2, 38.5, -2.2, 0], [45.8, 37.3, -2.2, 0.05], [45.7, 36.7, -2.2, 0.08], [46.2, 37.8, -2.2, 0.02], [46.6, 37.3, -2.2, -0.05], [46.7, 36.7, -2.2, -0.08], [46.2, 37.8, -2.2, -0.02]],
];

/** Per-quad +1/+2/+3 enchant & Golden Mob shader plugin matching WeaponEnchantPlugin. */
class BackEnchantPlugin extends MaterialPluginBase {
  constructor(mat: StandardMaterial) {
    super(mat, "BackEnchant", 215, {});
    this._enable(true);
  }
  override getClassName(): string { return "BackEnchantPlugin"; }
  override getUniforms() { return { externalUniforms: ["uBackTime"] }; }
  private bindUniforms(subMesh: SubMesh): void {
    subMesh.effect?.setFloat("uBackTime", worldFogState.time);
  }
  override bindForSubMesh(_u: UniformBuffer, _s: Scene, _e: AbstractEngine, subMesh: SubMesh): void {
    this.bindUniforms(subMesh);
  }
  override hardBindForSubMesh(_u: UniformBuffer, _s: Scene, _e: AbstractEngine, subMesh: SubMesh): void {
    this.bindUniforms(subMesh);
  }
  override getCustomCode(shaderType: string, shaderLanguage = ShaderLanguage.GLSL) {
    if (shaderType !== "fragment" || shaderLanguage !== ShaderLanguage.GLSL) return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform float uBackTime;`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `vec3 bcRawRgb = vec3(0.0); float bcRawAlpha = 0.0;`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `bcRawRgb = baseColor.rgb; bcRawAlpha = baseColor.a;`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#if defined(DIFFUSE) && defined(VERTEXCOLOR)
if (vColor.r >= 3.0) {
  if (bcRawAlpha < 0.45) discard;
  float bcLum = clamp(dot(bcRawRgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
  if (vColor.r < 7.0) {
    vec3 bcLight = vec3(max(0.0, vColor.r - 4.0), vColor.g, vColor.b);
    float bcMetal = smoothstep(0.03, 0.93, bcLum);
    vec3 bcGold = bcMetal < 0.46
      ? mix(vec3(0.24, 0.12, 0.015), vec3(0.96, 0.70, 0.10), bcMetal / 0.46)
      : mix(vec3(0.96, 0.70, 0.10), vec3(1.00, 0.96, 0.62), (bcMetal - 0.46) / 0.54);
    float bcSpec = pow(0.5 + 0.5 * sin((vPositionW.x * 0.10 + vPositionW.y * 0.12) - uBackTime * 3.8), 7.0) * (0.35 + 0.65 * bcMetal);
    baseColor.rgb = (bcGold + vec3(1.0, 0.97, 0.78) * bcSpec * 0.55) * bcLight;
  } else if (vColor.r < 11.0) {
    vec3 bcLight = vec3(max(0.0, vColor.r - 8.0), vColor.g, vColor.b);
    vec3 bcLit = max(bcLight, vec3(0.46, 0.46, 0.52));
    float bcBand = pow(0.5 + 0.5 * sin((vPositionW.x * 0.12 + vPositionW.y * 0.14) - uBackTime * 3.2), 6.0);
    baseColor.rgb = mix(bcRawRgb, vec3(0.36, 0.92, 1.00), 0.20) * bcLight + vec3(0.36, 0.94, 1.00) * (0.09 + bcBand * (0.34 + 0.38 * bcLum)) * bcLit;
  } else if (vColor.r < 15.0) {
    vec3 bcLight = vec3(max(0.0, vColor.r - 12.0), vColor.g, vColor.b);
    vec3 bcLit = max(bcLight, vec3(0.52, 0.46, 0.58));
    float bcBand = pow(0.5 + 0.5 * sin((vPositionW.x * 0.12 + vPositionW.y * 0.15) - uBackTime * 4.4), 5.0);
    float bcPulse = 0.5 + 0.5 * sin(uBackTime * 5.0);
    baseColor.rgb = mix(bcRawRgb, vec3(0.78, 0.36, 1.00), 0.26 + 0.08 * bcPulse) * bcLight + (vec3(0.78, 0.32, 1.00) * (0.16 + 0.12 * bcPulse) + vec3(1.00, 0.80, 1.00) * bcBand * (0.46 + 0.42 * bcLum)) * bcLit;
  } else {
    vec3 bcLight = vec3(max(0.0, vColor.r - 16.0), vColor.g, vColor.b);
    vec3 bcLit = max(bcLight, vec3(0.60, 0.50, 0.58));
    float bcBand = pow(0.5 + 0.5 * sin((vPositionW.x * 0.14 + vPositionW.y * 0.16) - uBackTime * 5.4), 4.5);
    float bcGold = pow(0.5 + 0.5 * sin((vPositionW.x * 0.16 - vPositionW.y * 0.12) + uBackTime * 4.2), 9.0);
    float bcPulse = 0.5 + 0.5 * sin(uBackTime * 6.2);
    vec3 bcShift = mix(vec3(1.00, 0.18, 0.56), vec3(0.68, 0.20, 1.00), 0.5 + 0.5 * sin(uBackTime * 3.5 + vPositionW.y * 0.12));
    baseColor.rgb = mix(bcRawRgb, bcShift, 0.32 + 0.10 * bcPulse) * bcLight + (bcShift * (0.20 + 0.16 * bcPulse) + vec3(1.00, 0.50, 0.78) * bcBand * (0.50 + 0.40 * bcLum) + vec3(1.00, 0.90, 0.38) * bcGold * (0.58 + 0.38 * bcLum)) * bcLit;
  }
}
#endif`,
    };
  }
}

interface DynamicQuadBatch {
  readonly mesh: Mesh;
  begin(): void;
  pushQuad(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    u0: number, u1: number, v0: number, v1: number,
    r: number, g: number, b: number, a?: number
  ): void;
  commit(): void;
}

function createDynamicQuadBatch(
  name: string,
  material: StandardMaterial,
  shadowOnly: boolean,
  withColors: boolean,
  initialCap = 128,
  getPreviewSink?: () => HeroQuadSink | null
): DynamicQuadBatch {
  const mesh = new Mesh(name, scene);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.useVertexColors = withColors;
  mesh.hasVertexAlpha = false;
  if (shadowOnly) {
    mesh.layerMask = SHADOW_ONLY;
    cast(mesh);
  }
  const big = new BoundingInfo(new V(-1e5, -1e5, -1e5), new V(1e5, 1e5, 1e5));
  mesh.setBoundingInfo(big);

  let cap = Math.max(16, initialCap);
  let pos = new Float32Array(cap * 12);
  let norm = new Float32Array(cap * 12);
  let uv = new Float32Array(cap * 8);
  let col = withColors ? new Float32Array(cap * 16) : null;
  let idx = new Uint32Array(cap * 6);
  let count = 0;

  const initStatic = () => {
    for (let i = 0; i < cap; i++) {
      const nOff = i * 12;
      norm[nOff + 1] = 1; norm[nOff + 4] = 1; norm[nOff + 7] = 1; norm[nOff + 10] = 1;
      const v0 = i * 4;
      const iOff = i * 6;
      idx[iOff] = v0; idx[iOff + 1] = v0 + 1; idx[iOff + 2] = v0 + 2;
      idx[iOff + 3] = v0; idx[iOff + 4] = v0 + 2; idx[iOff + 5] = v0 + 3;
    }
  };
  const uploadFull = () => {
    const vd = new VertexData();
    vd.positions = pos;
    vd.normals = norm;
    vd.uvs = uv;
    if (col) vd.colors = col;
    vd.indices = idx;
    vd.applyToMesh(mesh, true);
    mesh.setBoundingInfo(big);
    if (mesh.subMeshes[0]) mesh.subMeshes[0].setBoundingInfo(big);
    mesh.doNotSyncBoundingInfo = true;
  };
  initStatic();
  uploadFull();
  mesh.setEnabled(false);

  const grow = () => {
    const nextCap = cap * 2;
    const nPos = new Float32Array(nextCap * 12);
    const nNorm = new Float32Array(nextCap * 12);
    const nUv = new Float32Array(nextCap * 8);
    const nCol = withColors ? new Float32Array(nextCap * 16) : null;
    const nIdx = new Uint32Array(nextCap * 6);
    nPos.set(pos);
    nUv.set(uv);
    if (nCol && col) nCol.set(col);
    pos = nPos; norm = nNorm; uv = nUv; col = nCol; idx = nIdx;
    cap = nextCap;
    initStatic();
    uploadFull();
  };

  const uploadSub = (kind: string, data: Float32Array, floats: number) => {
    const vb = mesh.getVertexBuffer(kind);
    if (vb) vb.updateDirectly(data.subarray(0, floats), 0);
    else mesh.updateVerticesData(kind, data, false, false);
  };

  return {
    mesh,
    begin() { count = 0; },
    pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, r, g, b, a = 1) {
      if (count >= cap) grow();
      const q = count++;
      const p = q * 12;
      pos[p] = x0; pos[p + 1] = y0; pos[p + 2] = z0;
      pos[p + 3] = x1; pos[p + 4] = y1; pos[p + 5] = z1;
      pos[p + 6] = x2; pos[p + 7] = y2; pos[p + 8] = z2;
      pos[p + 9] = x3; pos[p + 10] = y3; pos[p + 11] = z3;
      const u = q * 8;
      uv[u] = u0; uv[u + 1] = v0;
      uv[u + 2] = u1; uv[u + 3] = v0;
      uv[u + 4] = u1; uv[u + 5] = v1;
      uv[u + 6] = u0; uv[u + 7] = v1;
      if (col) {
        const c = q * 16;
        for (let k = 0; k < 16; k += 4) {
          col[c + k] = r; col[c + k + 1] = g; col[c + k + 2] = b; col[c + k + 3] = a;
        }
      }
      if (!shadowOnly && getPreviewSink) {
        const sink = getPreviewSink();
        if (sink) {
          sink.pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, r, g, b);
        }
      }
    },
    commit() {
      if (count === 0) {
        if (mesh.isEnabled()) mesh.setEnabled(false);
        return;
      }
      if (!mesh.isEnabled()) mesh.setEnabled(true);
      uploadSub(VertexBuffer.PositionKind, pos, count * 12);
      uploadSub(VertexBuffer.UVKind, uv, count * 8);
      if (col) uploadSub(VertexBuffer.ColorKind, col, count * 16);
      if (mesh.subMeshes.length > 0) {
        mesh.subMeshes[0].verticesCount = count * 4;
        mesh.subMeshes[0].indexCount = count * 6;
      }
    },
  };
}

interface BackAtlasEntry {
  readonly id: string;
  readonly u0: number;
  readonly u1: number;
  readonly vBot: number;
  readonly vTop: number;
  readonly w: number;
  readonly h: number;
}

const CAPE_ROWS = 6; // 7 horizontal vertex chains (0..6)
const CAPE_COLS = 2; // 3 vertical ribbon strips across shoulder width (0..2)
const CAPE_VERTS = (CAPE_ROWS + 1) * (CAPE_COLS + 1);
const capeGx = new Float32Array(CAPE_VERTS);
const capeGy = new Float32Array(CAPE_VERTS);
const capeGz = new Float32Array(CAPE_VERTS);
const capeIx = new Float32Array(CAPE_VERTS);
const capeIy = new Float32Array(CAPE_VERTS);
const capeIz = new Float32Array(CAPE_VERTS);

interface CapeSimState {
  lastStamp: number;
  lastT: number;
  prevX: number;
  prevZ: number;
  prevTheta: number;
  angVel: number;
  /** Center spine positions for rows 0..CAPE_ROWS in 3D world space. */
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
}

interface WingSimState {
  lastStamp: number;
  lastT: number;
  prevX: number;
  prevZ: number;
  smoothSpeed: number;
  phase: number;
  prevFlapCycle: number;
}

export interface BackRenderInput {
  actor: Actor;
  isHero: boolean;
  safeRow: number;
  col: number;
  t: number;
  x: number;
  y: number;
  zTie: number;
  vScale: number;
  extraLift: number;
  r: number;
  g: number;
  b: number;
  castSunShadow: boolean;
  state: RunState;
  previewSink?: HeroQuadSink;
}

function loadImg(url: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function encodeTintR(r: number, enchant: EnchantLevel, isGolden: boolean): number {
  const base = Math.min(1.8, Math.max(0, r));
  if (enchant >= 3) return base + 16.0;
  if (enchant === 2) return base + 12.0;
  if (enchant === 1) return base + 8.0;
  if (isGolden) return base + 4.0;
  return base;
}

export function createBackCardSystem(enchantTrails?: EnchantTrailSystem) {
  const atlasTex = new DynamicTexture(
    "BackCardsAtlas",
    { width: ATLAS_SIZE, height: ATLAS_SIZE },
    scene,
    false,
    Texture.NEAREST_SAMPLINGMODE
  );
  atlasTex.hasAlpha = true;
  atlasTex.anisotropicFilteringLevel = 1;
  atlasTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  atlasTex.wrapV = Texture.CLAMP_ADDRESSMODE;

  const entries = new Map<string, BackAtlasEntry>();
  let preloadPromise: Promise<void> | null = null;

  async function buildAtlas(): Promise<void> {
    const backDefs = Object.values(ITEMS).filter(
      it => (it.slot === "back" || it.slot === "wings") && Boolean(it.backTexture)
    );
    const loaded = await Promise.all(
      backDefs.map(async it => ({ item: it, img: await loadImg(it.backTexture!) }))
    );

    const ctx = atlasTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

    // Shelf-pack all 31 sprites sorted tallest-first with 2px padding to prevent UV bleed
    const sorted = loaded
      .filter((e): e is { item: typeof backDefs[number]; img: HTMLImageElement } => Boolean(e.img))
      .sort((a, b) => (b.img.naturalHeight || 32) - (a.img.naturalHeight || 32));

    let curX = 2;
    let curY = 2;
    let rowH = 0;

    for (const { item, img } of sorted) {
      const w = img.naturalWidth || 32;
      const h = img.naturalHeight || 32;
      if (curX + w + 2 > ATLAS_SIZE) {
        curX = 2;
        curY += rowH + 2;
        rowH = 0;
      }
      if (curY + h + 2 > ATLAS_SIZE) continue;
      ctx.drawImage(img, curX, curY, w, h);
      let cropX0 = 0;
      let cropY0 = 0;
      let cropX1 = w;
      let cropY1 = h;
      // Tightly trim transparent border padding on capes so row 0 pins the exact collar pixel and width fills 100% of shoulders.
      if (item.backKind === "cape") {
        try {
          const idata = ctx.getImageData(curX, curY, w, h).data;
          let mx0 = w, mx1 = -1, my0 = h, my1 = -1;
          for (let py = 0; py < h; py++) {
            for (let px = 0; px < w; px++) {
              if (idata[(py * w + px) * 4 + 3] > 20) {
                if (px < mx0) mx0 = px;
                if (px > mx1) mx1 = px;
                if (py < my0) my0 = py;
                if (py > my1) my1 = py;
              }
            }
          }
          if (mx1 >= mx0 && my1 >= my0) {
            cropX0 = mx0;
            cropX1 = mx1 + 1;
            cropY0 = my0;
            cropY1 = my1 + 1;
          }
        } catch {
          // Fallback to full sprite bounds if image data read is unavailable.
        }
      }
      const u0 = (curX + cropX0) / ATLAS_SIZE;
      const u1 = (curX + cropX1) / ATLAS_SIZE;
      const vTop = 1 - (curY + cropY0) / ATLAS_SIZE;
      const vBot = 1 - (curY + cropY1) / ATLAS_SIZE;
      entries.set(item.id, { id: item.id, u0, u1, vBot, vTop, w: cropX1 - cropX0, h: cropY1 - cropY0 });
      curX += w + 2;
      if (h > rowH) rowH = h;
    }
    atlasTex.update(true);
    atlasRev++;
  }

  let atlasRev = 0;
  let activePreviewSink: HeroQuadSink | null = null;

  function preload(): Promise<void> {
    if (!preloadPromise) preloadPromise = buildAtlas();
    return preloadPromise;
  }

  const backMat = new StandardMaterial("BackCardsMat", scene);
  backMat.diffuseTexture = atlasTex;
  backMat.diffuseTexture.hasAlpha = true;
  backMat.alphaCutOff = 0.45;
  backMat.disableLighting = true;
  backMat.emissiveColor = Color3.White();
  backMat.specularColor = Color3.Black();
  backMat.backFaceCulling = false;
  backMat.twoSidedLighting = true;
  new BackEnchantPlugin(backMat);
  attachWorldFog(backMat);

  const visBatch = createDynamicQuadBatch("BackCardsVisBatch", backMat, false, true, 256, () => activePreviewSink);
  const shadBatch = createDynamicQuadBatch("BackCardsShadowBatch", backMat, true, false, 192);

  const capeSims = new Map<number, CapeSimState>();
  const wingSims = new Map<number, WingSimState>();
  let frameStamp = 0;

  function begin(_t: number): void {
    frameStamp++;
    visBatch.begin();
    shadBatch.begin();
    if (frameStamp % 120 === 0) {
      for (const [uid, sim] of capeSims) {
        if (frameStamp - sim.lastStamp > 90) capeSims.delete(uid);
      }
      for (const [uid, wSim] of wingSims) {
        if (frameStamp - wSim.lastStamp > 90) wingSims.delete(uid);
      }
    }
  }

  function emitQuad(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    u0: number, u1: number, v0: number, v1: number,
    r: number, g: number, b: number,
    castSunShadow: boolean
  ) {
    visBatch.pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, r, g, b, 1);
    if (castSunShadow) {
      shadBatch.pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, 1, 1, 1, 1);
    }
  }

  function pushCape(
    inp: BackRenderInput,
    entry: BackAtlasEntry,
    star: 0 | 1 | 2 | 3,
    bEnch: EnchantLevel,
    capeDropPx: number,
    collarX: number,
    collarY: number,
    collarZ: number,
    fwdX: number,
    fwdZ: number,
    rightX: number,
    rightZ: number,
    theta: number,
    rCol: number,
    gCol: number,
    bCol: number
  ) {
    const { actor, safeRow, t, y: groundY, zTie, vScale, castSunShadow } = inp;
    const backX = -fwdX;
    const backZ = -fwdZ;
    // 45° orthographic camera foreshortens vertical world Y by 1/SQRT2; multiply by SQRT2 for true 1:1 art-px cape drop.
    const dropWorld = capeDropPx * SQRT2 * vScale;
    const segLen = dropWorld / CAPE_ROWS;
    const shoulderHalfW = (star === 0 ? 11.4 : star === 1 ? 12.4 : star === 2 ? 13.4 : 14.4) * vScale;
    const hemHalfW = shoulderHalfW * (star === 0 ? 1.18 : star === 1 ? 1.28 : star === 2 ? 1.38 : 1.52);

    let sim = capeSims.get(actor.uid);
    if (!sim || Math.abs(t - sim.lastT) > 0.65 || Math.hypot(collarX - sim.px[0], collarZ - sim.pz[0]) > 140) {
      sim = {
        lastStamp: frameStamp,
        lastT: t,
        prevX: collarX,
        prevZ: collarZ,
        prevTheta: theta,
        angVel: 0,
        px: new Float32Array(CAPE_ROWS + 1),
        py: new Float32Array(CAPE_ROWS + 1),
        pz: new Float32Array(CAPE_ROWS + 1),
        vx: new Float32Array(CAPE_ROWS + 1),
        vy: new Float32Array(CAPE_ROWS + 1),
        vz: new Float32Array(CAPE_ROWS + 1),
      };
      const initFloorY = groundY + 0.55;
      for (let i = 0; i <= CAPE_ROWS; i++) {
        const frac = i / CAPE_ROWS;
        const rawY = collarY - frac * dropWorld * 0.96;
        const extraTrain = rawY < initFloorY ? (initFloorY - rawY) * 0.95 : 0;
        const backDist = (frac * 5.0) * vScale + extraTrain;
        sim.px[i] = collarX + backX * backDist;
        sim.py[i] = Math.max(initFloorY, rawY);
        sim.pz[i] = collarZ + backZ * backDist;
      }
      capeSims.set(actor.uid, sim);
    }

    const dt = Math.min(0.05, Math.max(0.001, t - sim.lastT));
    sim.lastStamp = frameStamp;
    sim.lastT = t;

    const moveVx = (collarX - sim.prevX) / dt;
    const moveVz = (collarZ - sim.prevZ) / dt;
    const moveSpeed = Math.hypot(moveVx, moveVz);
    sim.prevX = collarX;
    sim.prevZ = collarZ;

    let dTheta = theta - sim.prevTheta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;
    sim.prevTheta = theta;
    sim.angVel = sim.angVel * 0.78 + (dTheta / dt) * 0.22;

    // Pin row 0 strictly to the calibrated 3D shoulder collar socket
    sim.px[0] = collarX;
    sim.py[0] = collarY;
    sim.pz[0] = collarZ;

    const sprint01 = Math.min(1, moveSpeed / 92);
    const waveFreq = 3.2 + sprint01 * 5.6;
    const waveAmp = (1.1 + sprint01 * 2.8) * vScale;
    const gravity = 290 * vScale;
    const dragPush = (14 + sprint01 * 125) * vScale;
    const liftPush = sprint01 * 58 * vScale;
    const damp = Math.pow(0.055, dt);

    for (let i = 1; i <= CAPE_ROWS; i++) {
      const frac = i / CAPE_ROWS;
      const sway = Math.sin(t * waveFreq - i * 0.72 + actor.uid * 1.37) * waveAmp * frac;
      const turnSwing = Math.max(-28, Math.min(28, -sim.angVel * 14 * frac)) * vScale;

      sim.vx[i] = (sim.vx[i] + (backX * dragPush + rightX * (sway * 14 + turnSwing)) * dt) * damp;
      sim.vy[i] = (sim.vy[i] + (-gravity + liftPush * frac) * dt) * damp;
      sim.vz[i] = (sim.vz[i] + (backZ * dragPush + rightZ * (sway * 14 + turnSwing)) * dt) * damp;

      sim.px[i] += sim.vx[i] * dt;
      sim.py[i] += sim.vy[i] * dt;
      sim.pz[i] += sim.vz[i] * dt;
    }

    // Solve 3 constraint iterations: exact cloth segment length + back clearance + ground-drag clamp
    const floorY = groundY + 0.55;
    for (let iter = 0; iter < 3; iter++) {
      sim.px[0] = collarX;
      sim.py[0] = collarY;
      sim.pz[0] = collarZ;
      for (let i = 1; i <= CAPE_ROWS; i++) {
        const dx = sim.px[i] - sim.px[i - 1];
        const dy = sim.py[i] - sim.py[i - 1];
        const dz = sim.pz[i] - sim.pz[i - 1];
        const dist = Math.hypot(dx, dy, dz) || 0.001;
        const corr = (dist - segLen) / dist;
        sim.px[i] -= dx * corr;
        sim.py[i] -= dy * corr;
        sim.pz[i] -= dz * corr;

        // Keep every cape row behind the Bot's torso/legs capsule so sudden stops settle gracefully
        const relX = sim.px[i] - collarX;
        const relZ = sim.pz[i] - collarZ;
        const alongBack = relX * backX + relZ * backZ;
        const onFloor = sim.py[i] <= floorY + 0.1;
        const minBack = ((i / CAPE_ROWS) * 4.2 + (onFloor ? (i / CAPE_ROWS) * 5.2 : 0)) * vScale;
        if (alongBack < minBack) {
          const push = minBack - alongBack;
          sim.px[i] += backX * push;
          sim.pz[i] += backZ * push;
        }

        // Physical ground drag clamp (3★ Sovereign Greatcloaks sweep & drag across the road!)
        if (sim.py[i] < floorY) {
          sim.py[i] = floorY;
        }
      }
    }

    // Build 7 x 3 curved U-drape vertex grid into zero-GC module scratch buffers
    for (let r = 0; r <= CAPE_ROWS; r++) {
      const rf = r / CAPE_ROWS;
      const halfW = shoulderHalfW + (hemHalfW - shoulderHalfW) * rf;
      const cx = sim.px[r];
      const cy = sim.py[r];
      const cz = sim.pz[r];
      const onGround = cy <= floorY + 0.12;
      const cornerFlutter = onGround ? 0 : Math.sin(t * (waveFreq * 1.15) - r * 0.9 + actor.uid) * (0.8 + sprint01 * 1.9) * rf * vScale;

      for (let c = 0; c <= CAPE_COLS; c++) {
        const cf = c / CAPE_COLS; // 0..1
        const lat = (cf - 0.5) * 2; // -1..+1
        // Gentle U-drape wrapping forward slightly at left/right edges so diagonals read 3D, not paper-flat
        const edgeCurve = (1 - lat * lat) * (1.8 * (1 - rf * 0.45)) * vScale;
        const edgeSideLift = lat * lat * cornerFlutter * (c === 0 ? 1 : -1);
        const k = r * (CAPE_COLS + 1) + c;
        capeGx[k] = cx + rightX * (lat * halfW) + backX * (edgeCurve + edgeSideLift);
        capeGy[k] = Math.max(floorY, cy + (onGround ? 0 : Math.abs(lat) * cornerFlutter * 0.35));
        capeGz[k] = cz + rightZ * (lat * halfW) + backZ * (edgeCurve + edgeSideLift);
      }
    }

    // Build volumetric inner lining grid offset inward toward torso so capes have real quilted thickness + closed side/bottom hems
    const capeThick = (star === 0 ? 1.15 : star === 1 ? 1.5 : star === 2 ? 1.9 : 2.35) * vScale;
    const inOffX = -backX * 0.88 * capeThick;
    const inOffY = -0.22 * capeThick;
    const inOffZ = -backZ * 0.88 * capeThick;
    for (let k = 0; k < CAPE_VERTS; k++) {
      capeIx[k] = capeGx[k] + inOffX;
      capeIy[k] = Math.max(floorY, capeGy[k] + inOffY);
      capeIz[k] = capeGz[k] + inOffZ;
    }

    // 45° camera-ray billboard depth guard: zero screen shift, zero slicing through the flat z = zTie actor card.
    const guardSide: "behind" | "front" | "none" =
      safeRow === 1 || safeRow === 2 || safeRow === 3
        ? "behind"
        : safeRow === 5 || safeRow === 6 || safeRow === 7
          ? "front"
          : "none";
    const emitInnerLining = guardSide !== "behind";
    const guardMargin = 1.1;

    const uEdgeEps = (entry.u1 - entry.u0) * 0.06;
    const vEdgeEps = (entry.vBot - entry.vTop) * 0.06;
    const rEncoded = rCol >= 3.0;

    for (let r = 0; r < CAPE_ROWS; r++) {
      const v0 = entry.vTop + (entry.vBot - entry.vTop) * (r / CAPE_ROWS);
      const v1 = entry.vTop + (entry.vBot - entry.vTop) * ((r + 1) / CAPE_ROWS);
      const shade = 0.92 + 0.08 * (1 - r / CAPE_ROWS);
      const rq = rEncoded ? rCol : rCol * shade;
      const gq = gCol * shade;
      const bq = bCol * shade;
      const shL = shade * 0.50;
      const rl = rEncoded ? rCol : rCol * shL;
      const gl = gCol * shL;
      const blC = bCol * shL;
      const shS = shade * 0.68;
      const rs = rEncoded ? rCol : rCol * shS;
      const gs = gCol * shS;
      const bs = bCol * shS;
      for (let c = 0; c < CAPE_COLS; c++) {
        const u0 = entry.u0 + (entry.u1 - entry.u0) * (c / CAPE_COLS);
        const u1 = entry.u0 + (entry.u1 - entry.u0) * ((c + 1) / CAPE_COLS);
        const tl = r * (CAPE_COLS + 1) + c;
        const tr = tl + 1;
        const bl = (r + 1) * (CAPE_COLS + 1) + c;
        const br = bl + 1;
        let dzVis = 0;
        if (guardSide === "behind") {
          const zMin = Math.min(capeGz[bl], capeGz[br], capeGz[tr], capeGz[tl], capeIz[bl], capeIz[br], capeIz[tr], capeIz[tl]);
          if (zMin < zTie + guardMargin) dzVis = (zTie + guardMargin) - zMin;
        } else if (guardSide === "front") {
          const zMax = Math.max(capeGz[bl], capeGz[br], capeGz[tr], capeGz[tl], capeIz[bl], capeIz[br], capeIz[tr], capeIz[tl]);
          if (zMax > zTie - guardMargin) dzVis = (zTie - guardMargin) - zMax;
        }
        const dyVis = -dzVis;

        // 1) Outer cloak shell (casts sun shadow)
        emitQuad(
          capeGx[bl], Math.max(floorY, capeGy[bl] + dyVis), capeGz[bl] + dzVis,
          capeGx[br], Math.max(floorY, capeGy[br] + dyVis), capeGz[br] + dzVis,
          capeGx[tr], Math.max(floorY, capeGy[tr] + dyVis), capeGz[tr] + dzVis,
          capeGx[tl], Math.max(floorY, capeGy[tl] + dyVis), capeGz[tl] + dzVis,
          u0, u1, v1, v0,
          rq, gq, bq,
          castSunShadow
        );
        // 2) Dark quilted inner lining shell (emitted only when camera can see underside: front/side views)
        if (emitInnerLining) {
          visBatch.pushQuad(
            capeIx[bl], Math.max(floorY, capeIy[bl] + dyVis), capeIz[bl] + dzVis,
            capeIx[br], Math.max(floorY, capeIy[br] + dyVis), capeIz[br] + dzVis,
            capeIx[tr], Math.max(floorY, capeIy[tr] + dyVis), capeIz[tr] + dzVis,
            capeIx[tl], Math.max(floorY, capeIy[tl] + dyVis), capeIz[tl] + dzVis,
            u0, u1, v1, v0,
            rl, gl, blC, 1
          );
        }
        // 3) Left & Right stitched side-hem sidewalls
        if (c === 0) {
          visBatch.pushQuad(
            capeIx[bl], Math.max(floorY, capeIy[bl] + dyVis), capeIz[bl] + dzVis,
            capeGx[bl], Math.max(floorY, capeGy[bl] + dyVis), capeGz[bl] + dzVis,
            capeGx[tl], Math.max(floorY, capeGy[tl] + dyVis), capeGz[tl] + dzVis,
            capeIx[tl], Math.max(floorY, capeIy[tl] + dyVis), capeIz[tl] + dzVis,
            entry.u0, entry.u0 + uEdgeEps, v1, v0,
            rs, gs, bs, 1
          );
        }
        if (c === CAPE_COLS - 1) {
          visBatch.pushQuad(
            capeGx[br], Math.max(floorY, capeGy[br] + dyVis), capeGz[br] + dzVis,
            capeIx[br], Math.max(floorY, capeIy[br] + dyVis), capeIz[br] + dzVis,
            capeIx[tr], Math.max(floorY, capeIy[tr] + dyVis), capeIz[tr] + dzVis,
            capeGx[tr], Math.max(floorY, capeGy[tr] + dyVis), capeGz[tr] + dzVis,
            entry.u1 - uEdgeEps, entry.u1, v1, v0,
            rs, gs, bs, 1
          );
        }
        // 4) Bottom hem lip thickness
        if (r === CAPE_ROWS - 1) {
          const shH = shade * 0.62;
          const rh = rEncoded ? rCol : rCol * shH;
          visBatch.pushQuad(
            capeIx[bl], Math.max(floorY, capeIy[bl] + dyVis), capeIz[bl] + dzVis,
            capeIx[br], Math.max(floorY, capeIy[br] + dyVis), capeIz[br] + dzVis,
            capeGx[br], Math.max(floorY, capeGy[br] + dyVis), capeGz[br] + dzVis,
            capeGx[bl], Math.max(floorY, capeGy[bl] + dyVis), capeGz[bl] + dzVis,
            u0, u1, entry.vBot, entry.vBot - vEdgeEps,
            rh, gCol * shH, bCol * shH, 1
          );
          if (enchantTrails && bEnch >= 1 && (inp.isHero || Boolean(actor.isBoss) || Boolean(actor.isLeader))) {
            const wakeMult = inp.isHero ? 0.95 : 0.5;
            if (c === 0) {
              enchantTrails.emitSource(
                actor.uid * 16 + 5,
                capeGx[bl], Math.max(floorY, capeGy[bl] + dyVis) + 1.5 * vScale, capeGz[bl] + dzVis,
                bEnch,
                2.8 * vScale,
                wakeMult
              );
            }
            if (c === CAPE_COLS - 1) {
              enchantTrails.emitSource(
                actor.uid * 16 + 6,
                capeGx[br], Math.max(floorY, capeGy[br] + dyVis) + 1.5 * vScale, capeGz[br] + dzVis,
                bEnch,
                2.8 * vScale,
                wakeMult
              );
            }
          }
        }
      }
    }
  }

  /**
   * Wide-spaced multi-plane 3D flapping Wings (5 layered planes per wing = 10 quads per pair):
   * - Anchored ±7px apart on shoulder blades so Capes, Quivers, and Packs sit cleanly over the center spine.
   * - Plane 1: Inner Covert Arch; Plane 2: phase-lagged Outer Primary Pinion;
   * - Planes 3..5: 3 staggered cascading secondary feather-row strips.
   */
  function pushWings(
    inp: BackRenderInput,
    entry: BackAtlasEntry,
    star: 0 | 1 | 2 | 3,
    wEnch: EnchantLevel,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    fwdX: number,
    fwdZ: number,
    rightX: number,
    rightZ: number,
    rCol: number,
    gCol: number,
    bCol: number
  ) {
    const { actor, safeRow, t, vScale, castSunShadow } = inp;
    const isMoving = actor.action === "move";
    const isActive = actor.action === "attack1" || actor.action === "attack2" || Boolean(actor.lastSwing && t - actor.lastSwing.startedAt < 0.45);
    const isSprint = isMoving && Boolean(actor.sprinting);

    const backX = -fwdX;
    const backZ = -fwdZ;

    // Velocity-scaled continuous wing flap phase accumulator (zero phase jumps + 1:1 synced downstroke flap SFX)
    let wSim = wingSims.get(actor.uid);
    if (!wSim || Math.abs(t - wSim.lastT) > 0.65) {
      const initPhase = actor.uid;
      wSim = {
        lastStamp: frameStamp,
        lastT: t,
        prevX: inp.x,
        prevZ: inp.zTie,
        smoothSpeed: 0,
        phase: initPhase,
        prevFlapCycle: Math.floor((initPhase + 1.1) / (Math.PI * 2)),
      };
      wingSims.set(actor.uid, wSim);
    }
    const rawDt = t - wSim.lastT;
    const dt = rawDt > 0 ? Math.min(0.05, rawDt) : 0;
    if (dt > 0) {
      const rawDist = Math.hypot(inp.x - wSim.prevX, (inp.zTie - wSim.prevZ) * SQRT1_2);
      const rawSpeed = rawDist < 120 ? Math.min(260, rawDist / dt) : wSim.smoothSpeed;
      wSim.smoothSpeed = wSim.smoothSpeed * 0.80 + rawSpeed * 0.20;
    }
    wSim.prevX = inp.x;
    wSim.prevZ = inp.zTie;
    wSim.lastT = t;
    wSim.lastStamp = frameStamp;

    let omega: number;
    let flapAmp: number;
    let liftAmp: number;
    if (isMoving) {
      const spdNorm = Math.min(1.6, Math.max(0, (wSim.smoothSpeed - 55) / 95));
      omega = 6.8 + spdNorm * 10.8 + (isSprint ? 2.2 : 0);
      flapAmp = 0.32 + Math.min(0.36, spdNorm * 0.25);
      liftAmp = 1.1 + Math.min(2.0, spdNorm * 1.35);
    } else {
      // Idle breath + periodic 6.5s majestic slow stretch-flap
      const cycle = (t + actor.uid * 1.7) % 6.5;
      const stretch = cycle < 1.35 ? Math.sin((cycle / 1.35) * Math.PI) : 0;
      omega = 2.3;
      flapAmp = 0.15 + stretch * 0.34;
      liftAmp = 0.45 + stretch * 1.6;
    }
    if (isActive) {
      omega = Math.max(omega, 15.5);
      flapAmp = Math.max(flapAmp, 0.56);
      liftAmp = Math.max(liftAmp, 2.6);
    }

    wSim.phase += dt * omega;
    const phase = wSim.phase;
    const flapCycle = Math.floor((phase + 1.1) / (Math.PI * 2));
    if (inp.isHero && (isMoving || isActive) && !inp.state.paused && dt > 0 && flapCycle > wSim.prevFlapCycle) {
      sfx.playWingFlap(Math.min(1, wSim.smoothSpeed / 165), star);
    }
    wSim.prevFlapCycle = flapCycle;

    // Scale wing span generously by star tier (scaled-up 0★–1★ fledgling/wayfarer -> grand 3★ Mu greatwing)
    const spanScale = (star === 0 ? 0.82 : star === 1 ? 0.94 : star === 2 ? 1.04 : 1.16) * vScale;
    const wingW = entry.w * spanScale;
    const wingH = entry.h * spanScale;
    const shoulderGap = (6.6 + star * 0.45) * vScale;
    const uSplit = 0.46;
    const innerW = wingW * uSplit;
    const outerW = wingW * (1 - uSplit);
    const vSplit = 0.56; // Top 56% = main structural arch/pinion; lower 44% = 3 independent secondary feather-row strips
    const wingHalfT = (0.78 + star * 0.24) * vScale;

    const emitWingPlane = (
      ox: number, oy: number, oz: number,
      dirX: number, dirY: number, dirZ: number,
      upX: number, upY: number, upZ: number,
      len: number, topH: number, botH: number,
      uA: number, uB: number, vBottom: number, vTop: number,
      shade: number,
      addTopRidge = false
    ) => {
      const x0 = ox - upX * botH;
      const y0 = oy - upY * botH;
      const z0 = oz - upZ * botH;
      const x1 = ox + dirX * len - upX * botH;
      const y1 = oy + dirY * len - upY * botH;
      const z1 = oz + dirZ * len - upZ * botH;
      const x2 = ox + dirX * len + upX * topH;
      const y2 = oy + dirY * len + upY * topH;
      const z2 = oz + dirZ * len + upZ * topH;
      const x3 = ox + upX * topH;
      const y3 = oy + upY * topH;
      const z3 = oz + upZ * topH;

      // Unit wing-surface normal for 3-slice volumetric plumage thickness + top leading-edge ridge
      let nx = dirY * upZ - dirZ * upY;
      let ny = dirZ * upX - dirX * upZ;
      let nz = dirX * upY - dirY * upX;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      // Zero-GC 2-slice volumetric plumage (shaded underside + lit upper plumage) + optional top leading-edge ridge
      const rEncW = rCol >= 3.0;
      const wOff = wingHalfT * 0.85;
      for (let s = 0; s < 2; s++) {
        const off = s === 0 ? -wOff : wOff;
        const sh = s === 0 ? shade * 0.72 : shade;
        const rq = rEncW ? rCol : rCol * sh;
        visBatch.pushQuad(
          x0 + nx * off, y0 + ny * off, z0 + nz * off,
          x1 + nx * off, y1 + ny * off, z1 + nz * off,
          x2 + nx * off, y2 + ny * off, z2 + nz * off,
          x3 + nx * off, y3 + ny * off, z3 + nz * off,
          uA, uB, vBottom, vTop, rq, gCol * sh, bCol * sh, 1
        );
      }
      if (addTopRidge) {
        const rSh = shade * 0.72;
        const rr = rCol >= 3.0 ? rCol : rCol * rSh;
        const vRidge = vTop + (vBottom - vTop) * 0.08;
        visBatch.pushQuad(
          x3 - nx * wingHalfT, y3 - ny * wingHalfT, z3 - nz * wingHalfT,
          x2 - nx * wingHalfT, y2 - ny * wingHalfT, z2 - nz * wingHalfT,
          x2 + nx * wingHalfT, y2 + ny * wingHalfT, z2 + nz * wingHalfT,
          x3 + nx * wingHalfT, y3 + ny * wingHalfT, z3 + nz * wingHalfT,
          uA, uB, vRidge, vTop, rr, gCol * rSh, bCol * rSh, 1
        );
      }
      if (castSunShadow) {
        shadBatch.pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, uA, uB, vBottom, vTop, 1, 1, 1, 1);
      }
    };

    for (const side of [-1, 1] as const) {
      // Side profile depth separation so near-side wing renders over far-side wing cleanly
      const sideDepth = (safeRow === 0 || safeRow === 4) ? (side * (safeRow === 0 ? 1.4 : -1.4)) : 0;
      const rx = anchorX + rightX * (side * shoulderGap) + backX * (1.2 * vScale);
      const ry = anchorY + Math.sin(phase) * liftAmp * vScale - sideDepth * SQRT1_2;
      const rz = anchorZ + rightZ * (side * shoulderGap) + backZ * (1.2 * vScale) + sideDepth * SQRT1_2;

      const baseSweep = 0.42 + Math.sin(phase) * flapAmp; // sweeps backward from lateral axis
      const cosA = Math.cos(baseSweep);
      const sinA = Math.sin(baseSweep);
      const inDirX = rightX * (side * cosA) + backX * sinA;
      const inDirZ = rightZ * (side * cosA) + backZ * sinA;
      const inDirY = (0.14 + Math.sin(phase - 0.25) * 0.16);

      // Slight camera-friendly upward tilt so wings never go paper-thin in 45° ortho view
      const upX = backX * 0.16;
      const upY = 0.96 * SQRT2;
      const upZ = backZ * 0.16;

      const topH = wingH * 0.56;
      const midBotH = wingH * (vSplit - 0.56); // ~0
      const uMid = entry.u0 + (entry.u1 - entry.u0) * uSplit;
      const vMid = entry.vTop + (entry.vBot - entry.vTop) * vSplit;

      // Plane 1: Inner Covert Arch (+ top leading-edge ridge)
      emitWingPlane(
        rx, ry, rz,
        inDirX, inDirY, inDirZ,
        upX, upY, upZ,
        innerW, topH, -midBotH,
        entry.u0, uMid, vMid, entry.vTop,
        1.0,
        true
      );

      // Joint at outer edge of Inner Covert Arch
      const jx = rx + inDirX * innerW;
      const jy = ry + inDirY * innerW;
      const jz = rz + inDirZ * innerW;

      // Plane 2: Phase-lagged Outer Primary Pinion (+ top leading-edge ridge)
      const outerSweep = baseSweep + Math.sin(phase - 0.58) * (flapAmp * 0.72);
      const cosO = Math.cos(outerSweep);
      const sinO = Math.sin(outerSweep);
      const outDirX = rightX * (side * cosO) + backX * sinO;
      const outDirZ = rightZ * (side * cosO) + backZ * sinO;
      const outDirY = (0.06 + Math.sin(phase - 0.72) * 0.22);

      emitWingPlane(
        jx, jy, jz,
        outDirX, outDirY, outDirZ,
        upX, upY, upZ,
        outerW, topH, -midBotH,
        uMid, entry.u1, vMid, entry.vTop,
        0.98,
        true
      );

      if (enchantTrails && wEnch >= 1 && (inp.isHero || Boolean(actor.isBoss) || Boolean(actor.isLeader))) {
        const tipX = jx + outDirX * outerW + upX * topH * 0.35;
        const tipY = jy + outDirY * outerW + upY * topH * 0.35;
        const tipZ = jz + outDirZ * outerW + upZ * topH * 0.35;
        const wingWakeMult = (inp.isHero ? 1.05 : 0.55) * (isMoving ? 1.2 : 0.85);
        enchantTrails.emitSource(
          actor.uid * 16 + (side < 0 ? 3 : 4),
          tipX, tipY, tipZ,
          wEnch,
          3.2 * vScale,
          wingWakeMult
        );
      }

      // Planes 3, 4, 5: 3 Independently Animated Secondary Feather-Row Strips cascading below main wing arch
      const stripBotH = wingH * (1 - vSplit);
      for (let f = 0; f < 3; f++) {
        const f0 = f / 3;
        const f1 = (f + 1) / 3;
        const uF0 = entry.u0 + (entry.u1 - entry.u0) * f0;
        const uF1 = entry.u0 + (entry.u1 - entry.u0) * f1;
        const rowWave = Math.sin(phase - 0.45 - f * 0.34);
        const fSweep = (f === 0 ? baseSweep : outerSweep) + rowWave * (0.14 + flapAmp * 0.32);
        const cf = Math.cos(fSweep);
        const sf = Math.sin(fSweep);
        const fdX = rightX * (side * cf) + backX * sf;
        const fdZ = rightZ * (side * cf) + backZ * sf;
        const fdY = (f === 0 ? inDirY : outDirY) - 0.08 + rowWave * 0.14;

        // Anchor each feather row cleanly along the underside of the wing arch with slight depth parallax
        const along = f0 * wingW;
        const sx = along <= innerW
          ? rx + inDirX * along
          : jx + outDirX * (along - innerW);
        const sy = (along <= innerW ? ry + inDirY * along : jy + outDirY * (along - innerW)) - 0.4 * vScale;
        const sz = (along <= innerW ? rz + inDirZ * along : jz + outDirZ * (along - innerW)) + (0.35 + f * 0.2) * backZ * vScale;

        emitWingPlane(
          sx, sy, sz,
          fdX, fdY, fdZ,
          upX + backX * (0.12 * rowWave), upY, upZ + backZ * (0.12 * rowWave),
          wingW / 3 + 0.6 * vScale, 0.5 * vScale, stripBotH,
          uF0, uF1, entry.vBot, vMid,
          0.93 - f * 0.03
        );
      }
    }
  }

  /** Rigid tilted 3D Quiver or Traveler Pack mounted on the center spine socket (above inner wing roots). */
  function pushRigidBackProp(
    inp: BackRenderInput,
    entry: BackAtlasEntry,
    isQuiver: boolean,
    bEnch: EnchantLevel,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    fwdX: number,
    fwdZ: number,
    rightX: number,
    rightZ: number,
    rCol: number,
    gCol: number,
    bCol: number
  ) {
    const { vScale, t, actor, castSunShadow } = inp;
    const backX = -fwdX;
    const backZ = -fwdZ;

    // Subtle bow-draw quiver jolt when firing arrows
    const quiverJolt = isQuiver && inp.isHero && inp.state.bowShot?.phase === "draw"
      ? Math.sin(t * 28) * 0.65 * vScale
      : 0;

    const sizeW = (isQuiver ? 24 : 26) * vScale;
    const sizeH = (isQuiver ? 26 : 26) * vScale;
    const halfW = sizeW * 0.5;
    const halfH = sizeH * 0.5;

    // Place cleanly behind spine center (further back than wing roots)
    const cx = anchorX + backX * (2.6 * vScale) + rightX * (isQuiver ? 1.8 * vScale : 0);
    const cy = anchorY - (isQuiver ? 3.2 : 5.2) * vScale + quiverJolt + Math.sin(t * 2.4 + actor.uid) * 0.25 * vScale;
    const cz = anchorZ + backZ * (2.6 * vScale) + rightZ * (isQuiver ? 1.8 * vScale : 0);

    // Build camera-friendly upright plane that stays crisp from all 8 angles
    const cant = isQuiver ? 0.22 : 0.0;
    const cC = Math.cos(cant);
    const sC = Math.sin(cant);
    const rx = rightX * 0.85 + backX * 0.15;
    const rz = rightZ * 0.85 + backZ * 0.15;
    const rLen = Math.hypot(rx, rz) || 1;
    const ux = (rx / rLen) * cC;
    const uz = (rz / rLen) * cC;
    const uy = sC * SQRT2;
    const vx = -(rx / rLen) * sC;
    const vz = -(rz / rLen) * sC;
    const vy = cC * SQRT2;

    const x0 = cx - ux * halfW - vx * halfH;
    const y0 = cy - uy * halfW - vy * halfH;
    const z0 = cz - uz * halfW - vz * halfH;
    const x1 = cx + ux * halfW - vx * halfH;
    const y1 = cy + uy * halfW - vy * halfH;
    const z1 = cz + uz * halfW - vz * halfH;
    const x2 = cx + ux * halfW + vx * halfH;
    const y2 = cy + uy * halfW + vy * halfH;
    const z2 = cz + uz * halfW + vz * halfH;
    const x3 = cx - ux * halfW + vx * halfH;
    const y3 = cy - uy * halfW + vy * halfH;
    const z3 = cz - uz * halfW + vz * halfH;

    // 4-slice chunky 3D extrusion along back axis so Quivers & Packs have real leather/wood depth
    const propDepth = (isQuiver ? 2.8 : 3.6) * vScale;
    const slices: readonly [number, number][] = [
      [-propDepth * 0.45, 0.48],
      [-propDepth * 0.15, 0.68],
      [propDepth * 0.15, 0.85],
      [propDepth * 0.45, 1.0],
    ];
    for (let s = 0; s < slices.length; s++) {
      const off = slices[s][0];
      const sh = slices[s][1];
      const ox = backX * off;
      const oz = backZ * off;
      const rq = rCol >= 3.0 ? rCol : rCol * sh;
      visBatch.pushQuad(
        x0 + ox, y0, z0 + oz,
        x1 + ox, y1, z1 + oz,
        x2 + ox, y2, z2 + oz,
        x3 + ox, y3, z3 + oz,
        entry.u0, entry.u1, entry.vBot, entry.vTop,
        rq, gCol * sh, bCol * sh, 1
      );
    }
    if (castSunShadow) {
      shadBatch.pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, entry.u0, entry.u1, entry.vBot, entry.vTop, 1, 1, 1, 1);
    }
    if (enchantTrails && bEnch >= 1 && (inp.isHero || Boolean(actor.isBoss) || Boolean(actor.isLeader))) {
      enchantTrails.emitSource(
        actor.uid * 16 + 5,
        cx, cy, cz,
        bEnch,
        3.2 * vScale,
        inp.isHero ? 0.95 : 0.5
      );
    }
  }

  function pushActorBackGear(inp: BackRenderInput): void {
    const { actor, safeRow, col, x, y, zTie, vScale, extraLift, r, g, b } = inp;
    const backId = actor.equipped.back;
    const wingsId = actor.equipped.wings;
    if (!backId && !wingsId) return;

    activePreviewSink = inp.previewSink ?? null;
    try {
      const sockCol = col >= 0 && col <= 6 ? col : 0;
      const sock = BACK_3D_SOCKET[safeRow]?.[sockCol] ?? BACK_3D_SOCKET[2][0];
      const theta = ROW_THETA[safeRow] ?? -Math.PI * 0.5;
      const fwdX = Math.cos(theta);
      const fwdZ = Math.sin(theta);
      // Character's right-hand axis in 3D ground space (east when facing north, west when facing south)
      const rightX = fwdZ;
      const rightZ = -fwdX;

      const isGolden = Boolean(actor.isTreasureMob);
      const ench = actor.equippedEnchants;

      // 1) Wings (sit slightly closer to torso back, wide-spaced ±7px on upper shoulder blades so Back gear sits over center spine!)
      if (wingsId) {
        const wDef = ITEMS[wingsId];
        const wEntry = entries.get(wingsId);
        if (wDef && wEntry) {
          const wEnch: EnchantLevel = ench?.wings ?? 0;
          const wDepth = sock[2] * (sock[2] > 0 ? 0.92 : 0.85);
          const wingPy = sock[1] - 2.5;
          const ax = x + (sock[0] - 48) * vScale;
          const ay = y + (79 - wingPy) * SQRT2 * vScale + extraLift - wDepth * SQRT1_2;
          const az = zTie + wDepth * SQRT1_2;
          pushWings(
            inp,
            wEntry,
            wDef.star,
            wEnch,
            ax, ay, az,
            fwdX, fwdZ, rightX, rightZ,
            encodeTintR(r, wEnch, isGolden), g, b
          );
        }
      }

      // 2) Back slot (Neck/Collar-Pinned Flowy 8x3 3D Cape OR Tilted 3D Quiver / Traveler Pack)
      if (backId) {
        const bDef = ITEMS[backId];
        const bEntry = entries.get(backId);
        if (bDef && bEntry) {
          const bEnch: EnchantLevel = ench?.back ?? 0;
          // Offset further along camera-depth back side than Wings so Back gear cleanly overlaps inner wing roots
          const bDepth = sock[2] + (sock[2] >= 0 ? 1.15 : -1.15);
          const ax = x + (sock[0] - 48) * vScale;
          const anchorPy = bDef.backKind === "cape" ? sock[1] - 8.8 : sock[1] - 2.0;
          const ay = y + (79 - anchorPy) * SQRT2 * vScale + extraLift - bDepth * SQRT1_2;
          const az = zTie + bDepth * SQRT1_2;
          const rEnc = encodeTintR(r, bEnch, isGolden);

          if (bDef.backKind === "cape") {
            pushCape(
              inp,
              bEntry,
              bDef.star,
              bEnch,
              bDef.capeLengthPx ?? 25,
              ax, ay, az,
              fwdX, fwdZ, rightX, rightZ,
              theta, rEnc, g, b
            );
          } else {
            pushRigidBackProp(
              inp,
              bEntry,
              bDef.backKind === "quiver",
              bEnch,
              ax, ay, az,
              fwdX, fwdZ, rightX, rightZ,
              rEnc, g, b
            );
          }
        }
      }
    } finally {
      activePreviewSink = null;
    }
  }

  function commit(): void {
    visBatch.commit();
    shadBatch.commit();
  }

  function rebaseZ(shiftZ: number): void {
    if (shiftZ === 0) return;
    for (const sim of capeSims.values()) {
      sim.prevZ += shiftZ;
      for (let i = 0; i <= CAPE_ROWS; i++) {
        sim.pz[i] += shiftZ;
      }
    }
    for (const wSim of wingSims.values()) {
      wSim.prevZ += shiftZ;
    }
  }

  function getAtlasSource(): AtlasCanvasSource {
    return {
      canvas: (atlasTex.getContext() as unknown as CanvasRenderingContext2D).canvas,
      rev: atlasRev,
    };
  }

  return {
    preload,
    begin,
    pushActorBackGear,
    commit,
    rebaseZ,
    getAtlasSource,
  };
}

export type BackCardSystem = ReturnType<typeof createBackCardSystem>;
