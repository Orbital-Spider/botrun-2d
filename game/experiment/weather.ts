import { Engine } from "@babylonjs/core/Engines/engine";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";

export type WeatherKind = "clear" | "cloudy" | "drizzle" | "rain" | "storm";
export type WeatherMode = "auto" | WeatherKind;

export interface WorldFogUniforms {
  focusX: number;
  focusZ: number;
  radius: number;
  strength: number;
  r: number;
  g: number;
  b: number;
  heightFalloff: number;
  fireX: number;
  fireZ: number;
  fireRadius: number;
  fireStrength: number;
  flashX: number;
  flashZ: number;
  flashRadius: number;
  flashStrength: number;
  time: number;
  driftAmp: number;
  dayMist: number;
  /** Dev perspective camera experiment: eye (world), haze start/end (art px) and strength toward the sky colour. */
  perspX: number;
  perspY: number;
  perspZ: number;
  perspStart: number;
  perspEnd: number;
  perspStrength: number;
  skyR: number;
  skyG: number;
  skyB: number;
}

/** Shared live 3D world-space fog state read by every attached WorldFog3DPlugin without shader recompilation. */
export const worldFogState: WorldFogUniforms = {
  focusX: 640,
  focusZ: 380,
  radius: 260,
  strength: 0,
  r: 0.04,
  g: 0.06,
  b: 0.13,
  heightFalloff: 0.005,
  fireX: 0,
  fireZ: 0,
  fireRadius: 180,
  fireStrength: 0,
  flashX: 0,
  flashZ: 0,
  flashRadius: 120,
  flashStrength: 0,
  time: 0,
  driftAmp: 0.25,
  dayMist: 0,
  perspX: 0,
  perspY: 0,
  perspZ: 0,
  perspStart: 500,
  perspEnd: 1600,
  perspStrength: 0,
  skyR: 0.62,
  skyG: 0.75,
  skyB: 0.88,
};

/**
 * True 3D World-Space Fog MaterialPlugin for Babylon 8 StandardMaterial.
 * Computes volumetric radial + height-stratified + drifting world-anchored fog directly on 3D geometry
 * (ground, scenery atlas, trees, tents, actors) with real 3D campfire & VFX light carving.
 */
class WorldFog3DPlugin extends MaterialPluginBase {
  static readonly Name = "WorldFog3D";

  constructor(material: StandardMaterial) {
    super(material, WorldFog3DPlugin.Name, 185, undefined, true, false);
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._enable(true);
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override getClassName(): string {
    return "WorldFog3DPlugin";
  }

  override getUniforms() {
    return {
      externalUniforms: ["uWFogFocus", "uWFogColor", "uWFogFire", "uWFogFlash", "uWFogAnim", "uWFogPersp", "uWFogPersp2", "uWFogSky"],
    };
  }

  private bindFogUniforms(subMesh: SubMesh): void {
    const effect = subMesh.effect;
    if (!effect) return;
    const f = worldFogState;
    effect.setFloat4("uWFogFocus", f.focusX, f.focusZ, f.radius, f.strength);
    effect.setFloat4("uWFogColor", f.r, f.g, f.b, f.heightFalloff);
    effect.setFloat4("uWFogFire", f.fireX, f.fireZ, f.fireRadius, f.fireStrength);
    effect.setFloat4("uWFogFlash", f.flashX, f.flashZ, f.flashRadius, f.flashStrength);
    effect.setFloat4("uWFogAnim", f.time, f.driftAmp, f.dayMist, 0);
    effect.setFloat4("uWFogPersp", f.perspX, f.perspY, f.perspZ, f.perspStrength);
    effect.setFloat4("uWFogPersp2", f.perspStart, f.perspEnd, 0, 0);
    effect.setFloat4("uWFogSky", f.skyR, f.skyG, f.skyB, 0);
  }

  override bindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindFogUniforms(subMesh);
  }

  override hardBindForSubMesh(
    _uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    this.bindFogUniforms(subMesh);
  }

