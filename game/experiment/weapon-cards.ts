import { ENCHANT_PATTERN_GLSL } from "./enchant-pattern";
import { Engine } from "@babylonjs/core/Engines/engine";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 as V } from "@babylonjs/core/Maths/math.vector";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { loadWeaponImage } from "./actor-sheet";
import {
  type EnchantLevel,
  ITEMS,
  isBow,
} from "./data/items";
import type { EnchantTrailSystem } from "./enchant-trails";
import type { AtlasCanvasSource, HeroQuadSink } from "./hero-preview";
import { dilateAtlasRgbOnly } from "./smooth-atlas";
import { type Actor, type RunState, getBestAvailableArrowId, goldShotCount } from "./state";
import { attachWorldFog, worldFogState } from "./weather";
import { SHADOW_ONLY, cast, scene } from "./world";

const ATLAS_SIZE = 1024;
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

// Calibrated 8-row × 7-col (col 0 idle + cols 1..6 running) 3D hand sockets measured from `cloth-hands-0.png`.
// Each tuple is `[px, py, d, pOff]` where `d` is camera-ray depth offset (`<0` front, `>0` behind) and `pOff` is forearm pitch.
type Hand3DTuple = readonly [number, number, number, number];
const HAND_3D_W1: readonly (readonly Hand3DTuple[])[] = [
  // 0: East (right arm foreground)
  [[48.5, 53.0, -2.8, 0], [56.5, 51.0, -2.8, 0.16], [57.7, 48.4, -2.8, 0.24], [52.1, 51.0, -2.8, 0.05], [43.6, 50.0, -2.8, -0.16], [41.2, 47.3, -2.8, -0.22], [47.6, 51.4, -2.8, -0.04]],
  // 1: South-East
  [[40.5, 53.0, -2.6, 0], [48.2, 52.5, -2.6, 0.16], [49.3, 50.2, -2.6, 0.22], [44.6, 52.0, -2.6, 0.05], [39.0, 49.0, -2.6, -0.16], [36.8, 43.8, -2.6, -0.22], [40.4, 51.0, -2.6, -0.04]],
  // 2: South (right hand screen-left, front)
  [[37.5, 53.0, -2.0, 0], [39.1, 51.8, -2.4, 0.14], [39.2, 48.6, -2.5, 0.20], [39.0, 50.2, -2.1, 0.04], [37.7, 43.8, -1.5, -0.16], [38.7, 41.5, -1.4, -0.22], [37.1, 49.2, -1.9, -0.04]],
  // 3: South-West
  [[38.0, 51.2, -1.6, 0], [41.0, 45.5, 2.2, -0.16], [40.5, 44.8, 2.2, -0.22], [38.4, 46.8, -1.4, -0.04], [31.8, 46.8, -1.8, 0.18], [32.7, 44.8, -1.8, 0.24], [36.0, 48.6, -1.6, 0.05]],
  // 4: West (right arm far side behind torso)
  [[42.5, 52.0, 2.8, 0], [49.0, 45.0, 2.8, -0.18], [55.2, 40.2, 2.8, -0.24], [47.0, 46.5, 2.8, -0.04], [35.3, 43.0, 2.4, 0.20], [35.9, 41.6, 2.4, 0.24], [44.0, 47.0, 2.8, 0.05]],
  // 5: North-West
  [[54.6, 50.4, 2.6, 0], [57.1, 45.8, 2.6, -0.16], [58.3, 45.2, 2.6, -0.22], [53.6, 46.4, 2.6, -0.04], [48.0, 43.5, 2.8, 0.18], [47.5, 42.5, 2.8, 0.22], [53.0, 45.2, 2.6, 0.04]],
  // 6: North (right hand screen-right, pointing parallel North)
  [[56.8, 53.4, 1.8, 0], [54.5, 44.8, 2.2, 0.18], [54.6, 43.0, 2.3, 0.24], [55.8, 47.1, 1.9, 0.05], [57.1, 49.2, 1.5, -0.16], [56.1, 47.9, 1.5, -0.20], [57.2, 50.3, 1.8, -0.04]],
  // 7: North-East
  [[54.8, 52.4, -1.8, 0], [60.9, 48.6, -1.8, 0.18], [59.7, 45.6, -1.8, 0.24], [57.1, 49.2, -1.8, 0.05], [51.8, 48.8, -1.8, -0.16], [49.4, 47.8, -1.8, -0.20], [54.5, 50.7, -1.8, -0.04]],
];
const HAND_3D_W2: readonly (readonly Hand3DTuple[])[] = [
  // 0: East (left arm far side behind torso)
  [[52.5, 52.0, 2.8, 0], [44.5, 45.5, 2.8, -0.18], [41.4, 42.2, 2.8, -0.24], [49.5, 47.0, 2.8, -0.04], [61.3, 44.0, 2.4, 0.20], [60.4, 42.8, 2.4, 0.24], [52.0, 47.5, 2.8, 0.05]],
  // 1: South-East
  [[57.0, 52.0, -1.6, 0], [55.2, 46.2, 1.8, -0.16], [54.5, 45.0, 2.2, -0.22], [56.2, 47.5, -1.4, -0.04], [63.2, 47.2, -1.8, 0.18], [61.9, 44.8, -1.8, 0.24], [58.1, 47.2, -1.6, 0.05]],
  // 2: South (left hand screen-right, front)
  [[57.2, 53.2, -2.0, 0], [58.2, 47.2, -1.5, -0.16], [56.7, 43.8, -1.4, -0.22], [57.3, 49.8, -1.9, -0.04], [57.6, 51.2, -2.4, 0.14], [56.6, 48.8, -2.5, 0.20], [58.5, 50.8, -2.1, 0.04]],
  // 3: South-West
  [[54.9, 53.1, -2.6, 0], [47.0, 52.4, -2.6, 0.16], [46.3, 50.0, -2.6, 0.22], [50.1, 52.4, -2.6, 0.05], [56.7, 48.2, -2.6, -0.16], [58.1, 44.0, -2.6, -0.22], [54.6, 51.9, -2.6, -0.04]],
  // 4: West (left arm foreground)
  [[48.5, 52.8, -2.8, 0], [38.5, 49.2, -2.8, 0.16], [38.0, 49.2, -2.8, 0.24], [43.8, 50.8, -2.8, 0.05], [51.5, 48.5, -2.8, -0.16], [55.5, 44.8, -2.8, -0.22], [45.5, 50.2, -2.8, -0.04]],
  // 5: North-West
  [[40.1, 53.0, -1.8, 0], [34.7, 47.8, -1.8, 0.18], [35.0, 45.5, -1.8, 0.24], [37.9, 49.3, -1.8, 0.05], [43.0, 49.9, -1.8, -0.16], [45.1, 48.4, -1.8, -0.20], [40.2, 50.2, -1.8, -0.04]],
  // 6: North (left hand screen-left, pointing parallel North)
  [[37.1, 53.0, 1.8, 0], [36.1, 48.8, 1.5, -0.16], [36.9, 48.0, 1.5, -0.20], [37.8, 48.7, 1.8, -0.04], [38.7, 43.4, 2.2, 0.18], [38.5, 41.6, 2.3, 0.24], [36.9, 49.6, 1.8, 0.05]],
  // 7: North-East
  [[39.4, 50.6, 2.6, 0], [38.4, 45.0, 2.6, -0.16], [35.7, 43.6, 2.6, -0.22], [41.4, 43.6, 2.6, -0.04], [48.0, 43.0, 2.8, 0.18], [48.5, 42.2, 2.8, 0.22], [43.0, 46.5, 2.6, 0.04]],
];

// Measured per-star bow handle riser X/Y and 9-frame empty-string X pixels from `weapon-bow-0..3-sheet.png`.
interface BowSheetMetrics {
  worldSize: number;
  riserPx: number;
  riserPy: number;
  tipLen: number;
  stringPx: readonly number[];
}
const BOW_METRICS: readonly BowSheetMetrics[] = [
  { worldSize: 34, riserPx: 27.5, riserPy: 23.5, tipLen: 16, stringPx: [17, 16, 15, 15, 15, 15, 15, 15, 17] },
  { worldSize: 35, riserPx: 26.5, riserPy: 22.5, tipLen: 17, stringPx: [19, 19, 18, 17, 17, 17, 17, 18, 21] },
  { worldSize: 36, riserPx: 28.5, riserPy: 23.5, tipLen: 17.5, stringPx: [23, 23, 20, 17, 16, 16, 16, 20, 23] },
  { worldSize: 45, riserPx: 35.5, riserPy: 31.0, tipLen: 22, stringPx: [28, 28, 25, 21, 20, 20, 20, 20, 28] },
];

interface UvRect {
  u0: number;
  u1: number;
  vBot: number;
  vTop: number;
}

interface WeaponSpriteEntry {
  kind: "melee1h" | "trident2h" | "bow" | "arrow";
  worldSize: number;
  framePx: number;
  /** Normalized grip (0..1) in top-left-origin sprite space. */
  gx: number;
  gy: number;
  /** Length from grip to blade/weapon tip in world units (for slash trails & sparks). */
  tipLen: number;
  /** Bow-only pixel coordinates for exact 3D nocked-arrow string tracking. */
  riserPx?: number;
  stringPx?: readonly number[];
  frames: UvRect[];
}

function makeUvRect(px: number, py: number, w: number, h: number): UvRect {
  return {
    u0: px / ATLAS_SIZE,
    u1: (px + w) / ATLAS_SIZE,
    vTop: 1 - py / ATLAS_SIZE,
    vBot: 1 - (py + h) / ATLAS_SIZE,
  };
}

function loadRawImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Unified 3D Weapon Enchant (+1..+3) + Golden Treasure Mob shader plugin for the 1-draw-call `WeaponCardBatch`.
 * Encodes per-quad visual state in `vColor.r` bands while preserving day/night/fire lighting `(r,g,b) in [0..1.8]`:
 * - `< 3.0`: +0 normal weapon
 * - `[3.0, 7.0)`: Golden Treasure Mob weapon (24k gold, `litR = vColor.r - 4.0`)
 * - `[7.0, 11.0)`: +1 cyan arcane shimmer (`litR = vColor.r - 8.0`)
 * - `[11.0, 15.0)`: +2 violet-magenta pulsing glow (`litR = vColor.r - 12.0`)
 * - `>= 15.0`: +3 abyssal crimson-violet + molten gold energy (`litR = vColor.r - 16.0`)
 */
class WeaponEnchantPlugin extends MaterialPluginBase {
  static readonly Name = "WeaponEnchantTier";
  private readonly isRimPass: boolean;