  override getCustomCode(shaderType: string, shaderLanguage = ShaderLanguage.GLSL) {
    if (shaderType !== "fragment" || shaderLanguage !== ShaderLanguage.GLSL) return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
uniform vec4 uWFogFocus;
uniform vec4 uWFogColor;
uniform vec4 uWFogFire;
uniform vec4 uWFogFlash;
uniform vec4 uWFogAnim;
uniform vec4 uWFogPersp;
uniform vec4 uWFogPersp2;
uniform vec4 uWFogSky;
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
if (uWFogFocus.w > 0.002 || uWFogAnim.z > 0.002) {
  // Include vertical height projection (vPositionW.y * 0.65) so tall tree canopies & upright sprites are fully covered by fog rather than jutting bright over foggy ground
  float wfProjZ = vPositionW.z + max(0.0, vPositionW.y) * 0.65;
  vec2 wfDp = vec2(vPositionW.x - uWFogFocus.x, (wfProjZ - uWFogFocus.y) * 0.70710678);
  float wfDist = length(wfDp);
  float wfT = uWFogAnim.x;
  float wfW1 = sin(vPositionW.x * 0.015 + wfT * 0.36 + cos(wfProjZ * 0.011 - wfT * 0.22));
  float wfW2 = cos(wfProjZ * 0.017 + wfT * 0.28 - sin(vPositionW.x * 0.013 + wfT * 0.16));
  float wfWave = (wfW1 * 0.5 + wfW2 * 0.5) * uWFogAnim.y;
  float wfH = clamp(1.0 - max(0.0, vPositionW.y) * uWFogColor.w, 0.94, 1.02);
  float wfRad = smoothstep(uWFogFocus.z * 0.24, uWFogFocus.z * 1.15, wfDist + wfWave * 42.0);
  float wfMist = uWFogAnim.z * smoothstep(uWFogFocus.z * 0.14, uWFogFocus.z * 1.08, wfDist + wfWave * 54.0);
  float wfAmt = clamp((wfRad * uWFogFocus.w + wfMist * (0.72 + 0.28 * (0.5 + wfWave))) * wfH, 0.0, 0.94);
  if (uWFogFire.w > 0.01) {
    vec2 wfDf = vec2(vPositionW.x - uWFogFire.x, (vPositionW.z - uWFogFire.y) * 0.70710678);
    float wfFireClr = (1.0 - smoothstep(uWFogFire.z * 0.16, uWFogFire.z, length(wfDf))) * uWFogFire.w;
    wfAmt *= (1.0 - wfFireClr * 0.90);
  }
  if (uWFogFlash.w > 0.01) {
    vec2 wfDv = vec2(vPositionW.x - uWFogFlash.x, (vPositionW.z - uWFogFlash.y) * 0.70710678);
    float wfVfxClr = (1.0 - smoothstep(uWFogFlash.z * 0.15, uWFogFlash.z, length(wfDv))) * uWFogFlash.w;
    wfAmt *= (1.0 - wfVfxClr * 0.85);
  }
  float wfDith = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 0.018 - 0.009;
  wfAmt = clamp(wfAmt + wfDith, 0.0, 0.94);
  color.rgb = mix(color.rgb, uWFogColor.rgb, wfAmt);
}
if (uWFogPersp.w > 0.001) {
  // Dev perspective camera: distance haze in art px (world Y/Z carry the 1/slope ortho stretch).
  vec3 wpD = vec3(vPositionW.x - uWFogPersp.x, (vPositionW.y - uWFogPersp.y) * 0.70710678, (vPositionW.z - uWFogPersp.z) * 0.70710678);
  float wpAmt = smoothstep(uWFogPersp2.x, uWFogPersp2.y, length(wpD)) * uWFogPersp.w;
  color.rgb = mix(color.rgb, uWFogSky.rgb, wpAmt);
}
`,
    };
  }
}

/** Attach the shared 3D World Fog plugin once to any StandardMaterial. */
export function attachWorldFog(mat: StandardMaterial): void {
  if (mat.pluginManager?.getPlugin(WorldFog3DPlugin.Name)) return;
  new WorldFog3DPlugin(mat);
}

interface WeatherProfile {
  cloud: number;
  rain: number;
  storm: number;
  windMag: number; // max 3D wind strength (direction shifts dynamically: straight down, left, right, north, south!)
  minDur: number;
  maxDur: number;
  label: string;
}

const WEATHER_PROFILES: Record<WeatherKind, WeatherProfile> = {
  clear: { cloud: 0, rain: 0, storm: 0, windMag: 10, minDur: 240, maxDur: 420, label: "Clear" },
  cloudy: { cloud: 0.72, rain: 0, storm: 0, windMag: 18, minDur: 75, maxDur: 135, label: "Cloudy" },
  drizzle: { cloud: 0.82, rain: 0.34, storm: 0, windMag: 16, minDur: 45, maxDur: 80, label: "Drizzle" },
  rain: { cloud: 0.94, rain: 0.72, storm: 0.12, windMag: 52, minDur: 40, maxDur: 75, label: "Rain" },
  storm: { cloud: 1.0, rain: 1.0, storm: 1.0, windMag: 108, minDur: 35, maxDur: 60, label: "Storm" },
};

const WEATHER_MODE_ORDER: readonly WeatherMode[] = ["auto", "clear", "cloudy", "drizzle", "rain", "storm"];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export interface WeatherState {
  mode: WeatherMode;
  active: WeatherKind;
  label: string;
  cloudCover: number; // 0..1 overcast factor
  rainIntensity: number; // 0..1 raindrop density & audio
  stormIntensity: number; // 0..1 thunder & wind gusts
  lightningFlash: number; // 0..1 momentary lightning sky boost
  dayMistFactor: number; // 0..1 daytime blue-white fog amount (ONLY on cloudy/rainy days)
}

/**
 * 3D Cozy Weather System:
 * - 5 weather types (Clear, Cloudy/Misty, Drizzle, Steady Rain, Thunder Storm) with smooth transitions
 * - 1-draw-call 3D falling pixel rain streaks + 1-draw-call 3D ground puddle splash ripples
 * - 10 world-anchored 3D drifting volumetric mist clouds (blue-white on cloudy/rainy days, indigo-silver at night)
 * - Occasional storm lightning flashes with delayed thunder callback
 */
export function createWeatherSystem(
  scene: Scene,
  options: { onThunder?: (intensity: number) => void } = {}
) {
  const slope = Math.SQRT1_2;

  // --- 1. True 3D World-Space Volumetric Rain Particle Batch (1 draw call) ---
  const MAX_DROPS = 240;
  const rainTex = new DynamicTexture("RainDropTex", { width: 8, height: 32 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  {
    rainTex.hasAlpha = true;
    const g = rainTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 8, 32);
    const grad = g.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0, "rgba(210,235,255,0)");
    grad.addColorStop(0.25, "rgba(215,238,255,0.45)");
    grad.addColorStop(0.82, "rgba(235,248,255,0.92)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(3, 1, 2, 30);
    rainTex.update(true);
  }
  const rainMat = new StandardMaterial("RainBatchMat", scene);
  rainMat.diffuseTexture = rainTex;
  rainMat.diffuseTexture.hasAlpha = true;
  rainMat.useAlphaFromDiffuseTexture = true;
  rainMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  rainMat.emissiveColor = new Color3(0.84, 0.93, 1.0);
  rainMat.disableLighting = true;
  rainMat.disableDepthWrite = true;
  rainMat.backFaceCulling = false;

  const rainPos = new Float32Array(MAX_DROPS * 12);
  const rainNrm = new Float32Array(MAX_DROPS * 12);
  const rainUv = new Float32Array(MAX_DROPS * 8);
  const rainIdx = new Uint16Array(MAX_DROPS * 6);
  for (let i = 0; i < MAX_DROPS; i++) {
    const ui = i * 8;
    rainUv[ui] = 0; rainUv[ui + 1] = 0;
    rainUv[ui + 2] = 1; rainUv[ui + 3] = 0;
    rainUv[ui + 4] = 1; rainUv[ui + 5] = 1;
    rainUv[ui + 6] = 0; rainUv[ui + 7] = 1;
    const ii = i * 6, vb = i * 4;
    rainIdx[ii] = vb; rainIdx[ii + 1] = vb + 1; rainIdx[ii + 2] = vb + 2;
    rainIdx[ii + 3] = vb; rainIdx[ii + 4] = vb + 2; rainIdx[ii + 5] = vb + 3;
    for (let v = 0; v < 4; v++) rainNrm[i * 12 + v * 3 + 1] = 1;
  }
  const rainMesh = new Mesh("RainBatch", scene);
  {
    const vd = new VertexData();
    vd.positions = rainPos;
    vd.normals = rainNrm;
    vd.uvs = rainUv;
    vd.indices = rainIdx;
    vd.applyToMesh(rainMesh, true);
  }
  rainMesh.material = rainMat;
  rainMesh.isPickable = false;
  rainMesh.receiveShadows = false;
  rainMesh.alwaysSelectAsActiveMesh = true;
  // Ensure subMesh always owns a valid BoundingInfo even when indexCount < totalIndices (IsGlobal === false)
  const tmpMin = new Vector3();
  const tmpMax = new Vector3();
  const rainBounds = new BoundingInfo(new Vector3(-400, 0, -400), new Vector3(1200, 300, 1200));
  rainMesh.setBoundingInfo(rainBounds);
  rainMesh.subMeshes[0].setBoundingInfo(rainBounds);
  rainMesh.subMeshes[0].indexCount = 0;
  rainMesh.setEnabled(false);

  interface RainDrop {
    x: number; // true 3D world X
    y: number; // true 3D world height above ground (0..280)
    z: number; // true 3D world Z
    speed: number;
    len: number;
    width: number;
    driftSeed: number;
  }
  const drops: RainDrop[] = Array.from({ length: MAX_DROPS }, () => ({
    x: 640 + (Math.random() - 0.5) * 920,
    y: Math.random() * 270,
    z: 380 + (Math.random() - 0.5) * 1080,
    speed: 245 + Math.random() * 145,
    len: 14 + Math.random() * 15,
    width: 1.8 + Math.random() * 1.0,
    driftSeed: Math.random() * Math.PI * 2,
  }));
  let dropsInitialized = false;

  // --- 2. Procedural 3D Ground Puddle Splash Ripples (1 draw call, spawned by actual 3D drop impacts) ---
  const MAX_SPLASHES = 82;
  const splashTex = new DynamicTexture("RainSplashTex", { width: 32, height: 32 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  {
    splashTex.hasAlpha = true;
    const g = splashTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 32, 32);
    g.strokeStyle = "rgba(220,242,255,0.88)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(16, 16, 11.5, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.45)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(16, 16, 6.5, 0, Math.PI * 2);
    g.stroke();
    splashTex.update(true);
  }
  const splashMat = new StandardMaterial("RainSplashMat", scene);
  splashMat.diffuseTexture = splashTex;
  splashMat.diffuseTexture.hasAlpha = true;
  splashMat.useAlphaFromDiffuseTexture = true;
  splashMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  splashMat.emissiveColor = new Color3(0.82, 0.92, 1.0);
  splashMat.disableLighting = true;
  splashMat.disableDepthWrite = true;
  splashMat.backFaceCulling = false;

  const splashPos = new Float32Array(MAX_SPLASHES * 12);
  const splashNrm = new Float32Array(MAX_SPLASHES * 12);
  const splashUv = new Float32Array(MAX_SPLASHES * 8);
  const splashIdx = new Uint16Array(MAX_SPLASHES * 6);
  for (let i = 0; i < MAX_SPLASHES; i++) {
    const ui = i * 8;
    splashUv[ui] = 0; splashUv[ui + 1] = 0;
    splashUv[ui + 2] = 1; splashUv[ui + 3] = 0;
    splashUv[ui + 4] = 1; splashUv[ui + 5] = 1;
    splashUv[ui + 6] = 0; splashUv[ui + 7] = 1;
    const ii = i * 6, vb = i * 4;
    splashIdx[ii] = vb; splashIdx[ii + 1] = vb + 1; splashIdx[ii + 2] = vb + 2;
    splashIdx[ii + 3] = vb; splashIdx[ii + 4] = vb + 2; splashIdx[ii + 5] = vb + 3;
    for (let v = 0; v < 4; v++) splashNrm[i * 12 + v * 3 + 1] = 1;
  }
  const splashMesh = new Mesh("RainSplashBatch", scene);
  {
    const vd = new VertexData();
    vd.positions = splashPos;
    vd.normals = splashNrm;
    vd.uvs = splashUv;
    vd.indices = splashIdx;
    vd.applyToMesh(splashMesh, true);
  }
  splashMesh.material = splashMat;
  splashMesh.isPickable = false;
  splashMesh.receiveShadows = false;
  splashMesh.alwaysSelectAsActiveMesh = true;
  const splashBounds = new BoundingInfo(new Vector3(-400, -4, -400), new Vector3(1200, 12, 1200));
  splashMesh.setBoundingInfo(splashBounds);
  splashMesh.subMeshes[0].setBoundingInfo(splashBounds);
  splashMesh.subMeshes[0].indexCount = 0;
  splashMesh.setEnabled(false);

  interface Splash {
    x: number;
    z: number;
    age: number;
    dur: number;
    maxR: number;
  }
  const splashes: Splash[] = [];
  let splashAccum = 0;

  // --- 3. True 3D World-Space Drifting Volumetric Mist Banks (10 soft depth-tested 3D layers) ---
  const mistTex = new DynamicTexture("MistCloudTex", { width: 128, height: 64 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    mistTex.hasAlpha = true;
    const g = mistTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 128, 64);
    const puffs = [
      [34, 34, 30, 0.42],
      [64, 30, 36, 0.55],
      [94, 35, 28, 0.42],
      [50, 40, 26, 0.35],
      [80, 38, 25, 0.35],
    ];
    for (const [px, py, r, a] of puffs) {
      const grad = g.createRadialGradient(px, py, r * 0.1, px, py, r);
      grad.addColorStop(0, `rgba(255,255,255,${a})`);
      grad.addColorStop(0.55, `rgba(255,255,255,${(a * 0.45).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
    mistTex.update(true);
  }
  const mistMat = new StandardMaterial("WorldMistMat", scene);
  mistMat.diffuseTexture = mistTex;
  mistMat.diffuseTexture.hasAlpha = true;
  mistMat.useAlphaFromDiffuseTexture = true;
  mistMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  mistMat.emissiveColor = new Color3(0.76, 0.87, 0.96);
  mistMat.disableLighting = true;
  mistMat.disableDepthWrite = true;
  mistMat.backFaceCulling = false;

  interface MistBank {
    mesh: Mesh;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    speedX: number;
    speedZ: number;
    phase: number;
    baseAlpha: number;
  }
  const mistBanks: MistBank[] = Array.from({ length: 10 }, (_, idx) => {
    const m = MeshBuilder.CreatePlane("WorldMist_" + idx, { width: 1, height: 1 }, scene);
    // Above tall pine tree canopies (y = 238..268) so drifting 3D mist covers trees cleanly and never renders under them
    m.rotation.x = Math.PI * 0.45;
    m.material = mistMat;
    m.isPickable = false;
    m.receiveShadows = false;
    m.setEnabled(false);
    return {
      mesh: m,
      x: 60 + Math.random() * 520,
      y: 238 + (idx % 4) * 8 + Math.random() * 6,
      z: (Math.random() - 0.5) * 900,
      w: 170 + Math.random() * 130,
      h: 72 + Math.random() * 52,
      speedX: -(8 + Math.random() * 14),
      speedZ: (Math.random() - 0.5) * 6,
      phase: Math.random() * Math.PI * 2,
      baseAlpha: 0.14 + Math.random() * 0.14,
    };
  });
  let mistInitialized = false;

  // --- Weather State Machine & Smooth Crossfading ---
  let mode: WeatherMode = "auto";
  let targetKind: WeatherKind = "clear";
  let nextAutoSwitchAt = 180 + Math.random() * 120; // Long clear sunny stretches; rain is an occasional cozy treat
  let cloudCover = 0;
  let rainIntensity = 0;
  let stormIntensity = 0;
  // Multi-directional 3D wind vector (cycles naturally between straight down, left, right, northward, southward & gusts)
  let windX = 0;
  let windZ = 0;
  let targetWindDirX = 0;
  let targetWindDirZ = 0;
  let targetWindScale = 0.15;
  let nextWindShiftAt = 12;

  const pickNewWindVector = (nowTime: number) => {
    const roll = Math.random();
    if (roll < 0.30) {
      // Nearly straight down vertical rain!
      targetWindDirX = (Math.random() - 0.5) * 0.25;
      targetWindDirZ = (Math.random() - 0.5) * 0.25;
      targetWindScale = 0.08 + Math.random() * 0.18;
    } else {
      // Full 360-degree 3D horizontal wind direction (left, right, forward/north, backward/south, or angled)
      const ang = Math.random() * Math.PI * 2;
      targetWindDirX = Math.cos(ang);
      targetWindDirZ = Math.sin(ang);
      targetWindScale = 0.45 + Math.random() * 0.55;
    }
    nextWindShiftAt = nowTime + 14 + Math.random() * 16;
  };
  pickNewWindVector(0);

  // Lightning & randomly delayed thunder queue (never dropped by rapid double strikes)
  let nextLightningAt = 6;
  let lightningFlash = 0;
  let lightningPulse2At = -1;
  const pendingThunders: { at: number; power: number }[] = [];

  const pickNextAutoWeather = (current: WeatherKind): WeatherKind => {
    const r = Math.random();
    if (current === "clear") {
      if (r < 0.78) return "cloudy";
      if (r < 0.93) return "drizzle";
      if (r < 0.98) return "rain";
      return "storm";
    }
    if (current === "cloudy") {
      if (r < 0.76) return "clear";
      if (r < 0.92) return "drizzle";
      if (r < 0.98) return "rain";
      return "storm";
    }
    if (current === "drizzle") {
      if (r < 0.40) return "clear";
      if (r < 0.72) return "cloudy";
      if (r < 0.92) return "rain";
      return "storm";
    }
    if (current === "rain") {
      if (r < 0.42) return "cloudy";
      if (r < 0.80) return "drizzle";
      return "storm";
    }
    // After a rare storm, wind gently back down into drizzle or cloudy clearing
    return r < 0.55 ? "drizzle" : "cloudy";
  };

  function setMode(next: WeatherMode, nowTime = 0) {
    mode = next;
    if (next === "auto") {
      nextAutoSwitchAt = nowTime + 150 + Math.random() * 110;
    } else {
      targetKind = next;
      pickNewWindVector(nowTime);
      if (next === "storm") {
        nextLightningAt = nowTime + 2.0 + Math.random() * 2.8;
      }
    }
  }

  function stepMode(nowTime = 0): WeatherMode {
    const idx = WEATHER_MODE_ORDER.indexOf(mode);
    const next = WEATHER_MODE_ORDER[(idx + 1) % WEATHER_MODE_ORDER.length];
    setMode(next, nowTime);
    return next;
  }

  function getButtonLabel(): string {
    const activeLbl = WEATHER_PROFILES[targetKind].label;
    return mode === "auto" ? `Weather: Auto (${activeLbl})` : `Weather: ${activeLbl}`;
  }

  let lastCamX = 640;
  let lastCamZ = 380;
  let desertFactor = 0;
  let snowFactor = 0;
  let undeadFactor = 0;

  function update(params: {
    dt: number;
    time: number;
    camX: number;
    camZ: number;
    heroX: number;
    heroZ: number;
    viewHalfW: number;
    viewHalfH: number;
    nightFactor: number;
    duskFactor: number;
    dawnFactor: number;
    fogScale: number; // 0 = Off, 0.55 = Low, 1.0 = Mid, 1.35 = High
    nearestFire: { x: number; z: number; range: number; embers: boolean } | null;
    brightFlash: { x: number; z: number; radius: number; strength: number } | null;
    biome?: string;
    lanternRadius?: number;
  }): WeatherState {
    const {
      dt,
      time,
      camX,
      camZ,
      heroX,
      heroZ,
      viewHalfW,
      viewHalfH,
      nightFactor,
      duskFactor,
      dawnFactor,
      fogScale,
      nearestFire,
      brightFlash,
      biome,
      lanternRadius = 0,
    } = params;

    const biomeBlend = 1 - Math.exp(-0.85 * Math.max(0, dt));
    desertFactor = lerp(desertFactor, biome === "desert" ? 1 : 0, biomeBlend);
    snowFactor = lerp(snowFactor, biome === "snow" ? 1 : 0, biomeBlend);
    undeadFactor = lerp(undeadFactor, biome === "undead" ? 1 : 0, biomeBlend);

    if (mode === "auto" && time >= nextAutoSwitchAt) {
      targetKind = pickNextAutoWeather(targetKind);
      const prof = WEATHER_PROFILES[targetKind];
      nextAutoSwitchAt = time + prof.minDur + Math.random() * (prof.maxDur - prof.minDur);
      if (targetKind === "storm") {
        nextLightningAt = time + 3.5 + Math.random() * 4.5;
      }
    }

    const prof = WEATHER_PROFILES[targetKind];
    // Smooth cozy crossfade (~6–10s for manual switches, ~14s for organic auto transitions)
    const rate = mode === "auto" ? 0.14 : 0.45;
    const blend = 1 - Math.exp(-rate * Math.max(0, dt));
    cloudCover = lerp(cloudCover, prof.cloud, blend);
    rainIntensity = lerp(rainIntensity, prof.rain, blend);
    stormIntensity = lerp(stormIntensity, prof.storm, blend);

    // Dynamic multi-directional 3D wind vector with natural gusts (straight down, left, right, north, south)
    if (time >= nextWindShiftAt) {
      pickNewWindVector(time);
    }
    const gustWave = 1 + (0.28 + stormIntensity * 0.42) * Math.sin(time * 0.47 + Math.sin(time * 0.19) * 1.4);
    const gustSwirl = stormIntensity * 0.35 * Math.sin(time * 0.31);
    const desiredWindMag = prof.windMag * targetWindScale * gustWave;
    const desiredWx = (targetWindDirX * Math.cos(gustSwirl) - targetWindDirZ * Math.sin(gustSwirl)) * desiredWindMag;
    const desiredWz = (targetWindDirX * Math.sin(gustSwirl) + targetWindDirZ * Math.cos(gustSwirl)) * desiredWindMag;
    const windBlend = 1 - Math.exp(-0.65 * Math.max(0, dt));
    windX = lerp(windX, desiredWx, windBlend);
    windZ = lerp(windZ, desiredWz, windBlend);

    // Storm lightning + randomly delayed stereo thunder (0.65s–3.6s speed-of-sound delay)
    if (dt > 0) {
      lightningFlash = Math.max(0, lightningFlash - dt * 3.8);
      if (lightningPulse2At > 0 && time >= lightningPulse2At) {
        lightningPulse2At = -1;
        lightningFlash = Math.max(lightningFlash, 0.72 + Math.random() * 0.25);
      }
      for (let i = pendingThunders.length - 1; i >= 0; i--) {
        if (time >= pendingThunders[i].at) {
          const item = pendingThunders.splice(i, 1)[0];
          options.onThunder?.(item.power);
        }
      }
      if (stormIntensity > 0.32 && desertFactor < 0.5 && time >= nextLightningAt) {
        const power = 0.42 + Math.random() * 0.58;
        lightningFlash = 0.55 + power * 0.45;
        if (Math.random() < 0.55) {
          lightningPulse2At = time + 0.11 + Math.random() * 0.09;
        }
        // Random speed-of-sound delay: nearby bright bolts thunder in 0.65–1.5s; distant flashes rumble 1.8–3.6s later
        const delay = 0.65 + (1 - power) * 1.9 + Math.random() * 1.05;
        pendingThunders.push({ at: time + delay, power });
        nextLightningAt = time + (7.5 + Math.random() * 13.5) / Math.max(0.5, stormIntensity);
      }
    }

    // --- Update 3D World Fog Uniforms (Night Indigo Fog + Soft Dusk/Dawn Twilight + 10-15% Rainy Day Mist) ---
    const dayFactor = Math.max(0, 1 - nightFactor * 1.15);
    const dayMistFactor = dayFactor * cloudCover; // Blue-white fog ONLY on rainy/cloudy days!
    // Deep night fog ramps cleanly only in true Night (nightFactor > 0.66); Dusk & Dawn get 66%-reduced soft twilight fog!
    const deepNightK = Math.max(0, Math.min(1, (nightFactor - 0.66) / 0.30));
    const deepNight = deepNightK * deepNightK * (3 - 2 * deepNightK);
    const duskDawnFog = Math.max(duskFactor * 0.21, dawnFactor * 0.24);
    const nightFogBase = Math.max(deepNight * 0.88, duskDawnFog);

    // Color blends smoothly:
    // - Rainy/Cloudy Day -> cozy blue-white atmospheric mist (0.76, 0.86, 0.96)
    // - Dusk -> warm dark violet-amber twilight (0.15, 0.08, 0.13)
    // - Dawn -> cool misty blue-slate (0.20, 0.28, 0.44)
    // - Night -> deep moonlit indigo-navy (0.03, 0.045, 0.105), lifted slightly misty slate when raining
    let fr = 0.03 + rainIntensity * 0.035;
    let fg = 0.045 + rainIntensity * 0.05;
    let fb = 0.105 + rainIntensity * 0.08;
    if (duskFactor > 0.01) {
      fr = lerp(fr, 0.15 + cloudCover * 0.12, duskFactor);
      fg = lerp(fg, 0.08 + cloudCover * 0.10, duskFactor);
      fb = lerp(fb, 0.13 + cloudCover * 0.14, duskFactor);
    }
    if (dawnFactor > 0.01) {
      fr = lerp(fr, 0.20 + cloudCover * 0.22, dawnFactor);
      fg = lerp(fg, 0.28 + cloudCover * 0.24, dawnFactor);
      fb = lerp(fb, 0.44 + cloudCover * 0.24, dawnFactor);
    }
    if (dayMistFactor > 0.01) {
      const stormMute = 1 - stormIntensity * 0.14;
      const mr = 0.76 * stormMute;
      const mg = 0.86 * stormMute;
      const mb = 0.96 * stormMute;
      const w = Math.min(1, dayMistFactor * 1.35);
      fr = lerp(fr, mr, w);
      fg = lerp(fg, mg, w);
      fb = lerp(fb, mb, w);
    }
    if (desertFactor > 0.02) {
      fr = lerp(fr, lerp(0.9, 0.24, nightFactor), desertFactor * 0.72);
      fg = lerp(fg, lerp(0.74, 0.16, nightFactor), desertFactor * 0.72);
      fb = lerp(fb, lerp(0.48, 0.11, nightFactor), desertFactor * 0.72);
    }
    if (snowFactor > 0.02) {
      fr = lerp(fr, lerp(0.84, 0.16, nightFactor), snowFactor * 0.65);
      fg = lerp(fg, lerp(0.91, 0.22, nightFactor), snowFactor * 0.65);
      fb = lerp(fb, lerp(0.98, 0.34, nightFactor), snowFactor * 0.65);
    }
    if (undeadFactor > 0.02) {
      const cryptPulse = 0.5 + 0.5 * Math.sin(time * 0.55);
      const ur = lerp(0.18, 0.26, cryptPulse) * lerp(1.0, 0.45, nightFactor);
      const ug = lerp(0.32, 0.22, cryptPulse) * lerp(1.0, 0.45, nightFactor);
      const ub = lerp(0.28, 0.36, cryptPulse) * lerp(1.0, 0.52, nightFactor);
      fr = lerp(fr, ur, undeadFactor * 0.84);
      fg = lerp(fg, ug, undeadFactor * 0.84);
      fb = lerp(fb, ub, undeadFactor * 0.84);
    }
    if (lightningFlash > 0.05) {
      fr = lerp(fr, 0.78, lightningFlash * 0.45);
      fg = lerp(fg, 0.88, lightningFlash * 0.45);
      fb = lerp(fb, 1.0, lightningFlash * 0.45);
    }

    const baseFogRad = Math.min(viewHalfW, viewHalfH) * (1.28 - deepNight * 0.34 - undeadFactor * 0.24);
    const lanternClearRad = lanternRadius > 0 ? lanternRadius * 1.95 : 0;
    worldFogState.focusX = heroX;
    worldFogState.focusZ = heroZ;
    worldFogState.radius = Math.max(135, baseFogRad, lanternClearRad);
    const undeadFogFloor = undeadFactor * 0.42;
    const snowFogFloor = snowFactor * (0.14 + cloudCover * 0.14);
    const effFogBase = Math.max(nightFogBase, undeadFogFloor, snowFogFloor);
    worldFogState.strength = fogScale <= 0 ? 0 : Math.min(0.92, effFogBase * fogScale);
    // Heavy rain/cloudy daytime mist strictly capped; keep Clear sunny Desert/Snow crisp (avoids full-screen fog shader cost)
    const baseDayMist = dayMistFactor * (0.06 + rainIntensity * 0.045);
    const biomeDayMist = undeadFactor * 0.075;
    worldFogState.dayMist = fogScale <= 0 ? 0 : Math.min(0.12, Math.max(baseDayMist, biomeDayMist) * Math.min(1.15, fogScale));
    worldFogState.r = fr;
    worldFogState.g = fg;
    worldFogState.b = fb;
    worldFogState.heightFalloff = undeadFactor > 0.25 ? 0.0045 : 0.00025;
    worldFogState.time = time;
    worldFogState.driftAmp = 0.22 + cloudCover * 0.28 + undeadFactor * 0.22;

    if (nearestFire) {
      worldFogState.fireX = nearestFire.x;
      worldFogState.fireZ = nearestFire.z;
      worldFogState.fireRadius = nearestFire.embers ? 145 : 220;
      worldFogState.fireStrength = 0.94;
    } else {
      worldFogState.fireStrength = 0;
    }

    if (brightFlash && brightFlash.strength > 0.02) {
      worldFogState.flashX = brightFlash.x;
      worldFogState.flashZ = brightFlash.z;
      worldFogState.flashRadius = brightFlash.radius;
      worldFogState.flashStrength = brightFlash.strength;
    } else {
      worldFogState.flashStrength = 0;
    }

    // --- Update 3D Drifting World-Space Mist Banks (above canopies normally; low ground-hugging fog in Undead) ---
    const dayMistCap = dayMistFactor * (0.045 + rainIntensity * 0.025);
    const nightMistCap = deepNight * 0.26;
    const undeadMistCap = undeadFactor * 0.34;
    const snowMistCap = snowFactor * cloudCover * 0.12;
    const desertMistCap = desertFactor * stormIntensity * 0.10;
    const wantMistStrength =
      fogScale <= 0
        ? 0
        : Math.max(dayMistCap, nightMistCap, undeadMistCap, snowMistCap, desertMistCap) * Math.min(1.15, fogScale);
    const zSpan = (viewHalfH + 160) / slope;
    const xSpan = viewHalfW + 150;
    const camTeleported =
      Math.abs(camX - lastCamX) > xSpan * 1.8 || Math.abs(camZ - lastCamZ) > zSpan * 1.8;
    if (camTeleported) {
      mistInitialized = false;
      dropsInitialized = false;
      splashes.length = 0;
    }
    if (!mistInitialized) {
      mistInitialized = true;
      for (const b of mistBanks) {
        b.x = camX + (Math.random() - 0.5) * xSpan * 2;
        b.z = camZ + (Math.random() - 0.5) * zSpan * 2;
      }
    }
    if (wantMistStrength > 0.015) {
      let mistR = lerp(0.28, 0.80, dayMistFactor);
      let mistG = lerp(0.36, 0.90, dayMistFactor);
      let mistB = lerp(0.56, 0.98, dayMistFactor);
      if (desertFactor > 0.02) {
        mistR = lerp(mistR, 0.92, desertFactor * 0.85);
        mistG = lerp(mistG, 0.74, desertFactor * 0.85);
        mistB = lerp(mistB, 0.44, desertFactor * 0.85);
      }
      if (snowFactor > 0.02) {
        mistR = lerp(mistR, 0.86, snowFactor * 0.75);
        mistG = lerp(mistG, 0.93, snowFactor * 0.75);
        mistB = lerp(mistB, 1.0, snowFactor * 0.75);
      }
      if (undeadFactor > 0.02) {
        const cryptShift = 0.5 + 0.5 * Math.sin(time * 0.45);
        mistR = lerp(mistR, lerp(0.28, 0.42, cryptShift), undeadFactor * 0.9);
        mistG = lerp(mistG, lerp(0.54, 0.38, cryptShift), undeadFactor * 0.9);
        mistB = lerp(mistB, lerp(0.44, 0.58, cryptShift), undeadFactor * 0.9);
      }
      mistMat.emissiveColor.set(
        Math.min(1, mistR + lightningFlash * 0.35),
        Math.min(1, mistG + lightningFlash * 0.35),
        Math.min(1, mistB + lightningFlash * 0.35)
      );
      const maxVis = Math.max(lerp(0.26, 0.045, dayMistFactor), undeadFactor * 0.32, snowFactor * 0.14);
      const heroClearSpan = Math.max(110, lanternRadius > 0 ? lanternRadius * 1.85 : 110);
      const activeBankLimit = undeadFactor > 0.35 && nightFactor < 0.35 && cloudCover < 0.2 ? 5 : mistBanks.length;
      for (let bi = 0; bi < mistBanks.length; bi++) {
        const b = mistBanks[bi];
        if (bi >= activeBankLimit) {
          if (b.mesh.isEnabled()) b.mesh.setEnabled(false);
          continue;
        }
        if (!b.mesh.isEnabled()) b.mesh.setEnabled(true);
        b.x += (b.speedX * 0.4 + windX * 0.25) * dt;
        b.z += (b.speedZ * 0.4 + windZ * 0.25) * dt;
        if (b.x < camX - xSpan) b.x += xSpan * 2;
        else if (b.x > camX + xSpan) b.x -= xSpan * 2;
        if (b.z < camZ - zSpan) b.z += zSpan * 2;
        else if (b.z > camZ + zSpan) b.z -= zSpan * 2;
        const lowCryptY = lerp(b.y, 12 + (b.phase % 14), undeadFactor);
        b.mesh.position.set(b.x, lowCryptY + Math.sin(time * 0.6 + b.phase) * 2.5, b.z);
        b.mesh.scaling.set(b.w, b.h, 1);
        const dHero = Math.hypot(b.x - heroX, (b.z - heroZ) * slope);
        const minHeroVis = lanternRadius > 0 ? 0.06 : 0.25;
        let clearMult = Math.min(1, Math.max(minHeroVis, (dHero - (lanternRadius > 0 ? 52 : 36)) / heroClearSpan));
        if (nearestFire) {
          const dFire = Math.hypot(b.x - nearestFire.x, (b.z - nearestFire.z) * slope);
          clearMult *= Math.min(1, Math.max(0.14, (dFire - 30) / 145));
        }
        const breath = 0.82 + 0.18 * Math.sin(time * 0.8 + b.phase);
        b.mesh.visibility = Math.min(maxVis, b.baseAlpha * wantMistStrength * clearMult * breath);
      }
    } else {
      for (const b of mistBanks) {
        if (b.mesh.isEnabled()) b.mesh.setEnabled(false);
      }
    }

    // --- Update True 3D World-Space Volumetric Weather Particles (Rain / Snowflakes / Desert Sand-Dust) ---
    lastCamX = camX;
    lastCamZ = camZ;

    const isSnowMode = snowFactor >= 0.45;
    const isDesertMode = desertFactor >= 0.45;
    const effParticleIntensity = isSnowMode
      ? Math.max(0.18, rainIntensity * 1.05 + cloudCover * 0.25)
      : isDesertMode
        ? Math.max(0.10, 0.10 + stormIntensity * 0.45 + cloudCover * 0.14)
        : rainIntensity;

    const activeDrops =
      effParticleIntensity > 0.015
        ? Math.min(MAX_DROPS, Math.max(20, Math.round(effParticleIntensity * MAX_DROPS)))
        : 0;
    if (activeDrops > 0) {
      if (!rainMesh.isEnabled()) rainMesh.setEnabled(true);
      const wrapX = viewHalfW + 105;
      const wrapZ = (viewHalfH + 140) / slope;
      if (!dropsInitialized) {
        dropsInitialized = true;
        for (const d of drops) {
          d.x = camX + (Math.random() - 0.5) * wrapX * 2;
          d.z = camZ + (Math.random() - 0.5) * wrapZ * 2;
          d.y = Math.random() * 270;
        }
      }
      if (isSnowMode) {
        const sLit = lerp(0.96, 0.72, nightFactor);
        rainMat.emissiveColor.set(sLit * 0.94, sLit * 0.98, Math.min(1, sLit * 1.04));
        rainMat.alpha = Math.min(0.86, 0.48 + effParticleIntensity * 0.36);
      } else if (isDesertMode) {
        const dLit = lerp(0.94, 0.52, nightFactor);
        rainMat.emissiveColor.set(dLit, dLit * 0.80, dLit * 0.48);
        rainMat.alpha = Math.min(0.56, 0.26 + effParticleIntensity * 0.28);
      } else {
        const rCol = lerp(0.86, 0.58, nightFactor) + lightningFlash * 0.35;
        const gCol = lerp(0.94, 0.70, nightFactor) + lightningFlash * 0.32;
        const bCol = lerp(1.0, 0.88, nightFactor) + lightningFlash * 0.18;
        rainMat.emissiveColor.set(Math.min(1, rCol), Math.min(1, gCol), Math.min(1, bCol));
        rainMat.alpha = Math.min(0.82, 0.38 + rainIntensity * 0.42);
      }

      const speedMult = isSnowMode
        ? 0.28 + effParticleIntensity * 0.14
        : isDesertMode
          ? 0.16 + stormIntensity * 0.12
          : 0.82 + rainIntensity * 0.42 + stormIntensity * 0.28;
      let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

      for (let i = 0; i < activeDrops; i++) {
        const d = drops[i];
        const turb = isSnowMode ? 22 + stormIntensity * 18 : isDesertMode ? 18 + stormIntensity * 24 : 8 + stormIntensity * 14;
        const baseWindX = isDesertMode ? (Math.abs(windX) < 34 ? 52 : windX * 1.45) : windX;
        const vx = baseWindX + Math.sin(time * (isSnowMode ? 1.5 : 2.1) + d.driftSeed) * turb;
        const vy = d.speed * speedMult;
        const vz = windZ + Math.cos(time * 1.8 + d.driftSeed * 1.3) * turb;

        d.x += vx * dt;
        d.y -= vy * dt;
        d.z += vz * dt;

        if (d.y <= 0) {
          if (
            !isSnowMode &&
            !isDesertMode &&
            dt > 0 &&
            splashes.length < MAX_SPLASHES &&
            Math.abs(d.x - camX) <= viewHalfW + 25 &&
            Math.abs(d.z - camZ) <= (viewHalfH + 35) / slope &&
            Math.random() < 0.42 + rainIntensity * 0.38
          ) {
            splashes.push({
              x: d.x,
              z: d.z,
              age: 0,
              dur: 0.22 + Math.random() * 0.15,
              maxR: 3.4 + Math.random() * 3.8,
            });
          }
          d.y = isDesertMode ? 75 + Math.random() * 95 : 225 + Math.random() * 80;
          d.x = camX + (Math.random() - 0.5) * wrapX * 2;
          d.z = camZ + (Math.random() - 0.5) * wrapZ * 2;
        }

        if (d.x < camX - wrapX) d.x += wrapX * 2;
        else if (d.x > camX + wrapX) d.x -= wrapX * 2;
        if (d.z < camZ - wrapZ) d.z += wrapZ * 2;
        else if (d.z > camZ + wrapZ) d.z -= wrapZ * 2;

        const vMag = Math.hypot(vx, vy, vz) || 1;
        const dx = vx / vMag;
        const dy = -vy / vMag;
        const dz = vz / vMag;
        const sxRaw = (dy + dz) * slope;
        const syRaw = -dx * slope;
        const szRaw = -dx * slope;
        const sMag = Math.hypot(sxRaw, syRaw, szRaw) || 1;
        const hw = (isSnowMode ? d.width * 1.55 : isDesertMode ? d.width * 1.1 : d.width) * 0.5;
        const sx = (sxRaw / sMag) * hw;
        const sy = (syRaw / sMag) * hw;
        const sz = (szRaw / sMag) * hw;

        const len = isSnowMode
          ? Math.max(3.2, d.len * 0.24)
          : isDesertMode
            ? Math.max(6.5, d.len * 0.55)
            : d.len * (0.85 + rainIntensity * 0.35);
        const bx = d.x;
        const by = d.y;
        const bz = d.z;
        const tx = bx - dx * len;
        const ty = by - dy * len;
        const tz = bz - dz * len;

        const pi = i * 12;
        rainPos[pi] = bx - sx; rainPos[pi + 1] = by - sy; rainPos[pi + 2] = bz - sz;
        rainPos[pi + 3] = bx + sx; rainPos[pi + 4] = by + sy; rainPos[pi + 5] = bz + sz;
        rainPos[pi + 6] = tx + sx; rainPos[pi + 7] = ty + sy; rainPos[pi + 8] = tz + sz;
        rainPos[pi + 9] = tx - sx; rainPos[pi + 10] = ty - sy; rainPos[pi + 11] = tz - sz;

        if (bx < minX) minX = bx; if (bx > maxX) maxX = bx;
        if (tx < minX) minX = tx; if (tx > maxX) maxX = tx;
        if (by < minY) minY = by; if (ty > maxY) maxY = ty;
        if (bz < minZ) minZ = bz; if (bz > maxZ) maxZ = bz;
        if (tz < minZ) minZ = tz; if (tz > maxZ) maxZ = tz;
      }
      const rVb = rainMesh.getVertexBuffer(VertexBuffer.PositionKind);
      if (rVb) rVb.updateDirectly(rainPos.subarray(0, activeDrops * 12), 0);
      else rainMesh.updateVerticesData(VertexBuffer.PositionKind, rainPos, false, false);
      rainMesh.subMeshes[0].verticesCount = activeDrops * 4;
      rainMesh.subMeshes[0].indexCount = activeDrops * 6;
      rainBounds.reConstruct(
        tmpMin.set(minX - 4, minY - 2, minZ - 4),
        tmpMax.set(maxX + 4, maxY + 2, maxZ + 4),
        rainMesh.getWorldMatrix()
      );
    } else if (rainMesh.isEnabled()) {
      rainMesh.subMeshes[0].indexCount = 0;
      rainMesh.setEnabled(false);
    }

    // --- Update 3D Ground Puddle Splash Ripples (1 draw call) ---
    for (let i = splashes.length - 1; i >= 0; i--) {
      splashes[i].age += dt;
      if (splashes[i].age >= splashes[i].dur) splashes.splice(i, 1);
    }
    if (splashes.length > 0) {
      if (!splashMesh.isEnabled()) splashMesh.setEnabled(true);
      const sCol = lerp(0.84, 0.55, nightFactor) + lightningFlash * 0.3;
      splashMat.emissiveColor.set(Math.min(1, sCol), Math.min(1, sCol + 0.08), Math.min(1, sCol + 0.16));
      splashMat.alpha = Math.min(0.62, 0.26 + rainIntensity * 0.32);
      for (let i = 0; i < splashes.length; i++) {
        const sp = splashes[i];
        const k = Math.min(1, sp.age / sp.dur);
        const r = sp.maxR * (0.28 + k * 0.72) * (1 - Math.max(0, k - 0.7) * 0.5);
        const y = 0.35;
        const pi = i * 12;
        splashPos[pi] = sp.x - r; splashPos[pi + 1] = y; splashPos[pi + 2] = sp.z - r;
        splashPos[pi + 3] = sp.x + r; splashPos[pi + 4] = y; splashPos[pi + 5] = sp.z - r;
        splashPos[pi + 6] = sp.x + r; splashPos[pi + 7] = y; splashPos[pi + 8] = sp.z + r;
        splashPos[pi + 9] = sp.x - r; splashPos[pi + 10] = y; splashPos[pi + 11] = sp.z + r;
      }
      splashMesh.updateVerticesData(VertexBuffer.PositionKind, splashPos, false, false);
      splashMesh.subMeshes[0].verticesCount = splashes.length * 4;
      splashMesh.subMeshes[0].indexCount = splashes.length * 6;
      splashBounds.reConstruct(
        tmpMin.set(camX - viewHalfW - 40, 0, camZ - (viewHalfH + 60) / slope),
        tmpMax.set(camX + viewHalfW + 40, 2, camZ + (viewHalfH + 60) / slope),
        splashMesh.getWorldMatrix()
      );
    } else if (splashMesh.isEnabled()) {
      splashMesh.subMeshes[0].indexCount = 0;
      splashMesh.setEnabled(false);
    }

    return {
      mode,
      active: targetKind,
      label: WEATHER_PROFILES[targetKind].label,
      cloudCover,
      rainIntensity,
      stormIntensity,
      lightningFlash,
      dayMistFactor,
    };
  }

  function rebaseZ(deltaZ: number): void {
    lastCamZ += deltaZ;
    worldFogState.focusZ += deltaZ;
    worldFogState.fireZ += deltaZ;
    worldFogState.flashZ += deltaZ;
    for (let i = 0; i < drops.length; i++) drops[i].z += deltaZ;
    for (let i = 0; i < splashes.length; i++) splashes[i].z += deltaZ;
    for (let i = 0; i < mistBanks.length; i++) {
      mistBanks[i].z += deltaZ;
      mistBanks[i].mesh.position.z += deltaZ;
    }
  }

  return { update, setMode, stepMode, getButtonLabel, rebaseZ };
}