  constructor(material: StandardMaterial, isRimPass = false) {
    super(
      material,
      isRimPass ? "WeaponEnchantTierRim" : WeaponEnchantPlugin.Name,
      171,
      undefined,
      true,
      false
    );
    this.isRimPass = isRimPass;
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._enable(true);
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override getClassName(): string {
    return this.isRimPass ? "WeaponEnchantRimPlugin" : "WeaponEnchantPlugin";
  }

  override getUniforms() {
    return {
      externalUniforms: ["uWepTime"],
    };
  }

  private bindUniforms(subMesh: SubMesh): void {
    subMesh.effect?.setFloat("uWepTime", worldFogState.time);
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
    const rimAlphaCode = this.isRimPass
      ? `
wcRawRgb = baseColor.rgb;
wcRawAlpha = baseColor.a;
alpha = smoothstep(0.06, 0.50, wcRawAlpha) * (1.0 - step(0.50, wcRawAlpha));
`
      : `
wcRawRgb = baseColor.rgb;
wcRawAlpha = baseColor.a;
`;
    const coreDiscard = this.isRimPass ? "" : "if (wcRawAlpha < 0.50) discard;";
    return {
      "!baseColor=TEXRD\\(diffuseSampler,vDiffuseUV\\+uvOffset\\);": `
vec2 wcTexel = (vDiffuseUV + uvOffset) * ${ATLAS_SIZE}.0;
vec2 wcSeam = floor(wcTexel + 0.5);
vec2 wcDenom = clamp(fwidth(wcTexel) * 1.15, vec2(1e-4), vec2(1.0));
vec2 wcAaUv = (wcSeam + clamp((wcTexel - wcSeam) / wcDenom, -0.5, 0.5)) / ${ATLAS_SIZE}.0;
baseColor = TEXRD(diffuseSampler, wcAaUv);`,
      CUSTOM_FRAGMENT_DEFINITIONS: `
uniform float uWepTime;
${ENCHANT_PATTERN_GLSL}
`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
vec3 wcRawRgb = vec3(0.0);
float wcRawAlpha = 0.0;
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: rimAlphaCode,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#if defined(DIFFUSE) && defined(VERTEXCOLOR)
if (vColor.r >= 3.0) {
  ${coreDiscard}
  float wcLum = clamp(dot(wcRawRgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
  if (vColor.r < 7.0) {
    // Golden Treasure Mob weapon
    vec3 wcLight = vec3(max(0.0, vColor.r - 4.0), vColor.g, vColor.b);
    float wcMetal = smoothstep(0.03, 0.93, wcLum);
    vec3 wcShadow = vec3(0.24, 0.12, 0.015);
    vec3 wcMid = vec3(0.96, 0.70, 0.10);
    vec3 wcHigh = vec3(1.00, 0.96, 0.62);
    vec3 wcGold = wcMetal < 0.46
      ? mix(wcShadow, wcMid, wcMetal / 0.46)
      : mix(wcMid, wcHigh, (wcMetal - 0.46) / 0.54);
    float wcPhase = (vPositionW.x * 0.10 + vPositionW.y * 0.12) - uWepTime * 3.8;
    float wcSpec = pow(0.5 + 0.5 * sin(wcPhase), 7.0) * (0.35 + 0.65 * wcMetal);
    baseColor.rgb = (wcGold + vec3(1.0, 0.97, 0.78) * wcSpec * 0.60) * wcLight;
  } else if (vColor.r < 11.0) {
    // +1 Enchanted weapon: muted crimson-magenta edge shimmer
    vec3 wcLight = vec3(max(0.0, vColor.r - 8.0), vColor.g, vColor.b);
    vec3 wcLit = max(wcLight, vec3(0.46, 0.46, 0.52));
    float wcPhase = (vPositionW.x * 0.14 + vPositionW.y * 0.16) - uWepTime * 3.4;
    float wcBand = botrunPattern(vPositionW.xy, uWepTime, pow(0.5 + 0.5 * sin(wcPhase), 6.0), 0.0, 1.0);
    vec3 wcTint = mix(wcRawRgb, vec3(1.00, 0.24, 0.48), 0.1474);
    baseColor.rgb = wcTint * wcLight + vec3(1.00, 0.20, 0.46) * (0.10 + wcBand * (0.36 + 0.42 * wcLum)) * 0.67 * wcLit;
  } else if (vColor.r < 15.0) {
    // +2 Enchanted weapon: pulsing violet-magenta sheen + sharp blade glint
    vec3 wcLight = vec3(max(0.0, vColor.r - 12.0), vColor.g, vColor.b);
    vec3 wcLit = max(wcLight, vec3(0.52, 0.46, 0.58));
    float wcPhase = (vPositionW.x * 0.14 + vPositionW.y * 0.17) - uWepTime * 4.6;
    float wcBand = botrunPattern(vPositionW.xy, uWepTime, pow(0.5 + 0.5 * sin(wcPhase), 5.0), 0.0, 2.0);
    float wcPulse = 0.5 + 0.5 * sin(uWepTime * 5.4);
    vec3 wcTint = mix(wcRawRgb, vec3(0.78, 0.36, 1.00), 0.30 + 0.10 * wcPulse);
    baseColor.rgb = wcTint * wcLight + (vec3(0.78, 0.32, 1.00) * (0.18 + 0.14 * wcPulse) + vec3(1.00, 0.80, 1.00) * wcBand * (0.50 + 0.45 * wcLum)) * wcLit;
  } else {
    // +3 Enchanted weapon: abyssal crimson-violet + molten gold scrolling energy
    vec3 wcLight = vec3(max(0.0, vColor.r - 16.0), vColor.g, vColor.b);
    vec3 wcLit = max(wcLight, vec3(0.62, 0.52, 0.60));
    float wcPhase1 = (vPositionW.x * 0.16 + vPositionW.y * 0.18) - uWepTime * 5.6;
    float wcPhase2 = (vPositionW.x * 0.18 - vPositionW.y * 0.14) + uWepTime * 4.4;
    float wcBand = botrunPattern(vPositionW.xy, uWepTime, pow(0.5 + 0.5 * sin(wcPhase1), 4.5), 0.0, 3.0);
    float wcGold = botrunPattern(vPositionW.xy, uWepTime, pow(0.5 + 0.5 * sin(wcPhase2), 9.0), 1.0, 3.0);
    float wcPulse = 0.5 + 0.5 * sin(uWepTime * 6.8);
    vec3 wcShift = mix(vec3(1.00, 0.18, 0.56), vec3(0.68, 0.20, 1.00), 0.5 + 0.5 * sin(uWepTime * 3.8 + vPositionW.y * 0.14));
    vec3 wcTint = mix(wcRawRgb, wcShift, 0.36 + 0.12 * wcPulse);
    vec3 wcGlow = wcShift * (0.24 + 0.18 * wcPulse) + vec3(1.00, 0.50, 0.78) * wcBand * (0.56 + 0.44 * wcLum) + vec3(1.00, 0.90, 0.38) * wcGold * (0.64 + 0.42 * wcLum);
    baseColor.rgb = wcTint * wcLight + wcGlow * wcLit;
  }
}
#endif
`,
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
    u0: number, u1: number, vBot: number, vTop: number,
    r: number, g: number, b: number, a?: number
  ): void;
  commit(): void;
}

const boundMinTmp = new V();
const boundMaxTmp = new V();

function createDynamicQuadBatch(
  name: string,
  mat: StandardMaterial,
  shadowOnly: boolean,
  withColors: boolean,
  withAlpha: boolean,
  initialCap: number,
  rimMat?: StandardMaterial
): DynamicQuadBatch {
  let cap = Math.max(8, initialCap);
  let positions = new Float32Array(cap * 12);
  let normals = new Float32Array(cap * 12);
  let uvs = new Float32Array(cap * 8);
  let colors: Float32Array | null = withColors ? new Float32Array(cap * 16) : null;
  let indices: Uint16Array | Uint32Array = new Uint16Array(cap * 6);

  const fillStatic = (fromQ: number, toQ: number) => {
    for (let q = fromQ; q < toQ; q++) {
      const ni = q * 12;
      for (let v = 0; v < 4; v++) {
        normals[ni + v * 3] = 0;
        normals[ni + v * 3 + 1] = 1;
        normals[ni + v * 3 + 2] = 0;
      }
      if (colors && !withAlpha) {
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
  const rimMesh: Mesh | null = rimMat && !shadowOnly ? new Mesh(`${name}AARim`, scene) : null;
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
    if (rimMesh) {
      vd.applyToMesh(rimMesh, true);
      rimMesh.setBoundingInfo(bounds);
      if (rimMesh.subMeshes[0]) rimMesh.subMeshes[0].setBoundingInfo(bounds);
    }
  };
  applyBuffer();
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  if (withColors) {
    mesh.useVertexColors = true;
    mesh.hasVertexAlpha = withAlpha;
  }
  if (shadowOnly) {
    mesh.layerMask = SHADOW_ONLY;
    cast(mesh);
  }
  mesh.subMeshes[0].indexCount = 0;
  mesh.subMeshes[0].verticesCount = 0;
  mesh.setEnabled(false);

  if (rimMesh && rimMat) {
    rimMesh.material = rimMat;
    rimMesh.isPickable = false;
    rimMesh.receiveShadows = false;
    rimMesh.alphaIndex = 50;
    if (withColors) {
      rimMesh.useVertexColors = true;
      rimMesh.hasVertexAlpha = false;
    }
    rimMesh.subMeshes[0].indexCount = 0;
    rimMesh.subMeshes[0].verticesCount = 0;
    rimMesh.setEnabled(false);
  }

  let count = 0;
  let lastCount = 0;
  let grew = false;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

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

  const uploadSubarray = (kind: string, sub: Float32Array) => {
    const vb = mesh.getVertexBuffer(kind);
    if (vb) vb.updateDirectly(sub, 0, false);
    else mesh.updateVerticesData(kind, sub, false, false);
    if (rimMesh) {
      const rvb = rimMesh.getVertexBuffer(kind);
      if (rvb) rvb.updateDirectly(sub, 0, false);
      else rimMesh.updateVerticesData(kind, sub, false, false);
    }
  };

  return {
    mesh,
    begin() {
      count = 0;
      grew = false;
      minX = Infinity; minY = Infinity; minZ = Infinity;
      maxX = -Infinity; maxY = -Infinity; maxZ = -Infinity;
    },
    pushQuad(
      x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3,
      u0, u1, vBot, vTop, r, g, b, a = 1
    ) {
      if (count >= cap) growCap(count + 1);
      const pi = count * 12;
      positions[pi] = x0; positions[pi + 1] = y0; positions[pi + 2] = z0;
      positions[pi + 3] = x1; positions[pi + 4] = y1; positions[pi + 5] = z1;
      positions[pi + 6] = x2; positions[pi + 7] = y2; positions[pi + 8] = z2;
      positions[pi + 9] = x3; positions[pi + 10] = y3; positions[pi + 11] = z3;

      const ui = count * 8;
      uvs[ui] = u0; uvs[ui + 1] = vBot;
      uvs[ui + 2] = u1; uvs[ui + 3] = vBot;
      uvs[ui + 4] = u1; uvs[ui + 5] = vTop;
      uvs[ui + 6] = u0; uvs[ui + 7] = vTop;

      if (colors) {
        const ci = count * 16;
        for (let k = 0; k < 4; k++) {
          colors[ci + k * 4] = r;
          colors[ci + k * 4 + 1] = g;
          colors[ci + k * 4 + 2] = b;
          if (withAlpha) colors[ci + k * 4 + 3] = a;
        }
      }

      const xLo = Math.min(x0, x1, x2, x3);
      const xHi = Math.max(x0, x1, x2, x3);
      const yLo = Math.min(y0, y1, y2, y3);
      const yHi = Math.max(y0, y1, y2, y3);
      const zLo = Math.min(z0, z1, z2, z3);
      const zHi = Math.max(z0, z1, z2, z3);
      if (xLo < minX) minX = xLo;
      if (xHi > maxX) maxX = xHi;
      if (yLo < minY) minY = yLo;
      if (yHi > maxY) maxY = yHi;
      if (zLo < minZ) minZ = zLo;
      if (zHi > maxZ) maxZ = zHi;
      count++;
    },
    commit() {
      if (count === 0) {
        if (lastCount !== 0) {
          mesh.subMeshes[0].indexCount = 0;
          mesh.subMeshes[0].verticesCount = 0;
          mesh.setEnabled(false);
          if (rimMesh) {
            rimMesh.subMeshes[0].indexCount = 0;
            rimMesh.subMeshes[0].verticesCount = 0;
            rimMesh.setEnabled(false);
          }
          lastCount = 0;
        }
        return;
      }
      lastCount = count;
      if (!mesh.isEnabled()) mesh.setEnabled(true);
      if (rimMesh && !rimMesh.isEnabled()) rimMesh.setEnabled(true);
      if (grew) {
        applyBuffer();
      } else {
        uploadSubarray(VertexBuffer.PositionKind, positions.subarray(0, count * 12));
        uploadSubarray(VertexBuffer.UVKind, uvs.subarray(0, count * 8));
        if (colors) uploadSubarray(VertexBuffer.ColorKind, colors.subarray(0, count * 16));
      }
      mesh.subMeshes[0].verticesCount = count * 4;
      mesh.subMeshes[0].indexCount = count * 6;
      if (rimMesh) {
        rimMesh.subMeshes[0].verticesCount = count * 4;
        rimMesh.subMeshes[0].indexCount = count * 6;
      }
      bounds.reConstruct(
        boundMinTmp.set(minX - 2, minY - 2, minZ - 2),
        boundMaxTmp.set(maxX + 2, maxY + 2, maxZ + 2),
        mesh.getWorldMatrix()
      );
    },
  };
}

// Zero-GC pooled blade-tip slash ribbon trails (<= 24 active trails, 18 smooth sub-stepped samples each).
const MAX_TRAILS = 24;
const TRAIL_SAMPLES = 18;

interface WeaponTrailSlot {
  active: boolean;
  ownerKey: number;
  lastStamp: number;
  count: number;
  head: number;
  r: number;
  g: number;
  b: number;
  maxAlpha: number;
  tipX: Float32Array;
  tipY: Float32Array;
  tipZ: Float32Array;
  midX: Float32Array;
  midY: Float32Array;
  midZ: Float32Array;
  born: Float32Array;
}

export interface PushActorWeaponsInput {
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
  /** Dynamic day/night/fire lighting RGB (`<= 1.8`, raw before Golden +4 encoding). */
  r: number;
  g: number;
  b: number;
  castSunShadow: boolean;
  state: RunState;
  previewSink?: HeroQuadSink;
  previewOnly?: boolean;
}

export function createWeaponCardSystem(enchantTrails?: EnchantTrailSystem) {
  const atlasTex = new DynamicTexture(
    "WeaponCardsAtlas",
    { width: ATLAS_SIZE, height: ATLAS_SIZE },
    scene,
    false,
    Texture.BILINEAR_SAMPLINGMODE
  );
  atlasTex.hasAlpha = true;
  atlasTex.anisotropicFilteringLevel = 1;
  atlasTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  atlasTex.wrapV = Texture.CLAMP_ADDRESSMODE;

  const entries = new Map<string, WeaponSpriteEntry>();
  let preloadPromise: Promise<void> | null = null;
  let atlasRev = 0;
  let activePreviewSink: HeroQuadSink | null = null;
  let activePreviewOnly = false;

  async function buildAtlas(): Promise<void> {
    const ctx = atlasTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

    const allWeapons = Object.values(ITEMS).filter(it => it.category === "weapon");
    const bowItems = allWeapons.filter(it => it.id.startsWith("weapon-bow")).sort((a, b) => a.star - b.star);
    const tridentItems = allWeapons.filter(it => it.twoHanded && !it.id.startsWith("weapon-bow")).sort((a, b) => a.star - b.star);
    const melee1hItems = allWeapons.filter(it => !it.twoHanded && !it.id.startsWith("weapon-bow"));
    const arrowIds = ["ammo-arrow-0", "ammo-arrow-1", "ammo-arrow-2", "ammo-arrow-3"] as const;

    const [bowImgs, tridentImgs, meleeImgs, arrowImgs] = await Promise.all([
      Promise.all(
        bowItems.map(async it => {
          const sheet = await loadRawImage(`./equipment/weapons/weapon-bow-${it.star}-sheet.png`);
          if (sheet) return { item: it, img: sheet, isSheet: true };
          const fb = await loadWeaponImage(it);
          return { item: it, img: fb, isSheet: false };
        })
      ),
      Promise.all(
        tridentItems.map(async it => {
          const world = await loadRawImage(`./equipment/weapons/weapon-trident-${it.star}-world.png`);
          if (world) return { item: it, img: world, isWorld: true };
          const fb = await loadWeaponImage(it);
          return { item: it, img: fb, isWorld: false };
        })
      ),
      Promise.all(melee1hItems.map(async it => ({ item: it, img: await loadWeaponImage(it) }))),
      Promise.all(arrowIds.map(async id => ({ id, img: await loadRawImage(`./equipment/icons/${id}.png`) }))),
    ]);

    // 1) Pack 0★–2★ Bow 9-frame sheets (48×48, 8px gutters: y = 8, 64, 120) and 3★ Bow (64×64, y = 176 & 248).
    let bow48Row = 0;
    for (const { item, img, isSheet } of bowImgs) {
      if (!img) continue;
      const bm = BOW_METRICS[Math.min(BOW_METRICS.length - 1, item.star)] ?? BOW_METRICS[0];
      if (isSheet && item.star < 3) {
        const framePx = 48;
        const py = 8 + bow48Row * 56;
        bow48Row++;
        const frames: UvRect[] = [];
        for (let f = 0; f < 9; f++) {
          const px = 8 + f * 56;
          ctx.drawImage(img, f * framePx, 0, framePx, framePx, px, py, framePx, framePx);
          frames.push(makeUvRect(px, py, framePx, framePx));
        }
        entries.set(item.id, {
          kind: "bow",
          worldSize: bm.worldSize,
          framePx: 48,
          gx: bm.riserPx / 48,
          gy: bm.riserPy / 48,
          tipLen: bm.tipLen,
          riserPx: bm.riserPx,
          stringPx: bm.stringPx,
          frames,
        });
      } else if (isSheet && item.star >= 3) {
        const framePx = 64;
        const frames: UvRect[] = [];
        for (let f = 0; f < 9; f++) {
          const px = 8 + f * 72;
          const py = 176;
          ctx.drawImage(img, f * framePx, 0, framePx, framePx, px, py, framePx, framePx);
          frames.push(makeUvRect(px, py, framePx, framePx));
        }
        entries.set(item.id, {
          kind: "bow",
          worldSize: bm.worldSize,
          framePx: 64,
          gx: bm.riserPx / 64,
          gy: bm.riserPy / 64,
          tipLen: bm.tipLen,
          riserPx: bm.riserPx,
          stringPx: bm.stringPx,
          frames,
        });
      } else {
        // Fallback single 32×32 icon if bow sheet ever failed to load
        const px = 8 + bow48Row * 56;
        const py = 8 + bow48Row * 56;
        ctx.drawImage(img, 0, 0, img.naturalWidth || 32, img.naturalHeight || 32, px, py, 32, 32);
        const uv = makeUvRect(px, py, 32, 32);
        entries.set(item.id, {
          kind: "bow",
          worldSize: 28,
          framePx: 32,
          gx: 0.5,
          gy: 0.5,
          tipLen: 14,
          frames: [uv],
        });
      }
    }

    // 2) Pack 4× 2H Tridents (64×64, 8px gutters) at y = 256, x = 8 + idx * 72.
    let triIdx = 0;
    for (const { item, img, isWorld } of tridentImgs) {
      if (!img) continue;
      const px = 8 + triIdx * 72;
      const py = 256;
      triIdx++;
      if (isWorld) {
        ctx.drawImage(img, 0, 0, 64, 64, px, py, 64, 64);
        entries.set(item.id, {
          kind: "trident2h",
          worldSize: 48,
          framePx: 64,
          gx: 21 / 64,
          gy: 43 / 64,
          tipLen: 35,
          frames: [makeUvRect(px, py, 64, 64)],
        });
      } else {
        ctx.drawImage(img, 0, 0, img.naturalWidth || 32, img.naturalHeight || 32, px, py, 32, 32);
        entries.set(item.id, {
          kind: "trident2h",
          worldSize: 36,
          framePx: 32,
          gx: 10.5 / 32,
          gy: 21.5 / 32,
          tipLen: 26,
          frames: [makeUvRect(px, py, 32, 32)],
        });
      }
    }

    // 3) Pack all 1H melee weapons (32×32) and 4 arrows (32×32) with 8px gutters starting at y = 336.
    let smallIdx = 0;
    const placeSmall = (img: HTMLImageElement): UvRect => {
      const col = smallIdx % 24;
      const row = Math.floor(smallIdx / 24);
      smallIdx++;
      const px = 8 + col * 40;
      const py = 336 + row * 40;
      ctx.drawImage(img, 0, 0, img.naturalWidth || 32, img.naturalHeight || 32, px, py, 32, 32);
      return makeUvRect(px, py, 32, 32);
    };

    for (const { item, img } of meleeImgs) {
      if (!img) continue;
      const uv = placeSmall(img);
      const isDagger = item.id.startsWith("weapon-shank");
      const isRod = item.id.startsWith("weapon-rod-");
      const isCharmFish = Boolean(item.isLuckyCharmFish);
      const isUtilityTool = item.id === "weapon-hatchet" || item.id === "weapon-pickaxe";
      entries.set(item.id, {
        kind: "melee1h",
        worldSize: isRod ? 33 : isCharmFish ? 22 : isDagger ? 23 : isUtilityTool ? 25 : 27.5,
        framePx: 32,
        gx: isRod ? 5.5 / 32 : isCharmFish ? 14 / 32 : 6.8 / 32,
        gy: isRod ? 26.5 / 32 : isCharmFish ? 18 / 32 : 25.2 / 32,
        tipLen: isRod ? 28 : isCharmFish ? 16 : isDagger ? 19 : 23,
        frames: [uv],
      });
    }

    for (const { id, img } of arrowImgs) {
      if (!img) continue;
      const uv = placeSmall(img);
      entries.set(id, {
        kind: "arrow",
        worldSize: 23,
        framePx: 32,
        gx: 4.5 / 32,
        gy: 27.5 / 32,
        tipLen: 20,
        frames: [uv],
      });
    }

    dilateAtlasRgbOnly(ctx, ATLAS_SIZE, 3);
    atlasTex.update(true);
    atlasRev++;
  }

  function preload(): Promise<void> {
    if (!preloadPromise) preloadPromise = buildAtlas();
    return preloadPromise;
  }

  // Weapon card material + Enchant/Golden plugin + WorldFog + depth-safe soft AA silhouette rim pass
  const wepMat = new StandardMaterial("WeaponCardsMat", scene);
  wepMat.diffuseTexture = atlasTex;
  wepMat.diffuseTexture.hasAlpha = true;
  wepMat.alphaCutOff = 0.5;
  wepMat.disableLighting = true;
  wepMat.emissiveColor = Color3.White();
  wepMat.specularColor = Color3.Black();
  wepMat.backFaceCulling = false;
  wepMat.twoSidedLighting = true;
  new WeaponEnchantPlugin(wepMat, false);
  attachWorldFog(wepMat);

  const wepRimMat = new StandardMaterial("WeaponCardsRimMat", scene);
  wepRimMat.diffuseTexture = atlasTex;
  wepRimMat.useAlphaFromDiffuseTexture = true;
  wepRimMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  wepRimMat.disableDepthWrite = true;
  wepRimMat.disableLighting = true;
  wepRimMat.emissiveColor = Color3.White();
  wepRimMat.specularColor = Color3.Black();
  wepRimMat.backFaceCulling = false;
  wepRimMat.twoSidedLighting = true;
  new WeaponEnchantPlugin(wepRimMat, true);
  attachWorldFog(wepRimMat);

  const visBatch = createDynamicQuadBatch("WeaponCardsVisBatch", wepMat, false, true, false, 64, wepRimMat);
  const shadBatch = createDynamicQuadBatch("WeaponCardsShadowBatch", wepMat, true, false, false, 48);

  // Additive 1-draw-call classic white crescent blade-tip swoosh ribbon batch
  const trailTex = new DynamicTexture(
    "WeaponTrailGradTex",
    { width: 64, height: 32 },
    scene,
    false,
    Texture.BILINEAR_SAMPLINGMODE
  );
  {
    trailTex.hasAlpha = true;
    const g = trailTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 32);
    // Canvas top (y=0) = Babylon V=1 (outer blade tip); canvas bottom (y=32) = Babylon V=0 (inner haft).
    const grad = g.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0.0, "rgba(255,255,255,0.55)");
    grad.addColorStop(0.08, "rgba(255,255,255,1.0)");
    grad.addColorStop(0.22, "rgba(255,255,255,0.96)");
    grad.addColorStop(0.50, "rgba(255,255,255,0.62)");
    grad.addColorStop(0.80, "rgba(255,255,255,0.20)");
    grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 32);
    trailTex.update(true);
  }
  const trailMat = new StandardMaterial("WeaponTrailMat", scene);
  trailMat.diffuseTexture = trailTex;
  trailMat.diffuseTexture.hasAlpha = true;
  trailMat.useAlphaFromDiffuseTexture = true;
  trailMat.opacityTexture = trailTex;
  trailMat.alphaMode = Engine.ALPHA_ADD;
  trailMat.disableLighting = true;
  trailMat.disableDepthWrite = true;
  trailMat.backFaceCulling = false;
  trailMat.emissiveColor = Color3.White();
  trailMat.specularColor = Color3.Black();
  const trailBatch = createDynamicQuadBatch("WeaponTrailBatch", trailMat, false, true, true, 256);

  const trailPool: WeaponTrailSlot[] = Array.from({ length: MAX_TRAILS }, () => ({
    active: false,
    ownerKey: 0,
    lastStamp: 0,
    count: 0,
    head: 0,
    r: 1,
    g: 1,
    b: 1,
    maxAlpha: 0.5,
    tipX: new Float32Array(TRAIL_SAMPLES),
    tipY: new Float32Array(TRAIL_SAMPLES),
    tipZ: new Float32Array(TRAIL_SAMPLES),
    midX: new Float32Array(TRAIL_SAMPLES),
    midY: new Float32Array(TRAIL_SAMPLES),
    midZ: new Float32Array(TRAIL_SAMPLES),
    born: new Float32Array(TRAIL_SAMPLES),
  }));

  let frameStamp = 1;
  let frameTime = 0;
  let gruntTrailsThisFrame = 0;

  function pushTrailPoint(
    slot: WeaponTrailSlot,
    tipX: number,
    tipY: number,
    tipZ: number,
    midX: number,
    midY: number,
    midZ: number,
    born: number
  ) {
    const idx = slot.head;
    slot.tipX[idx] = tipX;
    slot.tipY[idx] = tipY;
    slot.tipZ[idx] = tipZ;
    slot.midX[idx] = midX;
    slot.midY[idx] = midY;
    slot.midZ[idx] = midZ;
    slot.born[idx] = born;
    slot.head = (slot.head + 1) % TRAIL_SAMPLES;
    if (slot.count < TRAIL_SAMPLES) slot.count++;
  }

  function recordTrailSample(
    ownerKey: number,
    pivotX: number,
    pivotZ: number,
    tipX: number,
    tipY: number,
    tipZ: number,
    midX: number,
    midY: number,
    midZ: number,
    t: number,
    enchant: EnchantLevel,
    isGolden: boolean
  ) {
    if (activePreviewOnly) return;
    let slot: WeaponTrailSlot | null = null;
    for (let i = 0; i < MAX_TRAILS; i++) {
      if (trailPool[i].active && trailPool[i].ownerKey === ownerKey) {
        slot = trailPool[i];
        break;
      }
    }
    if (!slot) {
      let oldest: WeaponTrailSlot = trailPool[0];
      for (let i = 0; i < MAX_TRAILS; i++) {
        if (!trailPool[i].active) {
          slot = trailPool[i];
          break;
        }
        if (trailPool[i].lastStamp < oldest.lastStamp) oldest = trailPool[i];
      }
      if (!slot) slot = oldest;
      slot.active = true;
      slot.ownerKey = ownerKey;
      slot.count = 0;
      slot.head = 0;
    }

    // Reset trail if last sample is older than 0.14s (new swing started)
    let hasPrev = false;
    let prevIdx = 0;
    if (slot.count > 0) {
      prevIdx = (slot.head - 1 + TRAIL_SAMPLES) % TRAIL_SAMPLES;
      if (t - slot.born[prevIdx] > 0.14) {
        slot.count = 0;
        slot.head = 0;
      } else {
        hasPrev = true;
      }
    }

    // Classic bright white core swoosh (tinted cleanly on +1..+3 / Golden without crushing luminance)
    if (isGolden) {
      slot.r = 1.0; slot.g = 0.94; slot.b = 0.62; slot.maxAlpha = 0.96;
    } else if (enchant >= 3) {
      slot.r = 1.0; slot.g = 0.72; slot.b = 0.88; slot.maxAlpha = 0.98;
    } else if (enchant === 2) {
      slot.r = 0.92; slot.g = 0.74; slot.b = 1.0; slot.maxAlpha = 0.96;
    } else if (enchant === 1) {
      slot.r = 0.74; slot.g = 0.97; slot.b = 1.0; slot.maxAlpha = 0.95;
    } else {
      slot.r = 1.0; slot.g = 1.0; slot.b = 1.0; slot.maxAlpha = 0.94;
    }

    // Radial arc sub-stepping so fast 60fps swings form a silky-smooth curved white crescent swoosh
    if (hasPrev) {
      const pTipX = slot.tipX[prevIdx], pTipY = slot.tipY[prevIdx], pTipZ = slot.tipZ[prevIdx];
      const pMidX = slot.midX[prevIdx], pMidY = slot.midY[prevIdx], pMidZ = slot.midZ[prevIdx];
      const pBorn = slot.born[prevIdx];
      const stepDist = Math.hypot(tipX - pTipX, tipY - pTipY, tipZ - pTipZ);
      if (stepDist > 4.5 && stepDist < 80) {
        const subSteps = stepDist > 14 ? 3 : 2;
        const rPrev = Math.hypot(pTipX - pivotX, pTipZ - pivotZ);
        const rCurr = Math.hypot(tipX - pivotX, tipZ - pivotZ);
        const rMidPrev = Math.hypot(pMidX - pivotX, pMidZ - pivotZ);
        const rMidCurr = Math.hypot(midX - pivotX, midZ - pivotZ);
        for (let k = 1; k < subSteps; k++) {
          const u = k / subSteps;
          let ix = pTipX + (tipX - pTipX) * u;
          const iy = pTipY + (tipY - pTipY) * u;
          let iz = pTipZ + (tipZ - pTipZ) * u;
          const rTarget = rPrev + (rCurr - rPrev) * u;
          const rNow = Math.hypot(ix - pivotX, iz - pivotZ);
          if (rNow > 1 && rTarget > rNow) {
            const boost = rTarget / rNow;
            ix = pivotX + (ix - pivotX) * boost;
            iz = pivotZ + (iz - pivotZ) * boost;
          }
          let mx = pMidX + (midX - pMidX) * u;
          const my = pMidY + (midY - pMidY) * u;
          let mz = pMidZ + (midZ - pMidZ) * u;
          const rmTarget = rMidPrev + (rMidCurr - rMidPrev) * u;
          const rmNow = Math.hypot(mx - pivotX, mz - pivotZ);
          if (rmNow > 1 && rmTarget > rmNow) {
            const boost = rmTarget / rmNow;
            mx = pivotX + (mx - pivotX) * boost;
            mz = pivotZ + (mz - pivotZ) * boost;
          }
          pushTrailPoint(slot, ix, iy, iz, mx, my, mz, pBorn + (t - pBorn) * u);
        }
      }
    }

    pushTrailPoint(slot, tipX, tipY, tipZ, midX, midY, midZ, t);
    slot.lastStamp = frameStamp;
  }

  function encodeVertexColorR(baseR: number, enchant: EnchantLevel, isGolden: boolean): number {
    const clampedR = Math.min(1.8, Math.max(0, baseR));
    if (isGolden) return clampedR + 4.0;
    if (enchant === 1) return clampedR + 8.0;
    if (enchant === 2) return clampedR + 12.0;
    if (enchant >= 3) return clampedR + 16.0;
    return clampedR;
  }

  /**
   * Unified rigid 3D weapon quad builder in world (X, Y, Z) space for 1H melee, 2H melee, 2H bows, and nocked arrows:
   * - Weapon forward axis `W_FWD` points along true 3D `(yaw, pitch)`.
   * - Quad perpendicular axis `W_PERP` cants by `cantRad` (default `45°`) between World Up (`V_UP`) and camera-facing `H_SIDE`,
   *   keeping blades, polearms, and bows readable across all 8 directions (including pure North/South) with zero edge-on collapse.
   */
  function pushTrue3DWeaponQuad(
    entry: WeaponSpriteEntry,
    uv: UvRect,
    gripX: number,
    gripY: number,
    gripZ: number,
    yaw: number,
    pitch: number,
    scale: number,
    r: number,
    g: number,
    b: number,
    enchant: EnchantLevel,
    isGolden: boolean,
    castSunShadow: boolean,
    cantRad = Math.PI * 0.25,
    rollSignOverride?: 1 | -1,
    zTie?: number,
    layerSide?: "front" | "behind",
    layerMargin = 0.75
  ): { tipX: number; tipY: number; tipZ: number; midX: number; midY: number; midZ: number; dzVis: number } {
    const size = entry.worldSize * scale;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    // 1) Unit 3D forward axis W_FWD
    const fx = cosY * cosP;
    const fy = sinP;
    const fz = sinY * cosP;

    // 2) Unit 3D upward perpendicular V_UP (Gram-Schmidt of (0,1,0) against W_FWD => V_UP.y > 0 always)
    let ux = -fx * fy;
    let uy = 1 - fy * fy;
    let uz = -fz * fy;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen;
    uy /= uLen;
    uz /= uLen;

    // 3) Unit horizontal perpendicular H_SIDE oriented so cant opens toward Botrun's 45° camera
    const hLen = Math.hypot(fx, fz) || 1;
    const rollSign = rollSignOverride ?? (cosY >= -0.01 ? 1 : -1);
    const hx = (-fz / hLen) * rollSign;
    const hz = (fx / hLen) * rollSign;

    // 4) Rigid canted quad perpendicular axis W_PERP (strictly orthogonal to W_FWD, |W_PERP| = 1)
    const cosC = Math.cos(cantRad);
    const sinC = Math.sin(cantRad);
    const px = cosC * ux + sinC * hx;
    const py = cosC * uy;
    const pz = cosC * uz + sinC * hz;

    const gx = entry.gx;
    const gy = entry.gy;
    const du0 = -gx * size;
    const dv0 = (gy - 1) * size;
    const du1 = (1 - gx) * size;
    const dv1 = (gy - 1) * size;
    const du2 = (1 - gx) * size;
    const dv2 = gy * size;
    const du3 = -gx * size;
    const dv3 = gy * size;

    let f0: number, p0: number, f1: number, p1: number, f2: number, p2: number, f3: number, p3: number;
    if (entry.kind === "bow") {
      // Upright bow sheet: curved wooden belly on right (+du => +W_FWD), string on left (-du => -W_FWD), limbs vertical (±dv => ±W_PERP)
      f0 = du0; p0 = dv0;
      f1 = du1; p1 = dv1;
      f2 = du2; p2 = dv2;
      f3 = du3; p3 = dv3;
    } else {
      // Diagonal sprites (1H melee, 2H Trident, nocked arrow): hilt/butt/fletch Bottom-Left -> tip/prongs/head Top-Right
      f0 = (du0 + dv0) * SQRT1_2; p0 = (-du0 + dv0) * SQRT1_2;
      f1 = (du1 + dv1) * SQRT1_2; p1 = (-du1 + dv1) * SQRT1_2;
      f2 = (du2 + dv2) * SQRT1_2; p2 = (-du2 + dv2) * SQRT1_2;
      f3 = (du3 + dv3) * SQRT1_2; p3 = (-du3 + dv3) * SQRT1_2;
    }

    const x0 = gripX + f0 * fx + p0 * px;
    const y0 = gripY + f0 * fy + p0 * py;
    const z0 = gripZ + f0 * fz + p0 * pz;
    const x1 = gripX + f1 * fx + p1 * px;
    const y1 = gripY + f1 * fy + p1 * py;
    const z1 = gripZ + f1 * fz + p1 * pz;
    const x2 = gripX + f2 * fx + p2 * px;
    const y2 = gripY + f2 * fy + p2 * py;
    const z2 = gripZ + f2 * fz + p2 * pz;
    const x3 = gripX + f3 * fx + p3 * px;
    const y3 = gripY + f3 * fy + p3 * py;
    const z3 = gripZ + f3 * fz + p3 * pz;

    // Surface normal N = W_FWD x W_PERP for volumetric 3D blade/haft thickness extrusion (0 extra draw calls)
    let nx = fy * pz - fz * py;
    let ny = fz * px - fx * pz;
    let nz = fx * py - fy * px;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
    const useVol = entry.kind !== "arrow";
    const halfT = useVol
      ? (entry.kind === "trident2h" ? 1.15 : entry.kind === "bow" ? 0.95 : 0.90) * scale
      : 0;
    const zPad = Math.abs(nz * halfT);

    // Optional camera-ray depth guard against the vertical actor card (`z = zTie`):
    // shifting `(Δy = -dzVis, Δz = +dzVis)` moves strictly along Botrun's 45° camera ray (`0.000 px` screen shift)
    // while guaranteeing 100% of the extruded weapon stays cleanly in front of or behind the human rig with zero plane slicing.
    let dzVis = 0;
    if (zTie !== undefined && layerSide === "front") {
      const zMax = Math.max(z0, z1, z2, z3) + zPad;
      if (zMax > zTie - layerMargin) dzVis = (zTie - layerMargin) - zMax;
    } else if (zTie !== undefined && layerSide === "behind") {
      const zMin = Math.min(z0, z1, z2, z3) - zPad;
      if (zMin < zTie + layerMargin) dzVis = (zTie + layerMargin) - zMin;
    }
    const dyVis = -dzVis;

    if (useVol) {
      // 3-slice volumetric extrusion along normal N (-halfT, 0 dark forged-bevel core, +halfT)
      const slices: readonly [number, number][] = [
        [-halfT, 0.84],
        [0, 0.54],
        [halfT, 1.0],
      ];
      for (let s = 0; s < slices.length; s++) {
        const off = slices[s][0];
        const sh = slices[s][1];
        const ox = nx * off;
        const oy = ny * off + dyVis;
        const oz = nz * off + dzVis;
        const encSliceR = encodeVertexColorR(r * sh, enchant, isGolden);
        if (!activePreviewOnly) {
          visBatch.pushQuad(
            x0 + ox, y0 + oy, z0 + oz,
            x1 + ox, y1 + oy, z1 + oz,
            x2 + ox, y2 + oy, z2 + oz,
            x3 + ox, y3 + oy, z3 + oz,
            uv.u0, uv.u1, uv.vBot, uv.vTop,
            encSliceR, g * sh, b * sh
          );
        }
        if (activePreviewSink) {
          activePreviewSink.pushQuad(
            x0 + ox, y0 + oy, z0 + oz,
            x1 + ox, y1 + oy, z1 + oz,
            x2 + ox, y2 + oy, z2 + oz,
            x3 + ox, y3 + oy, z3 + oz,
            uv.u0, uv.u1, uv.vBot, uv.vTop,
            encSliceR, g * sh, b * sh
          );
        }
      }
    } else {
      const encR = encodeVertexColorR(r, enchant, isGolden);
      if (!activePreviewOnly) {
        visBatch.pushQuad(
          x0, y0 + dyVis, z0 + dzVis,
          x1, y1 + dyVis, z1 + dzVis,
          x2, y2 + dyVis, z2 + dzVis,
          x3, y3 + dyVis, z3 + dzVis,
          uv.u0, uv.u1, uv.vBot, uv.vTop,
          encR, g, b
        );
      }
      if (activePreviewSink) {
        activePreviewSink.pushQuad(
          x0, y0 + dyVis, z0 + dzVis,
          x1, y1 + dyVis, z1 + dzVis,
          x2, y2 + dyVis, z2 + dzVis,
          x3, y3 + dyVis, z3 + dzVis,
          uv.u0, uv.u1, uv.vBot, uv.vTop,
          encR, g, b
        );
      }
    }
    if (!activePreviewOnly && castSunShadow) {
      shadBatch.pushQuad(
        x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3,
        uv.u0, uv.u1, uv.vBot, uv.vTop,
        1, 1, 1
      );
    }

    if (entry.kind === "bow") {
      // Bow sparks & 0-arrow bow-bash trail follow the actual outer wooden bow limb
      const fTip = size * 0.14;
      const pTip = size * 0.42;
      const fMid = size * 0.18;
      const pMid = -size * 0.10;
      return {
        tipX: gripX + fTip * fx + pTip * px,
        tipY: gripY + fTip * fy + pTip * py + dyVis,
        tipZ: gripZ + fTip * fz + pTip * pz + dzVis,
        midX: gripX + fMid * fx + pMid * px,
        midY: gripY + fMid * fy + pMid * py + dyVis,
        midZ: gripZ + fMid * fz + pMid * pz + dzVis,
        dzVis,
      };
    }

    const outerL = entry.tipLen * scale * (entry.kind === "trident2h" ? 1.08 : 1.10);
    const innerL = entry.tipLen * scale * (entry.kind === "trident2h" ? 0.44 : 0.22);
    return {
      tipX: gripX + outerL * fx,
      tipY: gripY + outerL * fy + dyVis,
      tipZ: gripZ + outerL * fz + dzVis,
      midX: gripX + innerL * fx,
      midY: gripY + innerL * fy + dyVis,
      midZ: gripZ + innerL * fz + dzVis,
      dzVis,
    };
  }

  function begin(t: number): void {
    frameTime = t;
    frameStamp++;
    gruntTrailsThisFrame = 0;
    visBatch.begin();
    shadBatch.begin();
    trailBatch.begin();
  }

  function pushActorWeapons(inp: PushActorWeaponsInput): void {
    activePreviewSink = inp.previewSink ?? null;
    activePreviewOnly = Boolean(inp.previewOnly && inp.previewSink);
    try {
      pushActorWeaponsInner(inp);
    } finally {
      activePreviewSink = null;
      activePreviewOnly = false;
    }
  }

  function pushActorWeaponsInner(inp: PushActorWeaponsInput): void {
    const { actor: a, isHero, safeRow, col, t, x, y, zTie, vScale, extraLift, r, g, b, castSunShadow, state } = inp;

    // 0) SLICE 11 LIVE 3D FISHING ROD POSE (renders best owned 0★–3★ Rod even when fishing directly from Bag!)
    if (isHero && state.fishingCast && !activePreviewSink) {
      const fc = state.fishingCast;
      const entry = entries.get(fc.rodId);
      if (entry) {
        const rowSockets = HAND_3D_W1[safeRow] ?? HAND_3D_W1[2];
        const [sockPx, sockPy, sockD] = rowSockets[0];
        const gripX = x + (sockPx - 48) * vScale;
        const gripY = y + extraLift + (80 - sockPy) * vScale * SQRT2 - sockD * vScale;
        const gripZ = a.z + sockD * vScale;
        const aimDx = fc.targetX - gripX;
        const aimDz = fc.targetZ - gripZ;
        const yaw = Math.hypot(aimDx, aimDz) > 1 ? Math.atan2(aimDz, aimDx) : (ROW_THETA[safeRow] ?? -Math.PI * 0.5);
        const dtPhase = Math.max(0, t - fc.phaseAt);
        let pitch = 0.28;
        if (fc.phase === "cast") {
          const p = Math.min(1, dtPhase / 0.3);
          pitch = p < 0.35 ? 1.05 - (p / 0.35) * 0.15 : 0.90 - ((p - 0.35) / 0.65) * 0.72;
        } else if (fc.phase === "wait") {
          pitch = 0.26 + Math.sin(t * 2.1) * 0.04;
        } else if (fc.phase === "bite") {
          pitch = 0.14 + Math.sin(t * 28) * 0.14;
        } else if (fc.phase === "reel") {
          pitch = 0.48 - fc.tension * 0.26 + Math.sin(t * 18) * (0.04 + fc.tension * 0.07);
        } else {
          // "land" haul lift
          pitch = 0.92;
        }
        const tip = pushTrue3DWeaponQuad(
          entry,
          entry.frames[0],
          gripX,
          gripY,
          gripZ,
          yaw,
          pitch,
          vScale * 1.06,
          r,
          g,
          b,
          fc.rodEnchant,
          false,
          castSunShadow,
          Math.PI * 0.22,
          undefined,
          zTie,
          sockD < 0 ? "front" : "behind",
          0.9
        );
        fc.rodTipX = tip.tipX;
        fc.rodTipY = tip.tipY;
        fc.rodTipZ = tip.tipZ;
        return;
      }
    }

    const gatherSwing =
      isHero && !activePreviewSink && state.gatherToolSwing && t < state.gatherToolSwing.startedAt + state.gatherToolSwing.duration
        ? state.gatherToolSwing
        : null;
    const w1Id = gatherSwing ? gatherSwing.itemId : a.equipped.weapon1;
    const w1Is2H = Boolean(w1Id && ITEMS[w1Id]?.twoHanded);
    const w2Id = gatherSwing || w1Is2H ? undefined : a.equipped.weapon2;
    if (!w1Id && !w2Id) return;

    const isGolden = Boolean(a.isTreasureMob);
    const ench1: EnchantLevel = gatherSwing ? 0 : (a.equippedEnchants?.weapon1 ?? 0);
    const ench2: EnchantLevel = a.equippedEnchants?.weapon2 ?? 0;
    const isMoving = a.action === "move";
    const isAttacking = a.action === "attack1" || a.action === "attack2";
    const activeSwing = gatherSwing
      ? { hand: "w1" as const, kind: gatherSwing.kind, startedAt: gatherSwing.startedAt, duration: gatherSwing.duration }
      : a.lastSwing && t - a.lastSwing.startedAt <= a.lastSwing.duration
        ? a.lastSwing
        : null;
    const allowEnchantWake = !activePreviewOnly && (isHero || Boolean(a.isBoss) || Boolean(a.isLeader));
    const wakeActorMult = isHero ? 1.0 : 0.55;

    // 1) TRUE-3D 2H BOW PATH (Right-hand 45° cant carry + raised ~40° canted 3D draw + coplanar nocked arrow + 0-arrow bash)
    if (w1Id && isBow(w1Id)) {
      const entry = entries.get(w1Id);
      if (!entry) return;
      const baseTheta = ROW_THETA[safeRow] ?? -Math.PI * 0.5;
      const bowRollSign: 1 | -1 = safeRow >= 3 && safeRow <= 5 ? -1 : 1;
      const bowBashSwing = activeSwing && activeSwing.kind === "bowbash" ? activeSwing : null;

      let aimTheta = baseTheta;
      let bowFrame = 0;
      let showNockedArrow = false;
      let raiseK = 0;
      let recoilKick = 0;

      if (isHero && state.bowShot && !activePreviewSink) {
        const bs = state.bowShot;
        if (bs.target && bs.target.hp > 0) {
          const dx = bs.target.x - x;
          const dz = bs.target.z - a.z;
          if (Math.hypot(dx, dz) > 2) aimTheta = Math.atan2(dz, dx);
        }
        if (bs.phase === "aim" || bs.phase === "draw") {
          const prog = Math.max(0, Math.min(1, (t - bs.start) / Math.max(0.05, bs.total)));
          bowFrame = Math.min(5, 1 + Math.floor(prog * 4.99));
          showNockedArrow = true;
          raiseK = Math.min(1, prog / 0.18);
        } else {
          const recLeft = Math.max(0, bs.until - t);
          const recProg = 1 - Math.min(1, recLeft / 0.22);
          bowFrame = Math.min(8, 6 + Math.floor(recProg * 2.99));
          raiseK = Math.max(0, 1 - Math.pow(recProg, 2.2));
          recoilKick = Math.sin((1 - recProg) * Math.PI * 0.5);
        }
      } else if (!isHero) {
        if (a.specialCast && a.specialCast.ability.kind === "volley") {
          const dx = a.specialCast.aimX - x;
          const dz = a.specialCast.aimZ - a.z;
          if (Math.hypot(dx, dz) > 2) aimTheta = Math.atan2(dz, dx);
          const prog = Math.max(0, Math.min(1, (t - a.specialCast.startedAt) / Math.max(0.1, a.specialCast.duration)));
          bowFrame = Math.min(5, 1 + Math.floor(prog * 4.99));
          showNockedArrow = true;
          raiseK = Math.min(1, prog / 0.22);
        } else {
          const dtAtk = a.lastBowShotAt ? t - a.lastBowShotAt : 99;
          if (dtAtk >= 0 && dtAtk < 0.24) {
            if (state.hero.hp > 0) {
              const dx = state.hero.x - x;
              const dz = state.hero.z - a.z;
              if (Math.hypot(dx, dz) > 2) aimTheta = Math.atan2(dz, dx);
            }
            const recProg = dtAtk / 0.24;
            bowFrame = Math.min(8, 6 + Math.floor(recProg * 2.99));
            raiseK = Math.max(0, 1 - recProg * recProg);
            recoilKick = 1 - recProg;
          } else if (!isMoving && a.hp > 0 && state.hero.hp > 0) {
            const tUntil = Math.max(a.rangedReadyAt, a.next) - t;
            const dHero = Math.hypot(state.hero.x - x, (state.hero.z - a.z) * SQRT1_2);
            if (tUntil > 0 && tUntil <= 0.36 && dHero <= 132) {
              const dx = state.hero.x - x;
              const dz = state.hero.z - a.z;
              if (Math.hypot(dx, dz) > 2) aimTheta = Math.atan2(dz, dx);
              const prog = 1 - tUntil / 0.36;
              bowFrame = Math.min(5, 1 + Math.floor(prog * 4.99));
              showNockedArrow = true;
              raiseK = Math.min(1, prog / 0.25);
            }
          }
        }
      }

      const frameCol = isMoving && raiseK === 0 && !bowBashSwing && col >= 1 && col <= 6 ? col : 0;
      const rowSockets = HAND_3D_W1[safeRow] ?? HAND_3D_W1[2];
      const [sockPx, sockPy, baseSockD, runPitchOff] = rowSockets[frameCol] ?? rowSockets[0];
      const sideFactor = Math.abs(Math.cos(baseTheta));
      const idleBreath = Math.sin(t * 2.4 + a.uid);
      // Tilt bow carry horizontally along the runner's hip on East/West side-running (~29° from horizontal vs 90° vertical)
      const carryPitch = -0.10 - 1.06 * sideFactor + (isMoving ? runPitchOff * 0.55 : idleBreath * 0.03);
      const carryCant = Math.PI * 0.25 - 0.44 * sideFactor;

      let yaw = baseTheta;
      let pitch = carryPitch;
      let cantRad = carryCant;
      let sockD = baseSockD;
      let off3X = 0;
      let off3Y = 0;
      let off3Z = 0;
      let strikeScale = 1.0;
      let trailActive = false;

      if (bowBashSwing && raiseK === 0) {
        // Out-of-arrows 3D wooden bow-limb bash
        const p = Math.max(0, Math.min(1, (t - bowBashSwing.startedAt) / Math.max(0.08, bowBashSwing.duration)));
        const baseCos = Math.cos(baseTheta);
        const baseSin = Math.sin(baseTheta);
        const arcSpan = 2.45;
        const wind = -arcSpan * 0.44;
        let angOff: number;
        let reach: number;
        if (p < 0.18) {
          const k = p / 0.18;
          angOff = wind * k;
          reach = -4.5 * k;
          pitch = -0.06 + 0.26 * k;
        } else if (p < 0.62) {
          const k = (p - 0.18) / 0.44;
          const ease = 1 - Math.pow(1 - k, 2.2);
          angOff = wind + arcSpan * ease;
          reach = -4.5 + 22.5 * Math.sin(k * Math.PI * 0.85);
          pitch = 0.20 - 0.40 * ease;
          trailActive = true;
        } else {
          const k = (p - 0.62) / 0.38;
          angOff = (wind + arcSpan) * (1 - k * 0.65);
          reach = 8.5 * (1 - k);
          pitch = -0.20 + 0.12 * k;
          trailActive = k < 0.18;
        }
        yaw = baseTheta + angOff;
        cantRad = 0.72;
        off3X = baseCos * reach + Math.cos(yaw) * 4.0;
        off3Y = 2.5 * Math.sin(p * Math.PI);
        off3Z = baseSin * reach + Math.sin(yaw) * 4.0;
        strikeScale = 1 + 0.12 * Math.sin(p * Math.PI);
        if (Math.sin(yaw) <= 0.35) sockD = Math.min(sockD, -2.8);
      } else if (raiseK > 0) {
        // Raised ~40°-canted 3D archery draw aimed straight at target (extended further forward when aiming North)
        yaw = aimTheta;
        cantRad = carryCant * (1 - raiseK) + 0.70 * raiseK;
        pitch = carryPitch * (1 - raiseK) + (0.04 + recoilKick * 0.14) * raiseK;
        const drawPush = bowFrame >= 1 && bowFrame <= 5 ? (bowFrame / 5) * 2.2 : 0;
        const northShootBoost = Math.max(0, Math.sin(aimTheta)) * 6.5;
        const fwdExt = (8.0 + northShootBoost + drawPush - recoilKick * 2.8) * raiseK;
        off3X = Math.cos(aimTheta) * fwdExt;
        off3Y = (6.5 + Math.max(0, Math.sin(aimTheta)) * 1.5) * raiseK;
        off3Z = Math.sin(aimTheta) * fwdExt;
        if (raiseK > 0.35) {
          sockD = Math.sin(aimTheta) <= 0.35 ? Math.min(baseSockD, -3.0) : Math.max(baseSockD, 2.0);
        }
      } else {
        // Frame-locked one-handed Right-Hand carry (horizontal on East/West sides; pushed further North when facing North)
        if (!isMoving) off3Y = idleBreath * 0.5;
        if (safeRow === 6) {
          off3Z += 8.5;
          off3Y += 2.0;
        } else if (safeRow === 5 || safeRow === 7) {
          off3X += Math.cos(baseTheta) * 4.5;
          off3Z += Math.sin(baseTheta) * 4.5;
          off3Y += 1.0;
        }
      }

      const bowLayerSide: "front" | "behind" =
        bowBashSwing && raiseK === 0
          ? Math.sin(yaw) > 0.38 ? "behind" : "front"
          : raiseK > 0.35
            ? Math.sin(aimTheta) > 0.38 ? "behind" : "front"
            : baseSockD > 0 ? "behind" : "front";

      const gripX = x + (sockPx - 48 + off3X) * vScale;
      const gripY = y + (79 - sockPy) * SQRT2 * vScale + extraLift - sockD * SQRT1_2 + off3Y * vScale;
      const gripZ = zTie + sockD * SQRT1_2 + off3Z * vScale;

      const uv = entry.frames[Math.min(entry.frames.length - 1, bowFrame)];
      const bowPos = pushTrue3DWeaponQuad(
        entry,
        uv,
        gripX,
        gripY,
        gripZ,
        yaw,
        pitch,
        vScale * strikeScale,
        r,
        g,
        b,
        ench1,
        isGolden,
        castSunShadow,
        cantRad,
        bowRollSign,
        zTie,
        bowLayerSide,
        1.15
      );

      if (trailActive) {
        const allowTrail = isHero || Boolean(a.isLeader) || isGolden || gruntTrailsThisFrame < 12;
        if (allowTrail) {
          if (!isHero && !a.isLeader && !isGolden) gruntTrailsThisFrame++;
          recordTrailSample(a.uid << 1, x, zTie, bowPos.tipX, bowPos.tipY, bowPos.tipZ, bowPos.midX, bowPos.midY, bowPos.midZ, t, ench1, isGolden);
        }
      }

      // Coplanar 3D nocked arrow pinned directly on the per-frame pulled bowstring during aim/draw (frames 1..5).
      // Shares the bow's exact camera-ray shift minus 0.38 so it sits cleanly atop the bow riser without ever clipping the back.
      if (showNockedArrow) {
        const bestArrowId = isHero ? (getBestAvailableArrowId(state) ?? "ammo-arrow-0") : "ammo-arrow-0";
        const arrowEntry = entries.get(bestArrowId) ?? entries.get("ammo-arrow-0");
        if (arrowEntry) {
          const riserPx = entry.riserPx ?? entry.framePx * entry.gx;
          const strPx = entry.stringPx?.[bowFrame] ?? riserPx - 10;
          const pullWorld = ((strPx - riserPx) / entry.framePx) * entry.worldSize * vScale;
          const cosP = Math.cos(pitch);
          const fx = Math.cos(yaw) * cosP;
          const fy = Math.sin(pitch);
          const fz = Math.sin(yaw) * cosP;
          const arrowDz = bowPos.dzVis - 0.38;
          const ax = gripX + pullWorld * fx;
          const ay = gripY + pullWorld * fy - arrowDz;
          const az = gripZ + pullWorld * fz + arrowDz;
          const goldArrow = isHero && state.goldShotsOn && goldShotCount(state) > 0;
          pushTrue3DWeaponQuad(
            arrowEntry,
            arrowEntry.frames[0],
            ax,
            ay,
            az,
            yaw,
            pitch,
            vScale,
            goldArrow ? 1.45 : r,
            goldArrow ? 1.25 : g,
            goldArrow ? 0.42 : b,
            goldArrow ? 0 : ench1,
            goldArrow || isGolden,
            castSunShadow,
            cantRad,
            bowRollSign
          );
        }
      }

      if (enchantTrails && allowEnchantWake && (ench1 >= 1 || (a.equippedQualities?.weapon1 ?? 1) > 1)) {
        const ex = bowPos.midX + (bowPos.tipX - bowPos.midX) * 0.65;
        const ey = bowPos.midY + (bowPos.tipY - bowPos.midY) * 0.65;
        const ez = bowPos.midZ + (bowPos.tipZ - bowPos.midZ) * 0.65;
        enchantTrails.emitQuality(-(a.uid*16+1), ex, ey, ez, a.equippedQualities?.weapon1 ?? 1, 5*vScale);
        enchantTrails.emitSource(a.uid * 16 + 1, ex, ey, ez, ench1, 2.6 * vScale, (trailActive ? 2.2 : 1.0) * wakeActorMult);
      }
      return;
    }

    // 2) MELEE WEAPON HELPER (W1 mainhand & W2 offhand)
    const renderMeleeHand = (hand: "w1" | "w2", itemId: string, enchant: EnchantLevel) => {
      const entry = entries.get(itemId);
      if (!entry) return;
      const isOffhand = hand === "w2";
      const is2H = entry.kind === "trident2h";
      const isDual = Boolean(w1Id && w2Id);
      const phaseSign = isOffhand ? -1 : 1;
      const altSign = activeSwing?.alt === 1 ? -1 : 1;

      // Determine whether this hand is actively swinging
      const swingMatchesHand = activeSwing !== null && (activeSwing.hand === hand || is2H || activeSwing.kind === "cleave");
      const npcFallbackSwing = !activeSwing && !isHero && isAttacking && (!isOffhand || !w1Id);

      // 2A) TRUE 3D 45°-TURNED PARALLEL 1H WEAPON QUADS (W1 & W2) WITH FRAME-LOCKED RUNNING HAND SOCKETS
      if (!is2H) {
        const frameCol = isMoving && !swingMatchesHand && col >= 1 && col <= 6 ? col : 0;
        const rowSockets = isOffhand ? (HAND_3D_W2[safeRow] ?? HAND_3D_W2[2]) : (HAND_3D_W1[safeRow] ?? HAND_3D_W1[2]);
        const [sockPx, sockPy, baseSockD, runPitchOff] = rowSockets[frameCol] ?? rowSockets[0];
        const baseTheta = ROW_THETA[safeRow] ?? -Math.PI * 0.5;
        const baseCos = Math.cos(baseTheta);
        const baseSin = Math.sin(baseTheta);

        let yaw = baseTheta;
        let pitch = -0.10;
        let cantRad = Math.PI * 0.25;
        let sockD = baseSockD;
        let off3X = 0;
        let off3Y = 0;
        let off3Z = 0;
        let strikeScale = 1.0;
        let trailActive = false;

        if (swingMatchesHand && activeSwing) {
          const p = Math.max(0, Math.min(1, (t - activeSwing.startedAt) / Math.max(0.08, activeSwing.duration)));
          if (activeSwing.kind === "cleave") {
            const spinYaw = baseTheta - Math.PI * 0.65 + p * Math.PI * 2.25 * phaseSign;
            yaw = spinYaw;
            pitch = -0.04;
            cantRad = 0.88;
            const orbitR = 21 * Math.sin(Math.min(1, p * 1.12) * Math.PI);
            off3X = Math.cos(spinYaw) * orbitR;
            off3Z = Math.sin(spinYaw) * orbitR;
            strikeScale = 1 + 0.16 * Math.sin(p * Math.PI);
            sockD = Math.sin(spinYaw) > 0.3 ? 2.2 : -3.0;
            trailActive = p >= 0.08 && p <= 0.88;
          } else if (activeSwing.kind === "thrust") {
            const isFlurry = activeSwing.duration >= 0.42;
            const stabWave = isFlurry ? Math.sin(p * Math.PI * 3) : Math.sin(p * Math.PI);
            const lunge = p < 0.14 ? -5 * (p / 0.14) : Math.max(-4.5, stabWave * (isFlurry ? 26 : 24));
            const stabTilt = (isFlurry ? Math.sin(p * Math.PI * 3) : altSign) * 0.15;
            yaw = baseTheta + stabTilt * phaseSign;
            pitch = -0.02 + (isFlurry ? 0 : altSign * 0.06);
            off3X = baseCos * lunge;
            off3Z = baseSin * lunge;
            strikeScale = 1 + 0.14 * Math.max(0, stabWave);
            if (baseSin <= 0.35) sockD = Math.min(sockD, -2.6);
            trailActive = lunge > 4 && p >= 0.10 && p <= 0.88;
          } else if (activeSwing.kind === "smash1h") {
            // 1H Club / Hammer / Mace weighty diagonal overhead-to-low bludgeon smash
            const swingDir = isDual ? phaseSign : phaseSign;
            if (p < 0.24) {
              const k = p / 0.24;
              yaw = baseTheta - 0.65 * k * swingDir;
              pitch = -0.08 + 1.03 * k;
              off3X = -baseCos * 4.5 * k;
              off3Y = 13 * k;
              off3Z = -baseSin * 4.5 * k;
              strikeScale = 1 + 0.08 * k;
            } else if (p < 0.68) {
              const k = (p - 0.24) / 0.44;
              const ease = 1 - Math.pow(1 - k, 2.3);
              yaw = baseTheta + (-0.65 + 1.50 * ease) * swingDir;
              pitch = 0.95 - 1.43 * ease;
              const reach = -4.5 + 27.5 * Math.sin(k * Math.PI * 0.82);
              off3X = baseCos * reach + Math.cos(yaw) * 4.5;
              off3Y = 13 * (1 - ease) - 3.5 * ease;
              off3Z = baseSin * reach + Math.sin(yaw) * 4.5;
              strikeScale = 1 + 0.17 * Math.sin(k * Math.PI);
              if (Math.sin(yaw) <= 0.35) sockD = Math.min(sockD, -3.0);
              trailActive = true;
            } else {
              const k = (p - 0.68) / 0.32;
              yaw = baseTheta + 0.85 * (1 - k * 0.75) * swingDir;
              pitch = -0.48 + 0.38 * k;
              off3X = baseCos * 9 * (1 - k);
              off3Y = -3.5 * (1 - k);
              off3Z = baseSin * 9 * (1 - k);
              strikeScale = 1 + 0.04 * (1 - k);
              trailActive = k < 0.18;
            }
          } else if (activeSwing.kind === "slam") {
            if (p < 0.30) {
              const k = p / 0.30;
              yaw = baseTheta;
              pitch = -0.10 + 1.32 * k;
              off3X = -baseCos * 5 * k;
              off3Y = 19 * k;
              off3Z = -baseSin * 5 * k;
              strikeScale = 1 + 0.10 * k;
            } else {
              const k = (p - 0.30) / 0.70;
              const smash = 1 - Math.pow(1 - Math.min(1, k * 1.55), 2.2);
              yaw = baseTheta;
              pitch = 1.22 - 1.82 * smash;
              off3X = baseCos * (21 * smash);
              off3Y = 19 * (1 - smash) - 4 * smash;
              off3Z = baseSin * (21 * smash);
              strikeScale = 1 + 0.18 * Math.sin(Math.min(1, k * 1.3) * Math.PI);
              if (baseSin <= 0.35) sockD = Math.min(sockD, -3.0);
              trailActive = k <= 0.72;
            }
          } else {
            // "slash" or "counter": pronounced wide 3D cleave (alternating forehand/backhand when single-wielding)
            const isCounter = activeSwing.kind === "counter";
            const swingDir = isDual ? phaseSign : phaseSign * altSign;
            const arcSpan = isCounter ? 3.15 : 2.85;
            const wind = -arcSpan * 0.48;
            let angOff: number;
            let reach: number;
            if (p < 0.16) {
              const k = p / 0.16;
              angOff = wind * k;
              reach = -5.5 * k;
              pitch = -0.08 + 0.34 * k;
              strikeScale = 1 + 0.05 * k;
            } else if (p < 0.58) {
              const k = (p - 0.16) / 0.42;
              const ease = 1 - Math.pow(1 - k, 2.3);
              angOff = wind + arcSpan * ease;
              const peakReach = isCounter ? 25 : 22;
              reach = -5.5 + (peakReach + 5.5) * Math.sin(k * Math.PI * 0.82);
              pitch = 0.26 - 0.56 * ease;
              strikeScale = 1 + 0.16 * Math.sin(k * Math.PI);
              trailActive = true;
            } else {
              const k = (p - 0.58) / 0.42;
              angOff = (wind + arcSpan) * (1 - k * 0.65);
              reach = (isCounter ? 12 : 10) * (1 - k);
              pitch = -0.30 + 0.20 * k;
              strikeScale = 1 + 0.04 * (1 - k);
              trailActive = k < 0.22;
            }
            yaw = baseTheta + angOff * swingDir;
            off3X = baseCos * reach + Math.cos(yaw) * 6.5;
            off3Z = baseSin * reach + Math.sin(yaw) * 6.5;
            if (Math.sin(yaw) <= 0.35) sockD = Math.min(sockD, -2.8);
          }
        } else if (npcFallbackSwing) {
          const p = Math.min(1, ((t - a.start) * 8) / 6);
          yaw = baseTheta + (-1.1 + Math.sin(Math.min(1, p * 1.1) * Math.PI) * 2.4) * phaseSign;
          const reach = Math.sin(p * Math.PI) * 16;
          off3X = baseCos * reach;
          off3Z = baseSin * reach;
          strikeScale = 1 + 0.12 * Math.sin(p * Math.PI);
          trailActive = p >= 0.16 && p <= 0.74;
        } else if (activeSwing && !swingMatchesHand) {
          // Non-swinging hand stays parallel to facing direction and braces back
          const p = Math.max(0, Math.min(1, (t - activeSwing.startedAt) / Math.max(0.08, activeSwing.duration)));
          const brace = Math.sin(p * Math.PI);
          off3X = -baseCos * 3.5 * brace;
          off3Z = -baseSin * 3.5 * brace;
          pitch = -0.10 - 0.10 * brace;
        } else if (isMoving) {
          // Exact frame-locked running hand position (zero continuous sine drift!)
          pitch = -0.10 + runPitchOff;
        } else {
          // Subtle idle breathing
          const breath = Math.sin(t * 2.4 + a.uid + (isOffhand ? 1.6 : 0));
          off3Y = breath * 0.55;
          pitch = -0.12 + breath * 0.03;
        }

        const gripX = x + (sockPx - 48 + off3X) * vScale;
        const gripY = y + (79 - sockPy) * SQRT2 * vScale + extraLift - sockD * SQRT1_2 + off3Y * vScale;
        const gripZ = zTie + sockD * SQRT1_2 + off3Z * vScale;
        // When dual-wielding facing South (towards camera), mirror the left hand's cant turn so W1 (+cant) and W2 (-cant) angle symmetrically.
        const southDualMirrorRoll: 1 | -1 | undefined =
          isDual && isOffhand && safeRow === 2 && !swingMatchesHand && !npcFallbackSwing ? -1 : undefined;

        const pts = pushTrue3DWeaponQuad(
          entry,
          entry.frames[0],
          gripX,
          gripY,
          gripZ,
          yaw,
          pitch,
          vScale * strikeScale,
          r,
          g,
          b,
          enchant,
          isGolden,
          castSunShadow,
          cantRad,
          southDualMirrorRoll
        );

        if (trailActive) {
          const allowTrail = isHero || Boolean(a.isLeader) || isGolden || gruntTrailsThisFrame < 12;
          if (allowTrail) {
            if (!isHero && !a.isLeader && !isGolden) gruntTrailsThisFrame++;
            const ownerKey = (a.uid << 1) | (isOffhand ? 1 : 0);
            recordTrailSample(ownerKey, x, zTie, pts.tipX, pts.tipY, pts.tipZ, pts.midX, pts.midY, pts.midZ, t, enchant, isGolden);
          }
        }

        if (enchantTrails && allowEnchantWake && (enchant >= 1 || (a.equippedQualities?.[isOffhand ? "weapon2" : "weapon1"] ?? 1) > 1)) {
          const ex = pts.midX + (pts.tipX - pts.midX) * 0.65;
          const ey = pts.midY + (pts.tipY - pts.midY) * 0.65;
          const ez = pts.midZ + (pts.tipZ - pts.midZ) * 0.65;
          enchantTrails.emitQuality(-(a.uid*16+(isOffhand ? 2 : 1)), ex, ey, ez, a.equippedQualities?.[isOffhand ? "weapon2" : "weapon1"] ?? 1, 5*vScale);
          enchantTrails.emitSource(
            a.uid * 16 + (isOffhand ? 2 : 1),
            ex, ey, ez,
            enchant,
            2.2 * vScale,
            (trailActive ? 2.2 : 1.0) * wakeActorMult
          );
        }
        return;
      }

      // 2B) TRUE-3D CROSS-BODY FRONT CARRY 2H MELEE PATH (Tridents now, Greatswords/2H Hammers later)
      const frameCol = isMoving && !swingMatchesHand && col >= 1 && col <= 6 ? col : 0;
      const rSock = (HAND_3D_W1[safeRow] ?? HAND_3D_W1[2])[frameCol] ?? HAND_3D_W1[2][0];
      const lSock = (HAND_3D_W2[safeRow] ?? HAND_3D_W2[2])[frameCol] ?? HAND_3D_W2[2][0];
      const midPx = (rSock[0] + lSock[0]) * 0.5 + (safeRow === 2 || safeRow === 6 ? 1.5 : 0);
      const midPy = (rSock[1] + lSock[1]) * 0.5 + (safeRow === 2 ? 1.0 : safeRow === 6 ? 1.2 : -1.5);
      const rPitch = rSock[3];

      const baseTheta = ROW_THETA[safeRow] ?? -Math.PI * 0.5;
      const baseCos = Math.cos(baseTheta);
      const baseSin = Math.sin(baseTheta);
      const baseSockD =
        safeRow === 5 || safeRow === 6 || safeRow === 7
          ? 2.3
          : safeRow === 0 || safeRow === 4
            ? -2.8
            : -3.8;
      const fwdClear = safeRow === 2 ? 6.2 : safeRow === 6 ? 3.8 : safeRow === 5 || safeRow === 7 ? 4.8 : 4.2;

      // South & North (plus diagonal transitions) span horizontally across BOTH hands so the butt clears the hip and prongs clear the lead hand.
      const crossYaw =
        safeRow === 2
          ? 1.14
          : safeRow === 6
            ? 1.30
            : safeRow === 1
              ? 0.66
              : safeRow === 5
                ? 0.58
                : safeRow === 3
                  ? -0.36
                  : safeRow === 7
                    ? -0.42
                    : 0.24;
      const handTilt =
        safeRow === 2
          ? (rSock[1] - lSock[1]) * 0.026
          : safeRow === 6
            ? (rSock[1] - lSock[1]) * 0.022
            : 0;
      const basePitch2H =
        safeRow === 2
          ? 0.22 + handTilt
          : safeRow === 6
            ? -0.06 + handTilt
            : safeRow === 1 || safeRow === 3
              ? 0.27
              : safeRow === 5
                ? 0.06
                : safeRow === 7
                  ? 0.08
                  : 0.38;
      const baseCant2H =
        safeRow === 2 || safeRow === 6
          ? 0.72
          : safeRow === 1 || safeRow === 3 || safeRow === 5 || safeRow === 7
            ? 0.74
            : Math.PI * 0.25;

      let yaw = baseTheta + crossYaw;
      let pitch = basePitch2H;
      let cantRad = baseCant2H;
      let sockD = baseSockD;
      let off3X = baseCos * fwdClear;
      let off3Y = 0;
      let off3Z = baseSin * fwdClear;
      let strikeScale = 1.0;
      let trailActive = false;

      if (swingMatchesHand && activeSwing) {
        const p = Math.max(0, Math.min(1, (t - activeSwing.startedAt) / Math.max(0.08, activeSwing.duration)));
        if (activeSwing.kind === "cleave") {
          // Whirlwind Cleave active skill ONLY: full 385° 3D orbital spin
          const spinYaw = baseTheta - Math.PI * 0.65 + p * Math.PI * 2.14;
          yaw = spinYaw;
          pitch = 0.02;
          cantRad = 0.94;
          const orbitR = 28 * Math.sin(Math.min(1, p * 1.12) * Math.PI);
          off3X = Math.cos(spinYaw) * orbitR;
          off3Z = Math.sin(spinYaw) * orbitR;
          strikeScale = 1 + 0.16 * Math.sin(p * Math.PI);
          sockD = Math.sin(spinYaw) > 0.3 ? 2.4 : -3.4;
          trailActive = p >= 0.08 && p <= 0.90;
        } else if (activeSwing.kind === "lunge2h" || activeSwing.kind === "thrust") {
          // Heavy 2H forward spear/trident lunge
          let lunge: number;
          if (p < 0.20) {
            const k = p / 0.20;
            lunge = -8.5 * k;
            pitch = basePitch2H * (1 - k) + 0.12 * k;
            yaw = baseTheta + crossYaw * (1 - k);
          } else if (p < 0.66) {
            const k = (p - 0.20) / 0.46;
            const thrustPeak = Math.sin(Math.min(1, k * 1.18) * Math.PI * 0.85);
            lunge = -8.5 + 39.5 * thrustPeak;
            pitch = 0.12 - 0.14 * Math.min(1, k * 1.4);
            yaw = baseTheta;
            strikeScale = 1 + 0.16 * thrustPeak;
            trailActive = lunge > 5;
          } else {
            const k = (p - 0.66) / 0.34;
            lunge = 14 * (1 - k) + fwdClear * k;
            pitch = -0.02 * (1 - k) + basePitch2H * k;
            yaw = baseTheta + crossYaw * k;
            strikeScale = 1 + 0.04 * (1 - k);
            trailActive = k < 0.14;
          }
          off3X = baseCos * lunge;
          off3Z = baseSin * lunge;
          if (baseSin <= 0.35) sockD = Math.min(sockD, -3.6);
        } else if (activeSwing.kind === "slam") {
          // Future 2H Hammer / Polearm overhead Crushing Blow
          if (p < 0.32) {
            const k = p / 0.32;
            yaw = baseTheta;
            pitch = basePitch2H + (1.30 - basePitch2H) * k;
            off3X = -baseCos * 6 * k;
            off3Y = 23 * k;
            off3Z = -baseSin * 6 * k;
            strikeScale = 1 + 0.11 * k;
          } else {
            const k = (p - 0.32) / 0.68;
            const smash = 1 - Math.pow(1 - Math.min(1, k * 1.5), 2.2);
            yaw = baseTheta;
            pitch = 1.30 - 1.92 * smash;
            off3X = baseCos * (26 * smash);
            off3Y = 23 * (1 - smash) - 5 * smash;
            off3Z = baseSin * (26 * smash);
            strikeScale = 1 + 0.19 * Math.sin(Math.min(1, k * 1.3) * Math.PI);
            if (baseSin <= 0.35) sockD = Math.min(sockD, -3.6);
            trailActive = k <= 0.72;
          }
        } else {
          // "sweep2h", "counter", or "slash": broad ~178° two-handed front polearm cleave
          const isCounter = activeSwing.kind === "counter";
          const arcSpan = isCounter ? 3.35 : 3.10;
          const wind = -arcSpan * 0.50;
          let angOff: number;
          let reach: number;
          if (p < 0.18) {
            const k = p / 0.18;
            angOff = crossYaw * (1 - k) + wind * k;
            reach = fwdClear - (7 + fwdClear) * k;
            pitch = basePitch2H * (1 - k) + 0.28 * k;
            strikeScale = 1 + 0.05 * k;
          } else if (p < 0.62) {
            const k = (p - 0.18) / 0.44;
            const ease = 1 - Math.pow(1 - k, 2.3);
            angOff = wind + arcSpan * ease;
            const peakReach = isCounter ? 29 : 26;
            reach = -7 + (peakReach + 7) * Math.sin(k * Math.PI * 0.84);
            pitch = 0.28 - 0.46 * ease;
            cantRad = 0.92;
            strikeScale = 1 + 0.17 * Math.sin(k * Math.PI);
            trailActive = true;
          } else {
            const k = (p - 0.62) / 0.38;
            angOff = (wind + arcSpan) * (1 - k) + crossYaw * k;
            reach = (isCounter ? 15 : 13) * (1 - k) + fwdClear * k;
            pitch = -0.18 * (1 - k) + basePitch2H * k;
            cantRad = 0.92 * (1 - k) + baseCant2H * k;
            strikeScale = 1 + 0.04 * (1 - k);
            trailActive = k < 0.20;
          }
          yaw = baseTheta + angOff;
          off3X = baseCos * reach + Math.cos(yaw) * 6.5;
          off3Z = baseSin * reach + Math.sin(yaw) * 6.5;
          if (Math.sin(yaw) <= 0.35) sockD = Math.min(sockD, -3.6);
        }
      } else if (npcFallbackSwing) {
        const p = Math.min(1, ((t - a.start) * 8) / 6);
        yaw = baseTheta + (-1.3 + Math.sin(Math.min(1, p * 1.1) * Math.PI) * 2.8);
        const reach = Math.sin(p * Math.PI) * 20;
        off3X = baseCos * reach;
        off3Z = baseSin * reach;
        cantRad = 0.90;
        strikeScale = 1 + 0.13 * Math.sin(p * Math.PI);
        if (Math.sin(yaw) <= 0.35) sockD = Math.min(sockD, -3.6);
        trailActive = p >= 0.16 && p <= 0.74;
      } else if (isMoving) {
        // Frame-locked cross-body carry with stride pump driven directly by the 6 run frames
        if (safeRow === 2 || safeRow === 6) {
          yaw = baseTheta + crossYaw - rPitch * 0.22;
          pitch = basePitch2H + Math.abs(rPitch) * 0.08;
        } else if (safeRow === 1 || safeRow === 3 || safeRow === 5 || safeRow === 7) {
          yaw = baseTheta + crossYaw - rPitch * 0.30;
          pitch = basePitch2H + Math.abs(rPitch) * 0.12 + rPitch * 0.08;
        } else {
          yaw = baseTheta + crossYaw - rPitch * 0.45;
          pitch = 0.40 + Math.abs(rPitch) * 0.18 + rPitch * 0.14;
        }
        const runFwd = fwdClear + rPitch * 3.0;
        off3X = baseCos * runFwd;
        off3Z = baseSin * runFwd;
      } else {
        // Idle cross-body ready guard
        const breath = Math.sin(t * 2.2 + a.uid);
        off3Y = breath * 0.65;
        pitch = basePitch2H + breath * 0.03;
      }

      const twoHLayerSide: "front" | "behind" =
        swingMatchesHand && activeSwing
          ? Math.sin(yaw) > 0.38 ? "behind" : "front"
          : safeRow === 5 || safeRow === 6 || safeRow === 7
            ? "behind"
            : "front";

      const gripX = x + (midPx - 48 + off3X) * vScale;
      const gripY = y + (79 - midPy) * SQRT2 * vScale + extraLift - sockD * SQRT1_2 + off3Y * vScale;
      const gripZ = zTie + sockD * SQRT1_2 + off3Z * vScale;

      const pts = pushTrue3DWeaponQuad(
        entry,
        entry.frames[0],
        gripX,
        gripY,
        gripZ,
        yaw,
        pitch,
        vScale * strikeScale,
        r,
        g,
        b,
        enchant,
        isGolden,
        castSunShadow,
        cantRad,
        undefined,
        zTie,
        twoHLayerSide,
        2.5
      );

      if (trailActive) {
        const allowTrail = isHero || Boolean(a.isLeader) || isGolden || gruntTrailsThisFrame < 12;
        if (allowTrail) {
          if (!isHero && !a.isLeader && !isGolden) gruntTrailsThisFrame++;
          recordTrailSample(a.uid << 1, x, zTie, pts.tipX, pts.tipY, pts.tipZ, pts.midX, pts.midY, pts.midZ, t, enchant, isGolden);
        }
      }

      if (enchantTrails && allowEnchantWake && (enchant >= 1 || (a.equippedQualities?.weapon1 ?? 1) > 1)) {
        const ex = pts.midX + (pts.tipX - pts.midX) * 0.65;
        const ey = pts.midY + (pts.tipY - pts.midY) * 0.65;
        const ez = pts.midZ + (pts.tipZ - pts.midZ) * 0.65;
        enchantTrails.emitQuality(-(a.uid*16+1), ex, ey, ez, a.equippedQualities?.weapon1 ?? 1, 6*vScale);
        enchantTrails.emitSource(
          a.uid * 16 + 1,
          ex, ey, ez,
          enchant,
          3.0 * vScale,
          (trailActive ? 2.2 : 1.0) * wakeActorMult
        );
      }
    };

    if (w1Id) renderMeleeHand("w1", w1Id, ench1);
    if (w2Id) renderMeleeHand("w2", w2Id, ench2);
  }

  function commit(): void {
    // Emit active blade-tip slash ribbons into the 1-draw-call additive trail batch (single-alpha, un-premultiplied RGB!).
    const trailLife = 0.24;
    for (let i = 0; i < MAX_TRAILS; i++) {
      const slot = trailPool[i];
      if (!slot.active || slot.count < 2) {
        if (slot.active && frameStamp - slot.lastStamp > 20) slot.active = false;
        continue;
      }
      const newestIdx = (slot.head - 1 + TRAIL_SAMPLES) % TRAIL_SAMPLES;
      if (frameTime - slot.born[newestIdx] > trailLife) {
        slot.active = false;
        slot.count = 0;
        continue;
      }
      const start = (slot.head - slot.count + TRAIL_SAMPLES) % TRAIL_SAMPLES;
      for (let s = 0; s < slot.count - 1; s++) {
        const i0 = (start + s) % TRAIL_SAMPLES;
        const i1 = (start + s + 1) % TRAIL_SAMPLES;
        const age0 = (frameTime - slot.born[i0]) / trailLife;
        const age1 = (frameTime - slot.born[i1]) / trailLife;
        if (age0 >= 1 && age1 >= 1) continue;
        const fade = Math.max(0, 1 - Math.max(age0, age1));
        const taper = Math.pow((s + 1) / slot.count, 0.75);
        const alpha = Math.min(1, slot.maxAlpha * fade * taper);
        if (alpha <= 0.02) continue;
        trailBatch.pushQuad(
          slot.midX[i0], slot.midY[i0], slot.midZ[i0],
          slot.midX[i1], slot.midY[i1], slot.midZ[i1],
          slot.tipX[i1], slot.tipY[i1], slot.tipZ[i1],
          slot.tipX[i0], slot.tipY[i0], slot.tipZ[i0],
          0, 1, 0, 1,
          slot.r, slot.g, slot.b, alpha
        );
      }
    }

    visBatch.commit();
    shadBatch.commit();
    trailBatch.commit();
  }

  function rebaseZ(shiftZ: number): void {
    if (shiftZ === 0) return;
    for (let i = 0; i < MAX_TRAILS; i++) {
      const slot = trailPool[i];
      if (!slot.active) continue;
      for (let k = 0; k < TRAIL_SAMPLES; k++) {
        slot.tipZ[k] += shiftZ;
        slot.midZ[k] += shiftZ;
      }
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
    pushActorWeapons,
    commit,
    rebaseZ,
    getAtlasSource,
  };
}

export type WeaponCardSystem = ReturnType<typeof createWeaponCardSystem>;
