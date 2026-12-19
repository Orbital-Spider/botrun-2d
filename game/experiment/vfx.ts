import { Engine } from "@babylonjs/core/Engines/engine";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { sfx } from "./audio";
import type { getWeaponAbility } from "./equipment";
import type { Actor, NpcSpecialCast, RunState } from "./state";
import { V, camera, height, isProceduralStreamerBusy, scene } from "./world";

const sharedRingMatCache = new Map<string, StandardMaterial>();

export function getSharedGroundRingMat(hex: string): StandardMaterial {
  let mat = sharedRingMatCache.get(hex);
  if (!mat) {
    const tex = new DynamicTexture("RingTex_" + hex, { width: 32, height: 32 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
    tex.hasAlpha = true;
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 32, 32);
    ctx.strokeStyle = hex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(16, 16, 13, 0, Math.PI * 2);
    ctx.stroke();
    tex.update(true);
    mat = new StandardMaterial("RingMat_" + hex, scene);
    mat.diffuseTexture = tex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = tex;
    mat.emissiveColor = Color3.FromHexString(hex);
    mat.disableLighting = true;
    mat.disableDepthWrite = true;
    mat.backFaceCulling = false;
    sharedRingMatCache.set(hex, mat);
  }
  return mat;
}

export function makeGroundRing(name: string, hex: string, radius: number): Mesh {
  const disc = MeshBuilder.CreateDisc(name, { radius, tessellation: 24 }, scene);
  disc.rotation.x = Math.PI / 2;
  disc.material = getSharedGroundRingMat(hex);
  disc.isPickable = false;
  disc.isVisible = false;
  return disc;
}

function makeStarburstTexture(name: string): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 32, height: 32 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 32, 32);
  ctx.strokeStyle = "#f7b529";
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(16 + Math.cos(a) * 15, 16 + Math.sin(a) * 15);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fff06b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(16, 3);
  ctx.lineTo(16, 29);
  ctx.moveTo(3, 16);
  ctx.lineTo(29, 16);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(16, 16, 5.5, 0, Math.PI * 2);
  ctx.fill();
  tex.update(true);
  return tex;
}

function makeDivinePillarTexture(name: string, innerCore: boolean): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 64, height: 256 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  g.clearRect(0, 0, 64, 256);
  const rays = innerCore ? 6 : 10;
  for (let i = 0; i < rays; i++) {
    const rx = (i / rays) * 64;
    const rw = innerCore ? 9 : 7;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, "rgba(255,220,90,0)");
    grad.addColorStop(0.18, innerCore ? "rgba(255,244,185,0.22)" : "rgba(255,205,70,0.16)");
    grad.addColorStop(0.62, innerCore ? "rgba(255,252,225,0.72)" : "rgba(255,224,105,0.52)");
    grad.addColorStop(0.9, innerCore ? "rgba(255,255,255,0.98)" : "rgba(255,242,155,0.88)");
    grad.addColorStop(1.0, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(rx, 0, rw, 256);
  }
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

function makeDivineBeamTexture(name: string): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 64, height: 256 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  g.clearRect(0, 0, 64, 256);

  // Horizontal golden-aura + soft warm-ivory inner core (~35% softer alpha to avoid additive whiteout)
  const hGrad = g.createLinearGradient(0, 0, 64, 0);
  hGrad.addColorStop(0.0, "rgba(255,205,70,0)");
  hGrad.addColorStop(0.18, "rgba(255,212,88,0.22)");
  hGrad.addColorStop(0.37, "rgba(255,232,145,0.50)");
  hGrad.addColorStop(0.5, "rgba(255,252,226,0.68)");
  hGrad.addColorStop(0.63, "rgba(255,232,145,0.50)");
  hGrad.addColorStop(0.82, "rgba(255,212,88,0.22)");
  hGrad.addColorStop(1.0, "rgba(255,205,70,0)");
  g.fillStyle = hGrad;
  g.fillRect(0, 0, 64, 256);

  // Subtle vertical light shafts inside the beam core
  g.fillStyle = "rgba(255,250,215,0.12)";
  g.fillRect(20, 0, 4, 256);
  g.fillRect(30, 0, 5, 256);
  g.fillRect(41, 0, 3, 256);

  // Smooth vertical feathering (zero hard top cutoff, warm base bloom meeting ground ring)
  g.globalCompositeOperation = "destination-in";
  const vGrad = g.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0.0, "rgba(255,255,255,0)");
  vGrad.addColorStop(0.32, "rgba(255,255,255,0.20)");
  vGrad.addColorStop(0.68, "rgba(255,255,255,0.74)");
  vGrad.addColorStop(0.9, "rgba(255,255,255,1.0)");
  vGrad.addColorStop(1.0, "rgba(255,255,255,0)");
  g.fillStyle = vGrad;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = "source-over";

  tex.update(true);
  return tex;
}

function makeVolumetricMat(name: string, tex: DynamicTexture, hex: string, cullBackFaces = false): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseTexture = tex;
  mat.diffuseTexture.hasAlpha = true;
  mat.useAlphaFromDiffuseTexture = true;
  mat.opacityTexture = tex;
  mat.alphaMode = Engine.ALPHA_ADD;
  mat.disableDepthWrite = true;
  mat.emissiveColor = Color3.FromHexString(hex);
  mat.disableLighting = true;
  mat.backFaceCulling = cullBackFaces;
  return mat;
}

export function createVfxSystem(state: RunState) {
  const viewport = document.querySelector("main")!;
  const smiteFlashEl = document.querySelector<HTMLElement>("#smite-flash")!;
  const graceFlashEl = document.querySelector<HTMLElement>("#grace-flash")!;
  const graceFeatherEl = document.querySelector<HTMLImageElement>("#grace-feather-fall")!;

  const gsAuraRing = makeGroundRing("GoldShotAura", "#ffe36e", 10);
  const steerRing = makeGroundRing("Steer ring", "#f7d45c", 14);
  const focusRing = makeGroundRing("Focus ring", "#ff5e4d", 18);
  const graceRedRing = makeGroundRing("GraceRedRing", "#ff2c2c", 18);

  // Slice 11: Zero-GC resident 3D Fishing Bobber, Bold Golden Bite '!' Alert, Curved Line Ribbon & Catch Haul Arc
  const bobberTex = new DynamicTexture("FishingBobberTex", { width: 24, height: 24 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  bobberTex.hasAlpha = true;
  {
    const g = bobberTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 24, 24);
    // Warm-umber selective rim + crisp semi-realistic cork-and-crimson float clearly readable on every biome water
    g.fillStyle = "#2e1b11";
    g.fillRect(11, 2, 2, 19);
    g.fillRect(7, 6, 10, 12);
    g.fillRect(8, 5, 8, 14);
    g.fillRect(6, 8, 12, 8);
    // Tiny brass swivel eye at reed tip
    g.fillStyle = "#e2ba5a";
    g.fillRect(11, 1, 2, 2);
    g.fillStyle = "#fff1b8";
    g.fillRect(11, 1, 1, 1);
    // Slender reed antenna stem
    g.fillStyle = "#9c7448";
    g.fillRect(11, 3, 2, 3);
    // Crimson-red upper dome with warm sunlit highlight
    g.fillStyle = "#cf4332";
    g.fillRect(7, 7, 10, 4);
    g.fillRect(8, 6, 8, 5);
    g.fillStyle = "#ff9882";
    g.fillRect(8, 7, 3, 2);
    g.fillStyle = "#ffd6c8";
    g.fillRect(9, 7, 1, 1);
    // Natural cork middle collar band
    g.fillStyle = "#c9a26b";
    g.fillRect(7, 11, 10, 2);
    g.fillStyle = "#e5c592";
    g.fillRect(8, 11, 4, 1);
    // Cream lower belly with wet waterline shadow
    g.fillStyle = "#efe5cc";
    g.fillRect(7, 13, 10, 3);
    g.fillRect(8, 16, 8, 2);
    g.fillStyle = "#9e957e";
    g.fillRect(8, 16, 8, 2);
    g.fillRect(9, 18, 6, 1);
    bobberTex.update(true);
  }
  const bobberMat = new StandardMaterial("FishingBobberMat", scene);
  bobberMat.diffuseTexture = bobberTex;
  bobberMat.diffuseTexture.hasAlpha = true;
  bobberMat.useAlphaFromDiffuseTexture = true;
  bobberMat.alphaCutOff = 0.35;
  bobberMat.emissiveColor = Color3.White();
  bobberMat.specularColor = Color3.Black();
  bobberMat.disableLighting = true;
  bobberMat.backFaceCulling = false;
  const bobberMesh = MeshBuilder.CreatePlane("FishingBobber", { width: 15, height: 15 }, scene);
  bobberMesh.scaling.y = Math.SQRT2;
  bobberMesh.material = bobberMat;
  bobberMesh.isPickable = false;
  bobberMesh.receiveShadows = false;
  bobberMesh.isVisible = false;

  const biteTex = new DynamicTexture("FishingBiteBangTex", { width: 32, height: 44 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  biteTex.hasAlpha = true;
  {
    const g = biteTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 32, 44);
    // Warm golden halo behind exclamation mark
    const halo = g.createRadialGradient(16, 22, 3, 16, 22, 16);
    halo.addColorStop(0, "rgba(255,224,92,0.55)");
    halo.addColorStop(0.65, "rgba(255,190,46,0.24)");
    halo.addColorStop(1, "rgba(255,180,30,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, 32, 44);
    // Bold dark-bronze selective outline
    g.fillStyle = "#3b1c04";
    g.fillRect(10, 3, 12, 23);
    g.fillRect(11, 2, 10, 25);
    g.fillRect(11, 29, 10, 11);
    g.fillRect(12, 28, 8, 13);
    // Vibrant yellow-gold body
    g.fillStyle = "#ffb81c";
    g.fillRect(12, 5, 8, 19);
    g.fillRect(13, 30, 6, 9);
    g.fillStyle = "#ffe44d";
    g.fillRect(12, 5, 7, 16);
    g.fillRect(13, 30, 5, 7);
    // Bright sunlit crown highlight
    g.fillStyle = "#fff9c4";
    g.fillRect(13, 6, 3, 12);
    g.fillRect(14, 31, 2, 3);
    biteTex.update(true);
  }
  const biteMat = new StandardMaterial("FishingBiteBangMat", scene);
  biteMat.diffuseTexture = biteTex;
  biteMat.diffuseTexture.hasAlpha = true;
  biteMat.useAlphaFromDiffuseTexture = true;
  biteMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  biteMat.alphaCutOff = 0;
  biteMat.emissiveColor = Color3.White();
  biteMat.specularColor = Color3.Black();
  biteMat.disableLighting = true;
  biteMat.disableDepthWrite = true;
  biteMat.backFaceCulling = false;
  const biteBangMesh = MeshBuilder.CreatePlane("FishingBiteBang", { width: 22, height: 30 }, scene);
  biteBangMesh.scaling.y = Math.SQRT2;
  biteBangMesh.material = biteMat;
  biteBangMesh.isPickable = false;
  biteBangMesh.receiveShadows = false;
  biteBangMesh.isVisible = false;

  const LINE_SEGS = 10;
  const linePos = new Float32Array((LINE_SEGS + 1) * 2 * 3);
  const lineIdx = new Uint16Array(LINE_SEGS * 6);
  for (let s = 0; s < LINE_SEGS; s++) {
    const v = s * 2;
    const ii = s * 6;
    lineIdx[ii] = v;
    lineIdx[ii + 1] = v + 1;
    lineIdx[ii + 2] = v + 2;
    lineIdx[ii + 3] = v + 1;
    lineIdx[ii + 4] = v + 3;
    lineIdx[ii + 5] = v + 2;
  }
  const fishLineMat = new StandardMaterial("FishingLineMat", scene);
  fishLineMat.diffuseColor = new Color3(0.92, 0.90, 0.84);
  fishLineMat.emissiveColor = new Color3(0.86, 0.84, 0.78);
  fishLineMat.alpha = 0.85;
  fishLineMat.specularColor = Color3.Black();
  fishLineMat.disableLighting = true;
  fishLineMat.backFaceCulling = false;
  const fishLineMesh = new Mesh("FishingLineRibbon", scene);
  {
    const vd = new VertexData();
    vd.positions = linePos;
    vd.indices = lineIdx;
    vd.applyToMesh(fishLineMesh, true);
  }
  fishLineMesh.material = fishLineMat;
  fishLineMesh.isPickable = false;
  fishLineMesh.receiveShadows = false;
  fishLineMesh.isVisible = false;

  const catchArcMat = new StandardMaterial("FishingCatchArcMat", scene);
  catchArcMat.emissiveColor = Color3.White();
  catchArcMat.specularColor = Color3.Black();
  catchArcMat.disableLighting = true;
  catchArcMat.backFaceCulling = false;
  catchArcMat.alphaCutOff = 0.3;
  const catchArcMesh = MeshBuilder.CreatePlane("FishingCatchArc", { width: 22, height: 22 }, scene);
  catchArcMesh.scaling.y = Math.SQRT2;
  catchArcMesh.material = catchArcMat;
  catchArcMesh.isPickable = false;
  catchArcMesh.receiveShadows = false;
  catchArcMesh.isVisible = false;
  let catchArcTex: Texture | null = null;
  let catchArcAnim: {
    born: number;
    dur: number;
    x0: number;
    z0: number;
    x1: number;
    z1: number;
  } | null = null;

  const bobberRing = makeGroundRing("FishingBobberRing", "#d6eef0", 12);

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

  // Fixed-size pre-allocated resident ParticleSystem pools: ZERO runtime `new ParticleSystem` VBO allocations
  // and ZERO mid-frame `ps.dispose(false)` (`gl.deleteBuffer`) stalls across all mob counts (1..150+) on older phones.
  const pendingParticleDispose: ParticleSystem[] = [];
  const burstPool: ParticleSystem[] = [];
  const splatterPool: ParticleSystem[] = [];
  const PARTICLE_POOL_CAP = 36;
  const PARTICLE_POOL_SIZE = 24;
  const PRIORITY_RESERVE = 4;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const bp = new ParticleSystem(`BurstPool_${i}`, PARTICLE_POOL_CAP, scene);
    bp.particleTexture = glint;
    bp.emitter = new V(0, 0, 0);
    bp.disposeOnStop = false;
    burstPool.push(bp);

    const sp = new ParticleSystem(`SplatterPool_${i}`, PARTICLE_POOL_CAP, scene);
    sp.particleTexture = dropTex;
    sp.emitter = new V(0, 0, 0);
    sp.disposeOnStop = false;
    splatterPool.push(sp);
  }
  let activeOneShotParticles = 0;
  let crowdVisibleMobs = 0;

  function setCrowdCount(visibleMobs: number) {
    crowdVisibleMobs = visibleMobs > 0 ? visibleMobs | 0 : 0;
  }

  function getCrowdCount(): number {
    return crowdVisibleMobs;
  }

  function getCrowdParticleScale(): number {
    if (crowdVisibleMobs <= 12) return 1.0;
    if (crowdVisibleMobs <= 32) return 0.62;
    if (crowdVisibleMobs <= 70) return 0.4;
    return 0.28;
  }

  function startOneShotParticles(ps: ParticleSystem, count: number, returnPool: ParticleSystem[]) {
    ps.reset();
    ps.updateSpeed = 1 / 60;
    ps.manualEmitCount = count;
    ps.targetStopDuration = 0.04;
    let ended = false;
    activeOneShotParticles++;
    ps.onAnimationEnd = () => {
      if (ended) return;
      ended = true;
      if (activeOneShotParticles > 0) activeOneShotParticles--;
      returnPool.push(ps);
    };
    ps.start();
  }

  function maxConcurrentFodderParticles(): number {
    if (isProceduralStreamerBusy()) return 5;
    if (crowdVisibleMobs <= 14) return 10;
    if (crowdVisibleMobs <= 35) return 7;
    return 5;
  }

  function acquirePooledParticles(pool: ParticleSystem[], priority = false): ParticleSystem | null {
    if (priority) {
      if (activeOneShotParticles >= 14) return null;
    } else if (activeOneShotParticles >= maxConcurrentFodderParticles()) {
      return null;
    }
    const minNeeded = priority ? 1 : PRIORITY_RESERVE + 1;
    if (pool.length < minNeeded) return null;
    return pool.pop() ?? null;
  }

  function flushDisposedParticles() {
    while (pendingParticleDispose.length) {
      pendingParticleDispose.pop()!.dispose(false);
    }
  }

  const starTex = makeStarburstTexture("GoldShotStar");
  interface FlashSlot {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    baseSize: number;
    maxScale: number;
    rotSpeed: number;
  }
  const activeFlashes: FlashSlot[] = [];
  const flashPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireFlash(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = flashPool.pop();
    if (recycled) {
      recycled.mesh.isVisible = true;
      return recycled;
    }
    const mesh = MeshBuilder.CreatePlane("GoldFlash", { size: 1 }, scene);
    const mat = new StandardMaterial("GoldFlashMat", scene);
    mat.diffuseTexture = starTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = starTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat };
  }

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
    flat = false,
    delay = 0
  ) {
    const { mesh, mat } = acquireFlash();
    mesh.position.set(x, y, z - (flat ? 0 : 2.5));
    mesh.rotation.x = flat ? Math.PI / 2 : 0;
    mesh.rotation.z = initRot;
    mesh.scaling.set(size * 0.55, size * 0.55, 1);
    mat.emissiveColor = Color3.FromHexString(tint);
    mat.alpha = delay > 0 ? 0 : 1;
    mesh.isVisible = delay <= 0;
    activeFlashes.push({ mesh, mat, born: state.time + delay, dur, baseSize: size, maxScale, rotSpeed });
  }

  type FloatingTextKind = "normal" | "gold" | "crit" | "heal" | "hurt";

  interface CombatText3D {
    mesh: Mesh;
    mat: StandardMaterial;
    tex: DynamicTexture;
    kind: FloatingTextKind;
    mergeTarget: object | null;
    calloutText: string | null;
    cellKey: number;
    originX: number;
    originZ: number;
    accumAmount: number;
    lastMergeAt: number;
    firstBorn: number;
    mergeCount: number;
    blockedPrefix: boolean;
    dirty: boolean;
    born: number;
    dur: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    gravity: number;
    sizeMult: number;
    peakScale: number;
    tilt: number;
  }
  const activeCombatTexts: CombatText3D[] = [];
  const combatTextPool: { mesh: Mesh; mat: StandardMaterial; tex: DynamicTexture }[] = [];
  const MAX_ACTIVE_COMBAT_TEXTS = 24;
  const TEXT_MERGE_WINDOW_CALM = 0.15;
  const TEXT_MERGE_WINDOW_CROWD = 0.28;
  const CALLOUT_MERGE_WINDOW = 0.38;
  const MAX_TEXT_UPLOADS_PER_FRAME_HORDE = 3;
  const TEXT_TEX_W = 192;
  const TEXT_TEX_H = 64;
  const TEXT_BASE_W = 108;
  const TEXT_BASE_H = TEXT_BASE_W * (TEXT_TEX_H / TEXT_TEX_W);

  let textUploadsThisFrame = 0;
  let lastTextUploadFrameTime = -1;

  function syncTextUploadFrameBudget() {
    if (state.time !== lastTextUploadFrameTime) {
      lastTextUploadFrameTime = state.time;
      textUploadsThisFrame = 0;
    }
  }

  function canUploadDynamicText(): boolean {
    syncTextUploadFrameBudget();
    return textUploadsThisFrame < (crowdVisibleMobs > 10 ? 2 : MAX_TEXT_UPLOADS_PER_FRAME_HORDE);
  }

  const RE_NEG_DMG = /^-(\d+)$/;
  const RE_BANG_DMG = /^(\d+)!$/;
  const RE_BLK_DMG = /^BLK\s+-(\d+)$/;

  function getActiveTextCount(): number {
    return activeCombatTexts.length;
  }

  function combatTextKindRank(kind: FloatingTextKind): number {
    if (kind === "crit") return 3;
    if (kind === "gold") return 2;
    return 1;
  }

  function xzCellKey(wx: number, wz: number): number {
    const cx = Math.floor(wx / 16);
    const cz = Math.floor(wz / 16);
    return ((cx + 32768) & 0xffff) | (((cz + 32768) & 0xffff) << 16);
  }

  function parseDamageAmount(
    text: string,
    kind: FloatingTextKind,
    rawAmount?: number
  ): { amount: number; blocked: boolean } | null {
    if (kind === "heal") return null;
    if (rawAmount !== undefined) {
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) return null;
      return { amount: Math.max(1, Math.round(rawAmount)), blocked: text.startsWith("BLK ") };
    }
    let m = RE_NEG_DMG.exec(text);
    if (m) return { amount: Number(m[1]), blocked: false };
    m = RE_BANG_DMG.exec(text);
    if (m) return { amount: Number(m[1]), blocked: false };
    m = RE_BLK_DMG.exec(text);
    if (m) return { amount: Number(m[1]), blocked: true };
    return null;
  }

  function formatMergedDamageText(ct: CombatText3D): string {
    return ct.kind === "crit" || ct.kind === "gold"
      ? `${ct.accumAmount}!`
      : ct.kind === "hurt" && ct.blockedPrefix
        ? `BLK -${ct.accumAmount}`
        : `-${ct.accumAmount}`;
  }

  function drawCombatTextTexture(tex: DynamicTexture, text: string, kind: FloatingTextKind, countBudget = true) {
    if (countBudget) {
      syncTextUploadFrameBudget();
      textUploadsThisFrame++;
    }
    const g = tex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, TEXT_TEX_W, TEXT_TEX_H);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";

    // Proportional 0.6x font & stroke sizes for 192x64 upload texture (identical rendered size at TEXT_BASE_W = 108)
    const fontSize = kind === "crit" ? 41 : kind === "gold" ? 35 : kind === "heal" || kind === "hurt" ? 31 : 30;
    g.font = `600 ${fontSize}px system-ui, sans-serif`;

    if (kind === "crit") {
      g.strokeStyle = "rgba(255,90,31,0.42)";
      g.lineWidth = 9;
      g.strokeText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
      g.strokeStyle = "#4a0a00";
      g.lineWidth = 5.5;
      g.fillStyle = "#ffbe3b";
    } else if (kind === "gold") {
      g.strokeStyle = "rgba(255,210,63,0.38)";
      g.lineWidth = 8;
      g.strokeText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
      g.strokeStyle = "#4d2800";
      g.lineWidth = 5;
      g.fillStyle = "#ffea66";
    } else if (kind === "heal") {
      g.strokeStyle = "#08290e";
      g.lineWidth = 4.2;
      g.fillStyle = "#74f788";
    } else if (kind === "hurt") {
      g.strokeStyle = "#2b0704";
      g.lineWidth = 4.2;
      g.fillStyle = "#ff7b6b";
    } else {
      g.strokeStyle = "#000000";
      g.lineWidth = 4.2;
      g.fillStyle = "#fff8e6";
    }
    g.strokeText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
    g.fillText(text, TEXT_TEX_W / 2, TEXT_TEX_H / 2);
    tex.update(true);
  }

  // Pre-baked static callout textures for high-frequency "DODGE", "MISS", "PARRY", "COUNTER!" & "STUN!" (zero gl.texImage2D per hit!)
  const staticCalloutTextures: Record<string, DynamicTexture> = {};
  for (const [label, kind] of [
    ["DODGE", "normal"],
    ["MISS", "normal"],
    ["PARRY", "gold"],
    ["COUNTER!", "crit"],
    ["STUN!", "gold"],
  ] as const) {
    const tex = new DynamicTexture(
      `StaticCallout_${label}`,
      { width: TEXT_TEX_W, height: TEXT_TEX_H },
      scene,
      false,
      Texture.BILINEAR_SAMPLINGMODE
    );
    tex.hasAlpha = true;
    drawCombatTextTexture(tex, label, kind, false);
    staticCalloutTextures[label] = tex;
  }

  function bindCombatTextTex(mat: StandardMaterial, tex: DynamicTexture) {
    if (mat.diffuseTexture !== tex) {
      mat.diffuseTexture = tex;
      mat.opacityTexture = tex;
    }
  }

  function acquireCombatText(): { mesh: Mesh; mat: StandardMaterial; tex: DynamicTexture } {
    const recycled = combatTextPool.pop();
    if (recycled) {
      recycled.mesh.isVisible = true;
      return recycled;
    }
    const tex = new DynamicTexture("DmgText3D", { width: TEXT_TEX_W, height: TEXT_TEX_H }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
    tex.hasAlpha = true;
    const mesh = MeshBuilder.CreatePlane("CombatText3D", { width: TEXT_BASE_W, height: TEXT_BASE_H }, scene);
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
    return { mesh, mat, tex };
  }

  let textArcSide = 1;

  function spawnFloatingText(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    kind: FloatingTextKind = "normal",
    mergeTarget?: object,
    rawAmount?: number
  ) {
    const now = state.time;
    const targetRef = mergeTarget ?? null;
    const staticTex = staticCalloutTextures[text];

    // 0.38s in-place coalescing for static "DODGE" / "MISS" callouts (zero gl.texImage2D upload & zero stacking)
    if (staticTex) {
      const cellKey = xzCellKey(wx, wz);
      for (let i = activeCombatTexts.length - 1; i >= 0; i--) {
        const ct = activeCombatTexts[i];
        if (ct.calloutText !== text) continue;
        if (now < ct.lastMergeAt || now - ct.lastMergeAt > CALLOUT_MERGE_WINDOW) continue;
        const matched =
          targetRef && ct.mergeTarget
            ? ct.mergeTarget === targetRef
            : ct.cellKey === cellKey || (Math.abs(wx - ct.originX) <= 20 && Math.abs(wz - ct.originZ) <= 20);
        if (!matched) continue;

        if (!ct.mergeTarget && targetRef) ct.mergeTarget = targetRef;
        const elapsedSinceFirst = Math.max(0, now - ct.firstBorn);
        ct.born = now;
        ct.lastMergeAt = now;
        ct.mergeCount++;
        ct.dur = Math.max(0.42, 0.85 - Math.min(0.4, elapsedSinceFirst * 0.35));
        ct.peakScale = Math.min(1.38, ct.peakScale + 0.05);
        ct.x = ct.x * 0.6 + (wx + (Math.random() - 0.5) * 6) * 0.4;
        ct.z = ct.z * 0.6 + (wz - 8) * 0.4;
        ct.vy = Math.max(ct.vy, 48);
        ct.originX = wx;
        ct.originZ = wz;
        ct.cellKey = cellKey;
        ct.mesh.position.set(ct.x, ct.y, ct.z);
        ct.mat.alpha = 1;
        return;
      }

      if (activeCombatTexts.length >= MAX_ACTIVE_COMBAT_TEXTS) {
        const oldest = activeCombatTexts.shift()!;
        oldest.mergeTarget = null;
        oldest.calloutText = null;
        oldest.dirty = false;
        oldest.mesh.isVisible = false;
        combatTextPool.push({ mesh: oldest.mesh, mat: oldest.mat, tex: oldest.tex });
      }
      const { mesh, mat, tex } = acquireCombatText();
      bindCombatTextTex(mat, staticTex);
      mat.alpha = 1;

      textArcSide = -textArcSide;
      const side = textArcSide;
      const vx = side * (32 + Math.random() * 24);
      const vz = (Math.random() - 0.35) * 24;
      const vy = 98 + Math.random() * 16;
      const startX = wx + side * 8;
      const startY = height(wx, wz) + Math.max(24, wy * 0.62);
      const startZ = wz - 8;
      mesh.position.set(startX, startY, startZ);
      mesh.scaling.set(0.4, 0.4, 1);

      activeCombatTexts.push({
        mesh,
        mat,
        tex,
        kind: "normal",
        mergeTarget: targetRef,
        calloutText: text,
        cellKey,
        originX: wx,
        originZ: wz,
        accumAmount: 0,
        lastMergeAt: now,
        firstBorn: now,
        mergeCount: 0,
        blockedPrefix: false,
        dirty: false,
        born: now,
        dur: 0.85,
        x: startX,
        y: startY,
        z: startZ,
        vx,
        vy,
        vz,
        gravity: -215,
        sizeMult: 1,
        peakScale: 1.15,
        tilt: side * -0.07,
      });
      return;
    }

    const parsed = parseDamageAmount(text, kind, rawAmount);
    const cellKey = parsed ? xzCellKey(wx, wz) : 0;
    const mergeWindow = crowdVisibleMobs > 18 ? TEXT_MERGE_WINDOW_CROWD : TEXT_MERGE_WINDOW_CALM;

    // 0.15s (0.28s in crowds) per-target multi-hit merge (in-place redraw, zero new plane allocation)
    if (parsed) {
      const isHurt = kind === "hurt";
      for (let i = activeCombatTexts.length - 1; i >= 0; i--) {
        const ct = activeCombatTexts[i];
        if (ct.accumAmount <= 0) continue;
        if ((ct.kind === "hurt") !== isHurt) continue;
        if (now < ct.lastMergeAt || now - ct.lastMergeAt > mergeWindow) continue;
        const matched =
          targetRef && ct.mergeTarget
            ? ct.mergeTarget === targetRef
            : ct.cellKey === cellKey;
        if (!matched) continue;

        if (!ct.mergeTarget && targetRef) ct.mergeTarget = targetRef;
        ct.accumAmount += parsed.amount;
        if (isHurt) {
          ct.blockedPrefix = ct.blockedPrefix && parsed.blocked;
        } else if (combatTextKindRank(kind) > combatTextKindRank(ct.kind)) {
          ct.kind = kind;
        }
        bindCombatTextTex(ct.mat, ct.tex);
        if (canUploadDynamicText()) {
          drawCombatTextTexture(ct.tex, formatMergedDamageText(ct), ct.kind);
          ct.dirty = false;
        } else {
          // Defer redraw to next frame so gl.texImage2D stays <= 3/frame during 30+ hordes
          ct.dirty = true;
        }

        ct.sizeMult = ct.kind === "crit" ? 138 / TEXT_BASE_W : ct.kind === "gold" ? 123 / TEXT_BASE_W : 1;
        const baseDur = ct.kind === "crit" ? 1.05 : 0.9;
        const elapsedSinceFirst = Math.max(0, now - ct.firstBorn);
        ct.born = now;
        ct.lastMergeAt = now;
        ct.mergeCount++;
        ct.dur = Math.max(0.42, baseDur - Math.min(0.45, elapsedSinceFirst * 0.4));
        const basePeak = ct.kind === "crit" ? 1.48 : ct.kind === "gold" ? 1.24 : 1.15;
        ct.peakScale = Math.min(1.8, Math.max(ct.peakScale, basePeak) + 0.08);
        ct.x = ct.x * 0.65 + (wx + (Math.random() - 0.5) * 6) * 0.35;
        ct.z = ct.z * 0.65 + (wz - 8) * 0.35;
        ct.vy = Math.max(ct.vy, 54);
        ct.originX = wx;
        ct.originZ = wz;
        ct.cellKey = cellKey;
        ct.mesh.position.set(ct.x, ct.y, ct.z);
        ct.mat.alpha = 1;
        return;
      }
    }

    // Cap gl.texImage2D dynamic text uploads to <= 3 per frame during 30+ mob crowds
    if (!canUploadDynamicText()) return;

    if (activeCombatTexts.length >= MAX_ACTIVE_COMBAT_TEXTS) {
      const oldest = activeCombatTexts.shift()!;
      oldest.mergeTarget = null;
      oldest.calloutText = null;
      oldest.dirty = false;
      oldest.mesh.isVisible = false;
      combatTextPool.push({ mesh: oldest.mesh, mat: oldest.mat, tex: oldest.tex });
    }
    const { mesh, mat, tex } = acquireCombatText();
    bindCombatTextTex(mat, tex);
    drawCombatTextTexture(tex, text, kind);

    const sizeMult = kind === "crit" ? 138 / TEXT_BASE_W : kind === "gold" ? 123 / TEXT_BASE_W : 1;
    mat.alpha = 1;

    textArcSide = -textArcSide;
    const side = kind === "heal" ? (Math.random() < 0.5 ? -1 : 1) : textArcSide;
    const vx = side * (32 + Math.random() * 24) * (kind === "crit" ? 1.25 : 1);
    const vz = (Math.random() - 0.35) * 24;
    const vy = (kind === "crit" ? 132 : kind === "gold" ? 114 : 98) + Math.random() * 16;
    const startX = wx + side * 8;
    const startY = height(wx, wz) + Math.max(24, wy * 0.62);
    const startZ = wz - 8;
    mesh.position.set(startX, startY, startZ);
    mesh.scaling.set(0.4 * sizeMult, 0.4 * sizeMult, 1);

    activeCombatTexts.push({
      mesh,
      mat,
      tex,
      kind,
      mergeTarget: parsed ? targetRef : null,
      calloutText: null,
      cellKey,
      originX: wx,
      originZ: wz,
      accumAmount: parsed ? parsed.amount : 0,
      lastMergeAt: now,
      firstBorn: now,
      mergeCount: 0,
      blockedPrefix: parsed ? parsed.blocked : false,
      dirty: false,
      born: now,
      dur: kind === "crit" ? 1.05 : 0.9,
      x: startX,
      y: startY,
      z: startZ,
      vx,
      vy,
      vz,
      gravity: kind === "crit" ? -235 : -215,
      sizeMult,
      peakScale: kind === "crit" ? 1.48 : kind === "gold" ? 1.24 : 1.15,
      tilt: side * (kind === "crit" ? -0.14 : -0.07),
    });
  }

  const swooshTex = new DynamicTexture("WeaponSwooshTex", { width: 48, height: 48 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  {
    swooshTex.hasAlpha = true;
    const g = swooshTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 48, 48);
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
    flipY: number;
  }[] = [];
  const swooshPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireSwoosh(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = swooshPool.pop();
    if (recycled) {
      recycled.mesh.isVisible = true;
      return recycled;
    }
    const mesh = MeshBuilder.CreatePlane("WeaponSwoosh", { size: 1 }, scene);
    mesh.rotation.x = Math.PI / 2.25;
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
    return { mesh, mat };
  }

  let swooshFlip = 1;
  function spawnWeaponSwoosh(x: number, z: number, aimX: number, aimZ: number, dual = false, size = 34, tintHex = "#ffffff") {
    const baseAngle = Math.atan2(-(aimZ - z) * Math.SQRT1_2, aimX - x);
    const makeOne = (sign: number, offsetAngle: number, scale: number, dur: number, spin = 9.5, delay = 0) => {
      const { mesh, mat } = acquireSwoosh();
      const ang = baseAngle + offsetAngle;
      mesh.position.set(x + Math.cos(ang) * 9, height(x, z) + 15, z - Math.sin(ang) * 9 * Math.SQRT2 - 1.5);
      mesh.rotation.z = ang - sign * 0.65;
      const flipY = sign < 0 ? -1 : 1;
      const s = size * scale * 0.78;
      mesh.scaling.set(s, flipY * s, 1);
      mat.emissiveColor = Color3.FromHexString(tintHex);
      mat.alpha = delay > 0 ? 0 : 0.92;
      mesh.isVisible = delay <= 0;
      activeSwooshes.push({ mesh, mat, born: state.time + delay, dur, spinSpeed: sign * spin, baseScale: size * scale, flipY });
    };
    swooshFlip = -swooshFlip;
    makeOne(swooshFlip, 0, 1.0, 0.16);
    if (dual) {
      makeOne(-swooshFlip, swooshFlip * 0.25, 0.88, 0.19);
    }
  }

  const abilityRingTex = new DynamicTexture("AbilityRingTex", { width: 64, height: 64 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    abilityRingTex.hasAlpha = true;
    const g = abilityRingTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 64);
    const grad = g.createRadialGradient(32, 32, 16, 32, 32, 31);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.28)");
    grad.addColorStop(0.78, "rgba(255,255,255,0.96)");
    grad.addColorStop(0.89, "rgba(255,255,255,0.68)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    abilityRingTex.update(true);
  }

  const abilityStreakTex = new DynamicTexture("AbilityStreakTex", { width: 64, height: 24 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    abilityStreakTex.hasAlpha = true;
    const g = abilityStreakTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 24);
    const halo = g.createLinearGradient(0, 12, 64, 12);
    halo.addColorStop(0, "rgba(255,255,255,0)");
    halo.addColorStop(0.35, "rgba(255,255,255,0.55)");
    halo.addColorStop(0.76, "rgba(255,255,255,0.95)");
    halo.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = halo;
    g.beginPath();
    g.moveTo(2, 12);
    g.quadraticCurveTo(38, 2, 63, 12);
    g.quadraticCurveTo(38, 22, 2, 12);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.98)";
    g.beginPath();
    g.moveTo(12, 12);
    g.quadraticCurveTo(42, 7.5, 60, 12);
    g.quadraticCurveTo(42, 16.5, 12, 12);
    g.closePath();
    g.fill();
    abilityStreakTex.update(true);
  }

  interface AbilityRingSlot {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    startSize: number;
    endSize: number;
    spinSpeed: number;
    peakAlpha: number;
  }
  const activeAbilityRings: AbilityRingSlot[] = [];
  const abilityRingPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireAbilityRing(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = abilityRingPool.pop();
    if (recycled) return recycled;
    const mesh = MeshBuilder.CreatePlane("AbilityRing", { size: 1 }, scene);
    mesh.rotation.x = Math.PI / 2;
    const mat = new StandardMaterial("AbilityRingMat", scene);
    mat.diffuseTexture = abilityRingTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = abilityRingTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat };
  }

  function spawnAbilityRing(
    x: number,
    z: number,
    startSize: number,
    endSize: number,
    dur: number,
    colorHex: string,
    spinSpeed = 0,
    delay = 0,
    peakAlpha = 0.95,
    yLift = 1.4
  ) {
    const { mesh, mat } = acquireAbilityRing();
    mesh.position.set(x, height(x, z) + yLift, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scaling.set(startSize, startSize, 1);
    mat.emissiveColor = Color3.FromHexString(colorHex);
    mat.alpha = delay > 0 ? 0 : peakAlpha;
    mesh.isVisible = delay <= 0;
    activeAbilityRings.push({
      mesh,
      mat,
      born: state.time + delay,
      dur,
      startSize,
      endSize,
      spinSpeed,
      peakAlpha,
    });
  }

  interface AbilityStreakSlot {
    mesh: Mesh;
    mat: StandardMaterial;
    born: number;
    dur: number;
    x0: number;
    y0: number;
    z0: number;
    dx: number;
    dy: number;
    dz: number;
    length: number;
    thickness: number;
    growLength: number;
    peakAlpha: number;
  }
  const activeStreaks: AbilityStreakSlot[] = [];
  const streakPool: { mesh: Mesh; mat: StandardMaterial }[] = [];

  function acquireStreak(): { mesh: Mesh; mat: StandardMaterial } {
    const recycled = streakPool.pop();
    if (recycled) return recycled;
    const mesh = MeshBuilder.CreatePlane("AbilityStreak", { size: 1 }, scene);
    const mat = new StandardMaterial("AbilityStreakMat", scene);
    mat.diffuseTexture = abilityStreakTex;
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.opacityTexture = abilityStreakTex;
    mat.alphaMode = Engine.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat };
  }

  function spawnAbilityStreak(opts: {
    x0: number;
    y0: number;
    z0: number;
    x1?: number;
    y1?: number;
    z1?: number;
    length: number;
    thickness: number;
    angleZ: number;
    flat?: boolean;
    dur: number;
    colorHex: string;
    delay?: number;
    growLength?: number;
    peakAlpha?: number;
  }) {
    const { mesh, mat } = acquireStreak();
    const delay = opts.delay ?? 0;
    const peakAlpha = opts.peakAlpha ?? 1;
    mesh.position.set(opts.x0, opts.y0, opts.z0);
    mesh.rotation.x = opts.flat ? Math.PI / 2 : 0;
    mesh.rotation.y = 0;
    mesh.rotation.z = opts.angleZ;
    mesh.scaling.set(opts.length, opts.thickness, 1);
    mat.emissiveColor = Color3.FromHexString(opts.colorHex);
    mat.alpha = delay > 0 ? 0 : peakAlpha;
    mesh.isVisible = delay <= 0;
    activeStreaks.push({
      mesh,
      mat,
      born: state.time + delay,
      dur: opts.dur,
      x0: opts.x0,
      y0: opts.y0,
      z0: opts.z0,
      dx: (opts.x1 ?? opts.x0) - opts.x0,
      dy: (opts.y1 ?? opts.y0) - opts.y0,
      dz: (opts.z1 ?? opts.z0) - opts.z0,
      length: opts.length,
      thickness: opts.thickness,
      growLength: opts.growLength ?? 0.35,
      peakAlpha,
    });
  }

  function spawnWhirlwindArc(x: number, z: number, radius: number, initAngle: number, spin: number, tintHex: string, dur = 0.3, delay = 0) {
    const { mesh, mat } = acquireSwoosh();
    mesh.position.set(x, height(x, z) + 14, z - 1.5);
    mesh.rotation.z = initAngle;
    const s = radius * 1.55;
    mesh.scaling.set(s, s, 1);
    mat.emissiveColor = Color3.FromHexString(tintHex);
    mat.alpha = delay > 0 ? 0 : 0.96;
    mesh.isVisible = delay <= 0;
    activeSwooshes.push({ mesh, mat, born: state.time + delay, dur, spinSpeed: spin, baseScale: s, flipY: 1 });
  }

  function spawnBurst(x: number, z: number, color: Color4, count = 18, radius = 16, secondary?: Color4, priority = false) {
    if (!priority && crowdVisibleMobs >= 24 && count < 10 && burstPool.length < 14) return;
    const ps = acquirePooledParticles(burstPool, priority);
    if (!ps) return;
    const scaledCount = Math.min(PARTICLE_POOL_CAP, Math.max(2, Math.round(count * getCrowdParticleScale())));
    (ps.emitter as InstanceType<typeof V>).set(x, height(x, z) + 16, z - 2);
    ps.minEmitBox.set(-radius * 0.35, -3, -2);
    ps.maxEmitBox.set(radius * 0.35, 8, 2);
    ps.direction1.set(-radius * 1.5, 12, -radius);
    ps.direction2.set(radius * 1.5, 36, radius);
    ps.minEmitPower = 0.85;
    ps.maxEmitPower = 1.8;
    ps.gravity.set(0, -32, 0);
    ps.minSize = 1.8;
    ps.maxSize = 4.2;
    ps.minLifeTime = 0.2;
    ps.maxLifeTime = 0.44;
    ps.color1.copyFrom(color);
    if (secondary) ps.color2.copyFrom(secondary);
    else ps.color2.set(1, 1, 0.92, 1);
    ps.colorDead.set(color.r, color.g, color.b, 0);
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    startOneShotParticles(ps, scaledCount, burstPool);
  }

  function spawnSplatter(x: number, z: number, kind: "blood" | "slime" | "bone", count = 24, power = 1, priority = false) {
    if (!priority && crowdVisibleMobs >= 24 && count < 10 && splatterPool.length < 14) return;
    const ps = acquirePooledParticles(splatterPool, priority);
    if (!ps) return;
    const scaledCount = Math.min(PARTICLE_POOL_CAP, Math.max(2, Math.round(count * getCrowdParticleScale())));
    (ps.emitter as InstanceType<typeof V>).set(x, height(x, z) + 14, z - 1.5);
    ps.minEmitBox.set(-5, -2, -2);
    ps.maxEmitBox.set(5, 8, 2);
    ps.direction1.set(-26 * power, 18 * power, -18 * power);
    ps.direction2.set(26 * power, 48 * power, 18 * power);
    ps.minEmitPower = 0.7;
    ps.maxEmitPower = 1.55;
    ps.gravity.set(0, -110, 0);
    ps.minSize = 2.0;
    ps.maxSize = 4.2;
    ps.minLifeTime = 0.28;
    ps.maxLifeTime = 0.56;
    if (kind === "slime") {
      ps.color1.set(0.58, 0.84, 0.25, 0.95);
      ps.color2.set(0.78, 0.95, 0.42, 0.95);
      ps.colorDead.set(0.35, 0.55, 0.14, 0);
    } else if (kind === "bone") {
      ps.color1.set(0.86, 0.82, 0.72, 0.96);
      ps.color2.set(0.64, 0.59, 0.50, 0.96);
      ps.colorDead.set(0.42, 0.38, 0.32, 0);
    } else {
      ps.color1.set(0.78, 0.08, 0.08, 0.96);
      ps.color2.set(0.48, 0.03, 0.04, 0.96);
      ps.colorDead.set(0.32, 0.02, 0.02, 0);
    }
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    startOneShotParticles(ps, scaledCount, splatterPool);
  }

  function spawnGoldShotChargeVfx(x: number, z: number) {
    const y = height(x, z);
    spawnFlashCard(x, y + 23, z, 18, 0.24, "#ffffff", 1.15, 0, 2.2);
    spawnFlashCard(x, y + 23, z + 0.1, 24, 0.3, "#fff06b", 1.25, Math.PI / 4, -1.8);
    spawnFlashCard(x, y + 23, z + 0.2, 30, 0.36, "#f7b529", 1.3, Math.PI / 8, 1.1);
    spawnFlashCard(x, y + 1.2, z, 24, 0.32, "#ffd954", 1.35, 0, 1.5, true);
    const ps = acquirePooledParticles(burstPool, true);
    if (!ps) return;
    (ps.emitter as InstanceType<typeof V>).set(x, y + 6, z - 2);
    ps.minEmitBox.set(-8, 0, -2);
    ps.maxEmitBox.set(8, 6, 2);
    ps.direction1.set(-9, 36, -5);
    ps.direction2.set(9, 64, 5);
    ps.minEmitPower = 0.65;
    ps.maxEmitPower = 1.25;
    ps.gravity.set(0, 0, 0);
    ps.minSize = 1.8;
    ps.maxSize = 4.2;
    ps.minLifeTime = 0.22;
    ps.maxLifeTime = 0.48;
    ps.color1.set(1, 0.88, 0.22, 1);
    ps.color2.set(1, 1, 0.96, 1);
    ps.colorDead.set(1, 0.72, 0.08, 0);
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    startOneShotParticles(ps, 34, burstPool);
  }

  function spawnGoldShotImpactVfx(x: number, z: number) {
    const y = height(x, z);
    spawnFlashCard(x, y + 20, z, 18, 0.18, "#ffffff", 1.15, 0, 3.0);
    spawnFlashCard(x, y + 20, z + 0.1, 25, 0.25, "#fff275", 1.22, Math.PI / 4, -2.4);
    spawnFlashCard(x, y + 20, z + 0.2, 31, 0.32, "#f7b529", 1.28, Math.PI / 8, 1.5);
    spawnFlashCard(x, y + 1.2, z, 24, 0.26, "#ffe46b", 1.45, 0, -1.8, true);
    spawnBurst(x, z, new Color4(1, 0.85, 0.16, 1), 32, 16, new Color4(1, 1, 1, 1), true);
    state.shakeMag = Math.max(state.shakeMag, 2.2);
  }

  function spawnParryDeflectVfx(defenderX: number, defenderZ: number, attackerX: number, attackerZ: number) {
    const cx = defenderX + (attackerX - defenderX) * 0.38;
    const cz = defenderZ + (attackerZ - defenderZ) * 0.38;
    const cy = height(cx, cz);
    spawnFlashCard(cx, cy + 19, cz, 22, 0.2, "#ffffff", 1.25, 0.35, 4.2);
    spawnFlashCard(cx, cy + 19, cz + 0.1, 30, 0.26, "#a6ecff", 1.35, -0.5, -3.4);
    spawnAbilityRing(defenderX, defenderZ, 8, 34, 0.24, "#b8f2ff", 4.5, 0, 0.92, 1.4);
    spawnBurst(cx, cz, new Color4(0.76, 0.95, 1, 1), 16, 13, new Color4(1, 1, 1, 1), true);
  }

  function spawnParryCounterVfx(heroX: number, heroZ: number, targetX: number, targetZ: number) {
    const ty = height(targetX, targetZ);
    spawnWeaponSwoosh(heroX, heroZ, targetX, targetZ, true, 50, "#ffe46b");
    spawnAbilityStreak({
      x0: targetX,
      y0: ty + 19,
      z0: targetZ - 3,
      length: 58,
      thickness: 11,
      angleZ: -0.68,
      dur: 0.22,
      colorHex: "#ffe66d",
      growLength: 0.45,
    });
    spawnAbilityStreak({
      x0: targetX,
      y0: ty + 19,
      z0: targetZ - 3.1,
      length: 54,
      thickness: 9,
      angleZ: 0.68,
      dur: 0.22,
      colorHex: "#ffffff",
      delay: 0.03,
      growLength: 0.45,
    });
    spawnFlashCard(targetX, ty + 20, targetZ, 38, 0.26, "#ffffff", 1.35, 0, 3.6);
    spawnFlashCard(targetX, ty + 20, targetZ + 0.1, 48, 0.34, "#ffc83b", 1.45, Math.PI / 4, -2.8);
    spawnAbilityRing(targetX, targetZ, 12, 54, 0.28, "#ffd44d", 6, 0, 0.96, 1.5);
    spawnBurst(targetX, targetZ, new Color4(1, 0.84, 0.22, 1), 28, 18, new Color4(1, 1, 0.95, 1), true);
  }

  // Resident pooled ~0.6s NPC Special Danger-Zone Telegraphs (<= 4 simultaneous per Horde Cast Cap, zero runtime alloc)
  const MAX_TELEGRAPH_SLOTS = 4;
  const telegraphCircleRimTex = new DynamicTexture("TeleCircleRim", { width: 64, height: 64 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    telegraphCircleRimTex.hasAlpha = true;
    const g = telegraphCircleRimTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 64);
    g.fillStyle = "rgba(255, 48, 36, 0.18)";
    g.beginPath();
    g.arc(32, 32, 29.5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(255, 86, 66, 0.96)";
    g.lineWidth = 3.2;
    g.setLineDash([7, 4]);
    g.beginPath();
    g.arc(32, 32, 29.5, 0, Math.PI * 2);
    g.stroke();
    telegraphCircleRimTex.update(true);
  }
  const telegraphCircleFillTex = new DynamicTexture("TeleCircleFill", { width: 64, height: 64 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    telegraphCircleFillTex.hasAlpha = true;
    const g = telegraphCircleFillTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 64);
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, "rgba(255, 70, 48, 0.26)");
    grad.addColorStop(0.8, "rgba(255, 52, 36, 0.52)");
    grad.addColorStop(1, "rgba(255, 160, 120, 0.85)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(32, 32, 30, 0, Math.PI * 2);
    g.fill();
    telegraphCircleFillTex.update(true);
  }
  const telegraphLineTex = new DynamicTexture("TeleLineTex", { width: 64, height: 32 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  {
    telegraphLineTex.hasAlpha = true;
    const g = telegraphLineTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 32);
    g.fillStyle = "rgba(255, 48, 36, 0.28)";
    g.fillRect(1, 3, 62, 26);
    g.strokeStyle = "rgba(255, 110, 84, 0.96)";
    g.lineWidth = 2.6;
    g.strokeRect(1.5, 3.5, 61, 25);
    telegraphLineTex.update(true);
  }

  function makeTeleMat(name: string, tex: DynamicTexture): StandardMaterial {
    const m = new StandardMaterial(name, scene);
    m.diffuseTexture = tex;
    m.diffuseTexture.hasAlpha = true;
    m.useAlphaFromDiffuseTexture = true;
    m.opacityTexture = tex;
    m.emissiveColor = new Color3(1, 0.34, 0.24);
    m.disableLighting = true;
    m.disableDepthWrite = true;
    m.backFaceCulling = false;
    return m;
  }
  const teleRimMat = makeTeleMat("TeleRimMat", telegraphCircleRimTex);
  const teleFillMat = makeTeleMat("TeleFillMat", telegraphCircleFillTex);
  const teleLineMat = makeTeleMat("TeleLineMat", telegraphLineTex);

  const teleSlots = Array.from({ length: MAX_TELEGRAPH_SLOTS }, (_, idx) => {
    const outer = MeshBuilder.CreatePlane(`NpcTeleRim_${idx}`, { size: 1 }, scene);
    outer.rotation.x = Math.PI / 2;
    outer.material = teleRimMat;
    outer.isPickable = false;
    outer.isVisible = false;

    const inner = MeshBuilder.CreatePlane(`NpcTeleFill_${idx}`, { size: 1 }, scene);
    inner.rotation.x = Math.PI / 2;
    inner.material = teleFillMat;
    inner.isPickable = false;
    inner.isVisible = false;

    const lineOuter = MeshBuilder.CreatePlane(`NpcTeleLine_${idx}`, { size: 1 }, scene);
    lineOuter.rotation.x = Math.PI / 2;
    lineOuter.material = teleLineMat;
    lineOuter.isPickable = false;
    lineOuter.isVisible = false;

    const lineFill = MeshBuilder.CreatePlane(`NpcTeleLineFill_${idx}`, { size: 1 }, scene);
    lineFill.rotation.x = Math.PI / 2;
    lineFill.material = teleLineMat;
    lineFill.isPickable = false;
    lineFill.isVisible = false;

    return { outer, inner, lineOuter, lineFill };
  });

  function syncNpcTelegraphs(casts: readonly { caster: Actor; cast: NpcSpecialCast }[]) {
    const now = state.time;
    const count = Math.min(MAX_TELEGRAPH_SLOTS, casts.length);
    for (let i = 0; i < MAX_TELEGRAPH_SLOTS; i++) {
      const slot = teleSlots[i];
      if (i >= count) {
        slot.outer.isVisible = false;
        slot.inner.isVisible = false;
        slot.lineOuter.isVisible = false;
        slot.lineFill.isVisible = false;
        continue;
      }
      const { cast } = casts[i];
      const prog = Math.max(0.05, Math.min(1, (now - cast.startedAt) / Math.max(0.1, cast.duration)));
      const y = height(cast.originX, cast.originZ) + 0.55 + i * 0.04;
      if (cast.shape === "circle") {
        slot.lineOuter.isVisible = false;
        slot.lineFill.isVisible = false;
        const diam = cast.radius * 2;
        // Stretch Z by sqrt(2) so flat ground circles match `distTo` ortho-projected screen circles 1:1
        slot.outer.position.set(cast.originX, y, cast.originZ);
        slot.outer.scaling.set(diam, diam * Math.SQRT2, 1);
        slot.outer.rotation.y = now * 1.4;
        slot.outer.visibility = 0.82 + 0.18 * Math.sin(now * 20);
        slot.outer.isVisible = true;

        slot.inner.position.set(cast.originX, y + 0.02, cast.originZ);
        slot.inner.scaling.set(diam * prog, diam * Math.SQRT2 * prog, 1);
        slot.inner.visibility = 0.45 + prog * 0.5;
        slot.inner.isVisible = true;
      } else {
        slot.outer.isVisible = false;
        slot.inner.isVisible = false;
        const dx = cast.aimX - cast.originX;
        const dz = cast.aimZ - cast.originZ;
        const worldLen = Math.max(24, cast.lineLength);
        const worldAng = Math.atan2(dz, dx);
        const ux = Math.cos(worldAng);
        const uz = Math.sin(worldAng);
        const cx = cast.originX + ux * (worldLen * 0.5);
        const cz = cast.originZ + uz * (worldLen * 0.5);
        const w = cast.lineHalfWidth * 2;

        slot.lineOuter.position.set(cx, y, cz);
        slot.lineOuter.rotation.y = -worldAng;
        slot.lineOuter.scaling.set(worldLen, w, 1);
        slot.lineOuter.visibility = 0.72;
        slot.lineOuter.isVisible = true;

        const fillLen = worldLen * prog;
        slot.lineFill.position.set(cast.originX + ux * (fillLen * 0.5), y + 0.02, cast.originZ + uz * (fillLen * 0.5));
        slot.lineFill.rotation.y = -worldAng;
        slot.lineFill.scaling.set(Math.max(2, fillLen), w * 0.86, 1);
        slot.lineFill.visibility = 0.55 + prog * 0.42;
        slot.lineFill.isVisible = true;
      }
    }
  }

  function spawnWeaponSpecialVfx(
    ab: NonNullable<ReturnType<typeof getWeaponAbility>>,
    target: Actor,
    hitList: Actor[],
    gsTriggered: boolean,
    caster: Actor = state.hero
  ) {
    const hx = caster.x;
    const hz = caster.z;
    const hy = height(hx, hz);
    const tx = target.x;
    const tz = target.z;
    const ty = height(tx, tz);

    if (ab.kind === "slam") {
      const rad = ab.aoeRadius ?? 48;
      const slamScale = Math.min(1.85, rad / 48);
      spawnWeaponSwoosh(hx, hz, tx, tz, false, Math.round(52 * slamScale), "#ffbe55");
      spawnAbilityRing(hx, hz, 16, rad * 2.25, 0.34, "#ff9d2e", 2.4, 0, 0.98, 1.3);
      spawnAbilityRing(hx, hz, 10, rad * 1.75, 0.28, "#fff2a6", -3.2, 0.045, 0.92, 1.7);
      spawnFlashCard(hx, hy + 1.5, hz, Math.round(44 * slamScale), 0.32, "#ffaa33", 1.55, 0, 1.6, true);
      spawnFlashCard((hx + tx) * 0.5, hy + 16, (hz + tz) * 0.5, 34, 0.24, "#fff4b8", 1.25, Math.PI / 8, -2.6);
      spawnBurst(hx, hz, new Color4(1, 0.72, 0.2, 1), 30, rad * 0.65, new Color4(1, 0.96, 0.65, 1));
      spawnBurst(hx, hz, new Color4(0.58, 0.36, 0.16, 0.95), 18, rad * 0.5, new Color4(0.95, 0.45, 0.12, 0.95));
      for (const en of hitList) {
        if (gsTriggered) spawnGoldShotImpactVfx(en.x, en.z);
        else {
          spawnFlashCard(en.x, height(en.x, en.z) + 18, en.z, 26, 0.22, "#ffd166", 1.2, Math.random(), 2.2);
          spawnBurst(en.x, en.z, new Color4(1, 0.68, 0.22, 1), 14, 14, new Color4(1, 0.95, 0.7, 1));
        }
      }
      state.shakeMag = Math.max(state.shakeMag, gsTriggered ? 4.5 : 3.7);
      return;
    }

    if (ab.kind === "flurry") {
      const slashSpecs = [
        { ang: -0.72, delay: 0, col: "#8ef6ff", ox: -3, oy: 18 },
        { ang: 0.74, delay: 0.055, col: "#ffffff", ox: 3, oy: 20 },
        { ang: 0.06, delay: 0.11, col: "#5ce8ff", ox: 0, oy: 16 },
      ];
      for (const s of slashSpecs) {
        spawnAbilityStreak({
          x0: tx + s.ox,
          y0: ty + s.oy,
          z0: tz - 3,
          length: 44,
          thickness: 9.5,
          angleZ: s.ang,
          dur: 0.18,
          colorHex: s.col,
          delay: s.delay,
          growLength: 0.45,
        });
        spawnFlashCard(tx + s.ox, ty + s.oy, tz, 24, 0.16, s.col, 1.18, s.ang, 3.6, false, s.delay);
      }
      spawnWeaponSwoosh(hx, hz, tx, tz, true, 38, "#aef8ff");
      spawnAbilityRing(hx, hz, 14, 48, 0.34, "#66f7c8", 8.5, 0, 0.9, 1.5);
      spawnBurst(hx, hz, new Color4(0.45, 0.98, 0.85, 1), 16, 15, new Color4(0.85, 1, 1, 1));
      if (gsTriggered) spawnGoldShotImpactVfx(tx, tz);
      else spawnBurst(tx, tz, new Color4(0.55, 0.95, 1, 1), 22, 16, new Color4(1, 1, 1, 1));
      state.shakeMag = Math.max(state.shakeMag, gsTriggered ? 3.5 : 2.3);
      return;
    }

    if (ab.kind === "cleave") {
      const rad = ab.aoeRadius ?? 46;
      const startAng = Math.atan2(-(tz - hz) * Math.SQRT1_2, tx - hx);
      spawnWhirlwindArc(hx, hz, rad, startAng, 19.5, "#ffe484", 0.3, 0);
      spawnWhirlwindArc(hx, hz, rad * 0.94, startAng + Math.PI, 19.5, "#ffffff", 0.3, 0);
      spawnWhirlwindArc(hx, hz, rad * 0.82, startAng + Math.PI * 0.5, 22, "#ffca4b", 0.24, 0.055);
      spawnAbilityRing(hx, hz, 18, rad * 2.15, 0.32, "#ffd966", 11, 0, 0.95, 1.4);
      spawnAbilityRing(hx, hz, 14, rad * 1.85, 0.26, "#ffffff", -9, 0.04, 0.78, 1.8);
      spawnBurst(hx, hz, new Color4(1, 0.9, 0.45, 1), 26, rad * 0.62, new Color4(1, 1, 0.92, 1));
      for (const en of hitList) {
        const ey = height(en.x, en.z);
        spawnAbilityStreak({
          x0: en.x,
          y0: ey + 17,
          z0: en.z - 2.5,
          length: 36,
          thickness: 8.5,
          angleZ: (Math.random() - 0.5) * 1.2,
          dur: 0.18,
          colorHex: "#fff2a6",
          growLength: 0.35,
        });
        if (gsTriggered) spawnGoldShotImpactVfx(en.x, en.z);
        else spawnBurst(en.x, en.z, new Color4(1, 0.84, 0.35, 1), 14, 13, new Color4(1, 1, 1, 1));
      }
      state.shakeMag = Math.max(state.shakeMag, gsTriggered ? 3.8 : 2.9);
      return;
    }

    if (ab.kind === "volley") {
      const wScale = (ab.aoeWidth ?? 14) / 14;
      const dx = tx - hx;
      const dz = tz - hz;
      const len = Math.max(1, Math.hypot(dx, dz));
      const nx = dx / len;
      const nz = dz / len;
      const screenAng = Math.atan2(-dz * Math.SQRT1_2, dx);
      spawnFlashCard(hx + nx * 10, hy + 17, hz + nz * 10, Math.round(22 * (0.7 + 0.3 * wScale)), 0.16, "#8ef4ff", 1.25, screenAng, 2.5);
      spawnAbilityStreak({
        x0: hx + nx * 8,
        y0: hy + 16,
        z0: hz + nz * 8,
        x1: tx + nx * 38,
        y1: ty + 16,
        z1: tz + nz * 38,
        length: 54,
        thickness: 12 * wScale,
        angleZ: screenAng,
        flat: true,
        dur: 0.17,
        colorHex: gsTriggered ? "#ffe259" : "#62e6ff",
        growLength: 0.2,
      });
      spawnAbilityStreak({
        x0: hx + nx * 10,
        y0: hy + 17,
        z0: hz + nz * 10,
        x1: tx + nx * 42,
        y1: ty + 17,
        z1: tz + nz * 42,
        length: 44,
        thickness: 5.5 * wScale,
        angleZ: screenAng,
        flat: true,
        dur: 0.16,
        colorHex: "#ffffff",
        growLength: 0.15,
      });
      spawnFlashCard(tx, ty + 18, tz, Math.round(34 * (0.7 + 0.3 * wScale)), 0.24, "#ffffff", 1.35, screenAng, 3.2, false, 0.05);
      spawnFlashCard(tx + nx * 10, ty + 18, tz + nz * 10, Math.round(42 * (0.7 + 0.3 * wScale)), 0.28, gsTriggered ? "#ffd54a" : "#5ce6ff", 1.4, screenAng + 0.4, -2.4, false, 0.05);
      spawnAbilityRing(tx, tz, 10, Math.round(44 * Math.min(1.85, wScale)), 0.28, gsTriggered ? "#ffd95e" : "#6ceaff", 4, 0.05, 0.92, 1.5);
      if (gsTriggered) spawnGoldShotImpactVfx(tx, tz);
      else spawnBurst(tx + nx * 12, tz + nz * 12, new Color4(0.48, 0.92, 1, 1), 24, 18, new Color4(1, 1, 1, 1));
      state.shakeMag = Math.max(state.shakeMag, gsTriggered ? 3.5 : 2.4);
      return;
    }

    spawnWeaponSwoosh(hx, hz, tx, tz, false, 44, "#ffe27a");
    spawnAbilityStreak({
      x0: tx,
      y0: ty + 28,
      z0: tz - 3,
      length: 56,
      thickness: 14,
      angleZ: Math.PI / 2,
      dur: 0.24,
      colorHex: "#ffd54a",
      growLength: 0.3,
    });
    spawnAbilityStreak({
      x0: tx,
      y0: ty + 28,
      z0: tz - 3.2,
      length: 48,
      thickness: 6,
      angleZ: Math.PI / 2,
      dur: 0.2,
      colorHex: "#ffffff",
      growLength: 0.25,
    });
    spawnAbilityRing(tx, tz, 12, 46, 0.3, "#ffcf40", 3, 0, 0.95, 1.4);
    spawnFlashCard(tx, ty + 20, tz, 36, 0.25, "#fff4b0", 1.35, 0, 2.4);
    if (gsTriggered) spawnGoldShotImpactVfx(tx, tz);
    else spawnBurst(tx, tz, new Color4(1, 0.82, 0.3, 1), 22, 16, new Color4(1, 1, 1, 1));
    state.shakeMag = Math.max(state.shakeMag, gsTriggered ? 3.6 : 2.6);
  }

  // Full 3D volumetric cylinder pillars for normal level-ups + single lightweight 2D quad fallback ONLY during rapid multi-leveling
  const lvlOuterTex = makeDivinePillarTexture("LvlOuterPillarTex", false);
  const lvlCoreTex = makeDivinePillarTexture("LvlCorePillarTex", true);
  const sharedLvlOuterMat = makeVolumetricMat("LvlOuterPillarMat", lvlOuterTex, "#ffcf4a", true);
  const sharedLvlCoreMat = makeVolumetricMat("LvlCorePillarMat", lvlCoreTex, "#fffbe0", true);
  const sharedLvlFlareMat = makeVolumetricMat("LvlFlareConeMat", lvlOuterTex, "#ffe47a", false);

  const LVL_PILLAR_H = 380;
  const MAX_CONCURRENT_LVL_PILLARS = 4;

  const lvlBeamTex = makeDivineBeamTexture("LvlBeamTex");
  const sharedLvlBeamMat = makeVolumetricMat("LvlBeamMat", lvlBeamTex, "#ffe28a", false);
  const LVL_BEAM_W = 18;
  const LVL_BEAM_H = 220;
  const LVL_BEAM_INV_SLOPE = 1 / Math.SQRT1_2;

  interface LvlPillarMeshSet {
    outerCyl: Mesh;
    coreCyl: Mesh;
    flareCone: Mesh;
    ring1: Mesh;
    ring2: Mesh;
  }

  interface LvlPillarAnim extends LvlPillarMeshSet {
    born: number;
    dur: number;
    impacted: boolean;
    castIndex: number;
    ox: number;
    oz: number;
  }
  const activeLvlPillars: LvlPillarAnim[] = [];
  const lvlPillarPool: LvlPillarMeshSet[] = [];
  const scheduledLvlCasts: { at: number; index: number; total: number; ox: number; oz: number }[] = [];

  // Single lightweight 2D quad + ring enabled ONLY when rapid multi-leveling is detected
  const fastBeamMesh = MeshBuilder.CreatePlane("FastLevelUpBeam", { width: LVL_BEAM_W, height: LVL_BEAM_H }, scene);
  fastBeamMesh.material = sharedLvlBeamMat;
  fastBeamMesh.isPickable = false;
  fastBeamMesh.isVisible = false;
  fastBeamMesh.setEnabled(false);
  const fastRingMesh = makeGroundRing("FastLevelUpRing", "#ffe87a", 7.2);
  fastRingMesh.setEnabled(false);
  let fastLvlAnim: { born: number; dur: number } | null = null;

  let graceAnim: { born: number; dur: number; landed: boolean; wx: number; wz: number } | null = null;

  // Non-reflowing rAF screen overlay pulse (replaces synchronous `offsetHeight` layout thrash)
  let smiteFlashRaf1 = 0;
  let smiteFlashRaf2 = 0;
  let lastSmiteFlashAt = -10;
  let graceFlashRaf1 = 0;
  let graceFlashRaf2 = 0;

  function pulseScreenOverlay(el: HTMLElement, peakOpacity: number, fadeSec: number, isSmite: boolean) {
    if (isSmite) {
      if (smiteFlashRaf1) { cancelAnimationFrame(smiteFlashRaf1); smiteFlashRaf1 = 0; }
      if (smiteFlashRaf2) { cancelAnimationFrame(smiteFlashRaf2); smiteFlashRaf2 = 0; }
    } else {
      if (graceFlashRaf1) { cancelAnimationFrame(graceFlashRaf1); graceFlashRaf1 = 0; }
      if (graceFlashRaf2) { cancelAnimationFrame(graceFlashRaf2); graceFlashRaf2 = 0; }
    }
    el.style.transition = "none";
    el.style.opacity = String(peakOpacity);
    const r1 = requestAnimationFrame(() => {
      if (isSmite) smiteFlashRaf1 = 0;
      else graceFlashRaf1 = 0;
      const r2 = requestAnimationFrame(() => {
        if (isSmite) smiteFlashRaf2 = 0;
        else graceFlashRaf2 = 0;
        el.style.transition = `opacity ${fadeSec}s ease-out`;
        el.style.opacity = "0";
      });
      if (isSmite) smiteFlashRaf2 = r2;
      else graceFlashRaf2 = r2;
    });
    if (isSmite) smiteFlashRaf1 = r1;
    else graceFlashRaf1 = r1;
  }

  function triggerSmiteOverlayPulse(peakOpacity: number, fadeSec: number) {
    if (crowdVisibleMobs > 24) return;
    if (state.time < lastSmiteFlashAt) lastSmiteFlashAt = -10;
    if (state.time - lastSmiteFlashAt < 1.0) return;
    lastSmiteFlashAt = state.time;
    pulseScreenOverlay(smiteFlashEl, peakOpacity, fadeSec, true);
  }

  function acquireLvlPillarSet(): LvlPillarMeshSet {
    const recycled = lvlPillarPool.pop();
    if (recycled) {
      recycled.outerCyl.setEnabled(true);
      recycled.coreCyl.setEnabled(true);
      recycled.flareCone.setEnabled(true);
      recycled.ring1.setEnabled(true);
      recycled.ring2.setEnabled(true);
      recycled.outerCyl.isVisible = true;
      recycled.coreCyl.isVisible = true;
      recycled.flareCone.isVisible = false;
      recycled.ring1.isVisible = false;
      recycled.ring2.isVisible = false;
      return recycled;
    }
    const outerCyl = MeshBuilder.CreateCylinder(
      "LevelUpOuterCyl",
      { height: LVL_PILLAR_H, diameterTop: 7.5, diameterBottom: 14, tessellation: 10, cap: Mesh.NO_CAP },
      scene
    );
    outerCyl.material = sharedLvlOuterMat;
    outerCyl.isPickable = false;

    const coreCyl = MeshBuilder.CreateCylinder(
      "LevelUpCoreCyl",
      { height: LVL_PILLAR_H, diameterTop: 2.8, diameterBottom: 6, tessellation: 8, cap: Mesh.NO_CAP },
      scene
    );
    coreCyl.material = sharedLvlCoreMat;
    coreCyl.isPickable = false;

    const flareCone = MeshBuilder.CreateCylinder(
      "LevelUpFlareCone",
      { height: 14, diameterTop: 21, diameterBottom: 6, tessellation: 10, cap: Mesh.NO_CAP },
      scene
    );
    flareCone.material = sharedLvlFlareMat;
    flareCone.isPickable = false;
    flareCone.isVisible = false;

    const ring1 = makeGroundRing("LevelUpRing1", "#ffe87a", 6.5);
    const ring2 = makeGroundRing("LevelUpRing2", "#ffffff", 4.8);
    return { outerCyl, coreCyl, flareCone, ring1, ring2 };
  }

  function releaseLvlPillar(p: LvlPillarMeshSet) {
    p.outerCyl.isVisible = false;
    p.coreCyl.isVisible = false;
    p.flareCone.isVisible = false;
    p.ring1.isVisible = false;
    p.ring2.isVisible = false;
    p.outerCyl.setEnabled(false);
    p.coreCyl.setEnabled(false);
    p.flareCone.setEnabled(false);
    p.ring1.setEnabled(false);
    p.ring2.setEnabled(false);
    lvlPillarPool.push({
      outerCyl: p.outerCyl,
      coreCyl: p.coreCyl,
      flareCone: p.flareCone,
      ring1: p.ring1,
      ring2: p.ring2,
    });
  }

  function hideFastLvlQuad() {
    fastLvlAnim = null;
    fastBeamMesh.isVisible = false;
    fastRingMesh.isVisible = false;
    fastBeamMesh.setEnabled(false);
    fastRingMesh.setEnabled(false);
  }

  let lastLevelUpAt = -20;
  let fastLevelStreak = 0;
  let lastFastLevelSfxAt = -20;

  function clearLevelUpVfx() {
    scheduledLvlCasts.length = 0;
    while (activeLvlPillars.length) releaseLvlPillar(activeLvlPillars.pop()!);
    hideFastLvlQuad();
    if (smiteFlashRaf1) { cancelAnimationFrame(smiteFlashRaf1); smiteFlashRaf1 = 0; }
    if (smiteFlashRaf2) { cancelAnimationFrame(smiteFlashRaf2); smiteFlashRaf2 = 0; }
    lastSmiteFlashAt = -10;
    lastLevelUpAt = -20;
    fastLevelStreak = 0;
    lastFastLevelSfxAt = -20;
    smiteFlashEl.style.transition = "none";
    smiteFlashEl.style.opacity = "0";
  }

  function clearGraceReviveVfx() {
    graceAnim = null;
    graceRedRing.isVisible = false;
    graceFeatherEl.hidden = true;
    if (graceFlashRaf1) { cancelAnimationFrame(graceFlashRaf1); graceFlashRaf1 = 0; }
    if (graceFlashRaf2) { cancelAnimationFrame(graceFlashRaf2); graceFlashRaf2 = 0; }
    graceFlashEl.style.transition = "none";
    graceFlashEl.style.opacity = "0";
  }

  function spawnOneLevelUpPillar(ox: number, oz: number, castIndex: number) {
    if (activeLvlPillars.length >= MAX_CONCURRENT_LVL_PILLARS) {
      releaseLvlPillar(activeLvlPillars.shift()!);
    }
    const meshes = acquireLvlPillarSet();
    activeLvlPillars.push({
      born: state.time,
      dur: 1.15,
      impacted: false,
      castIndex,
      ox,
      oz,
      ...meshes,
    });

    sfx.play("level_thunder", 0.92 + Math.min(0.08, castIndex * 0.02));
    if (castIndex === 0) {
      sfx.play("level_holy");
      sfx.play("level_choir");
      triggerSmiteOverlayPulse(0.22, 0.7);
      spawnFloatingText(state.hero.x, 54, state.hero.z, `LEVEL ${state.level}!`, "crit");
    }
    state.shakeMag = Math.max(state.shakeMag, 1.8);
  }

  function triggerFastLevelQuad() {
    // Cancel/recycle full 3D cylinders when switching into rapid multi-leveling single-quad mode
    scheduledLvlCasts.length = 0;
    while (activeLvlPillars.length) releaseLvlPillar(activeLvlPillars.pop()!);

    fastBeamMesh.setEnabled(true);
    fastBeamMesh.isVisible = true;
    fastRingMesh.setEnabled(true);
    fastRingMesh.isVisible = true;
    fastLvlAnim = { born: state.time, dur: 0.68 };

    if (state.time - lastFastLevelSfxAt >= 0.36) {
      lastFastLevelSfxAt = state.time;
      sfx.play("level_holy", 0.85);
      sfx.play("equip_gear", 0.62);
    }
    spawnFloatingText(state.hero.x, 54, state.hero.z, `LEVEL ${state.level}!`, "crit");
  }

  function triggerLevelUpVfx(levelsGained = 1) {
    const now = state.time;
    if (now < lastLevelUpAt) {
      lastLevelUpAt = -20;
      fastLevelStreak = 0;
    }
    const dtSinceLast = now - lastLevelUpAt;
    if (dtSinceLast <= 4.5) {
      fastLevelStreak += Math.max(1, levelsGained | 0);
    } else {
      fastLevelStreak = Math.max(0, (levelsGained | 0) - 1);
    }
    lastLevelUpAt = now;

    // Fast-Leveling Detector: ONLY switch to the single lightweight 2D quad when rapid multi-leveling occurs
    // (multiple level-ups within 4.5s or gaining 2+ levels in a single burst). Normal level-ups keep the full staggered 3D cylinders!
    if (fastLevelStreak >= 2 || levelsGained >= 2) {
      triggerFastLevelQuad();
      return;
    }

    hideFastLvlQuad();
    const count = Math.max(1, Math.min(6, state.level));
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count - 1)) * Math.PI * 2 + Math.random() * 0.4;
      const dist = i === 0 ? 0 : 4 + (i % 3) * 2.5;
      scheduledLvlCasts.push({
        at: now + i * 0.22,
        index: i,
        total: count,
        ox: Math.cos(ang) * dist,
        oz: Math.sin(ang) * dist,
      });
    }
  }

  function triggerShrineSignVfx(altarX: number, altarZ: number, heroX: number, heroZ: number, stepIdx: number) {
    const ay = height(altarX, altarZ);
    const hy = height(heroX, heroZ);
    const scale = 1 + stepIdx * 0.16;
    spawnAbilityRing(altarX, altarZ, 8, Math.round(34 * scale), 0.42, "#ffe57a", 2.8, 0, 0.85, 1.4);
    spawnAbilityRing(heroX, heroZ, 8, Math.round(28 * scale), 0.38, "#fff2b2", -2.2, 0.04, 0.72, 1.4);
    spawnFlashCard(altarX, ay + 24, altarZ, Math.round(22 * scale), 0.32, "#fff3b8", 1.25, stepIdx * 0.6, 2.0);
    spawnAbilityStreak({
      x0: altarX,
      y0: ay + 22,
      z0: altarZ - 1.5,
      x1: heroX,
      y1: hy + 20,
      z1: heroZ - 1.5,
      length: 34,
      thickness: 6,
      angleZ: Math.atan2(-(heroZ - altarZ) * Math.SQRT1_2, heroX - altarX),
      dur: 0.28,
      colorHex: "#ffe680",
      growLength: 0.25,
      peakAlpha: 0.85,
    });
    spawnBurst(altarX, altarZ, new Color4(1, 0.9, 0.45, 1), 14, 14, new Color4(1, 0.99, 0.86, 1), true);
  }

  function triggerShrineFailVfx(altarX: number, altarZ: number) {
    const ay = height(altarX, altarZ);
    spawnAbilityRing(altarX, altarZ, 12, 42, 0.36, "#c9463c", -1.4, 0, 0.7, 1.3);
    spawnFlashCard(altarX, ay + 20, altarZ, 20, 0.26, "#ff6859", 1.05, 0, -1.6);
    spawnBurst(altarX, altarZ, new Color4(0.55, 0.52, 0.48, 0.85), 16, 14, new Color4(0.85, 0.28, 0.24, 0.9), true);
  }

  function triggerShrineBlessingVfx(
    altarX: number,
    altarZ: number,
    heroX: number,
    heroZ: number,
    buffId: "prayer_ward" | "prayer_fortune" | "prayer_zeal"
  ) {
    const ay = height(altarX, altarZ);
    const hy = height(heroX, heroZ);

    if (buffId === "prayer_ward") {
      // Blessing of Iron: Sanctuary fortress ward rings + 4 rising silver-cyan shield pillars
      spawnAbilityRing(heroX, heroZ, 12, 86, 0.66, "#8fd4ff", 1.6, 0, 0.96, 1.5);
      spawnAbilityRing(heroX, heroZ, 10, 52, 0.72, "#ffffff", -1.2, 0.12, 0.88, 1.7);
      spawnAbilityRing(altarX, altarZ, 10, 62, 0.58, "#b8e4ff", 1.4, 0, 0.9, 1.4);
      const pillarOffsets = [
        [-14, 0],
        [14, 0],
        [0, -10],
        [0, 10],
      ] as const;
      pillarOffsets.forEach(([ox, oz], idx) => {
        spawnAbilityStreak({
          x0: heroX + ox,
          y0: hy + 18,
          z0: heroZ + oz - 2,
          y1: hy + 52,
          length: 58,
          thickness: 9,
          angleZ: Math.PI / 2,
          dur: 0.62,
          colorHex: idx % 2 === 0 ? "#a6dcff" : "#eaf6ff",
          delay: idx * 0.05,
          growLength: 0.3,
          peakAlpha: 0.92,
        });
      });
      spawnFlashCard(heroX, hy + 22, heroZ, 36, 0.42, "#d8f0ff", 1.45, 0, 1.4);
      spawnFlashCard(altarX, ay + 24, altarZ, 30, 0.36, "#a8dbff", 1.35, Math.PI / 4, -1.6);
      spawnBurst(altarX, altarZ, new Color4(0.66, 0.87, 1, 1), 22, 18, new Color4(1, 1, 1, 1), true);
      const ps = acquirePooledParticles(burstPool, true);
      if (ps) {
        (ps.emitter as InstanceType<typeof V>).set(heroX, hy + 6, heroZ - 2);
        ps.minEmitBox.set(-14, 0, -6);
        ps.maxEmitBox.set(14, 8, 6);
        ps.direction1.set(-6, 36, -4);
        ps.direction2.set(6, 72, 4);
        ps.minEmitPower = 0.7;
        ps.maxEmitPower = 1.35;
        ps.gravity.set(0, -6, 0);
        ps.minSize = 2.0;
        ps.maxSize = 4.6;
        ps.minLifeTime = 0.36;
        ps.maxLifeTime = 0.72;
        ps.color1.set(0.62, 0.88, 1, 1);
        ps.color2.set(0.95, 0.99, 1, 1);
        ps.colorDead.set(0.45, 0.75, 0.98, 0);
        ps.blendMode = ParticleSystem.BLENDMODE_ADD;
        startOneShotParticles(ps, 34, burstPool);
      }
      triggerSmiteOverlayPulse(0.18, 0.45);
      state.shakeMag = Math.max(state.shakeMag, 1.8);
      return;
    }

    if (buffId === "prayer_fortune") {
      // Blessing of Fortune: Celestial golden halo rings + sun-ray link + radiant treasure star fountain
      spawnAbilityRing(heroX, heroZ, 10, 76, 0.56, "#ffe46b", 3.6, 0, 0.98, 1.5);
      spawnAbilityRing(heroX, heroZ, 14, 102, 0.7, "#fff5bd", -2.8, 0.1, 0.86, 1.6);
      spawnAbilityRing(altarX, altarZ, 10, 64, 0.58, "#f7be38", 3.0, 0, 0.92, 1.4);
      spawnAbilityStreak({
        x0: altarX,
        y0: ay + 24,
        z0: altarZ - 2,
        x1: heroX,
        y1: hy + 22,
        z1: heroZ - 2,
        length: 48,
        thickness: 12,
        angleZ: Math.atan2(-(heroZ - altarZ) * Math.SQRT1_2, heroX - altarX),
        dur: 0.42,
        colorHex: "#ffe675",
        growLength: 0.35,
        peakAlpha: 0.95,
      });
      spawnFlashCard(heroX, hy + 24, heroZ, 30, 0.46, "#ffffff", 1.4, 0, 2.4);
      spawnFlashCard(heroX, hy + 24, heroZ + 0.1, 42, 0.54, "#ffe46b", 1.55, Math.PI / 4, -2.0);
      spawnFlashCard(heroX, hy + 1.4, heroZ, 36, 0.52, "#f5be36", 1.6, 0, 1.8, true);
      spawnFlashCard(altarX, ay + 26, altarZ, 34, 0.44, "#fff29e", 1.4, Math.PI / 8, 2.2);
      spawnBurst(altarX, altarZ, new Color4(1, 0.88, 0.32, 1), 24, 18, new Color4(1, 0.99, 0.86, 1), true);
      const ps = acquirePooledParticles(burstPool, true);
      if (ps) {
        (ps.emitter as InstanceType<typeof V>).set(heroX, hy + 14, heroZ - 2);
        ps.minEmitBox.set(-10, -2, -4);
        ps.maxEmitBox.set(10, 10, 4);
        ps.direction1.set(-28, 34, -16);
        ps.direction2.set(28, 76, 16);
        ps.minEmitPower = 0.85;
        ps.maxEmitPower = 1.6;
        ps.gravity.set(0, -34, 0);
        ps.minSize = 2.2;
        ps.maxSize = 5.0;
        ps.minLifeTime = 0.38;
        ps.maxLifeTime = 0.76;
        ps.color1.set(1, 0.88, 0.24, 1);
        ps.color2.set(1, 0.99, 0.86, 1);
        ps.colorDead.set(1, 0.72, 0.12, 0);
        ps.blendMode = ParticleSystem.BLENDMODE_ADD;
        startOneShotParticles(ps, 36, burstPool);
      }
      triggerSmiteOverlayPulse(0.24, 0.55);
      state.shakeMag = Math.max(state.shakeMag, 1.6);
      return;
    }

    // Blessing of Zeal: Sacred flame whirlwind vortex + blazing vertical pillar + molten ember burst
    spawnWhirlwindArc(heroX, heroZ, 32, 0, 9.5, "#ff7b29", 0.48, 0);
    spawnWhirlwindArc(heroX, heroZ, 40, Math.PI, -8.5, "#ffd44d", 0.52, 0.1);
    spawnWhirlwindArc(heroX, heroZ, 26, Math.PI * 0.5, 11.0, "#ff4a1c", 0.44, 0.2);
    spawnAbilityRing(heroX, heroZ, 12, 88, 0.56, "#ff7824", 4.2, 0, 0.96, 1.5);
    spawnAbilityRing(heroX, heroZ, 10, 62, 0.52, "#ffe066", -3.4, 0.14, 0.88, 1.7);
    spawnAbilityRing(altarX, altarZ, 10, 58, 0.48, "#ff681f", 3.5, 0, 0.9, 1.4);
    spawnAbilityStreak({
      x0: heroX,
      y0: hy + 20,
      z0: heroZ - 2.4,
      y1: hy + 56,
      length: 74,
      thickness: 18,
      angleZ: Math.PI / 2,
      dur: 0.56,
      colorHex: "#ff6e1f",
      growLength: 0.4,
      peakAlpha: 0.95,
    });
    spawnAbilityStreak({
      x0: heroX,
      y0: hy + 22,
      z0: heroZ - 2.6,
      y1: hy + 60,
      length: 66,
      thickness: 8,
      angleZ: Math.PI / 2,
      dur: 0.48,
      colorHex: "#fff2a6",
      growLength: 0.35,
      peakAlpha: 1,
    });
    spawnFlashCard(heroX, hy + 22, heroZ, 36, 0.38, "#ff9933", 1.5, 0, 3.2);
    spawnFlashCard(heroX, hy + 22, heroZ + 0.1, 24, 0.32, "#fff4b0", 1.35, Math.PI / 4, -2.6);
    spawnFlashCard(altarX, ay + 24, altarZ, 30, 0.36, "#ff7b29", 1.35, 0, 2.5);
    spawnBurst(altarX, altarZ, new Color4(1, 0.48, 0.14, 1), 22, 18, new Color4(1, 0.88, 0.38, 1), true);
    const ps = acquirePooledParticles(burstPool, true);
    if (ps) {
      (ps.emitter as InstanceType<typeof V>).set(heroX, hy + 8, heroZ - 2);
      ps.minEmitBox.set(-12, 0, -5);
      ps.maxEmitBox.set(12, 10, 5);
      ps.direction1.set(-18, 44, -10);
      ps.direction2.set(18, 88, 10);
      ps.minEmitPower = 0.8;
      ps.maxEmitPower = 1.55;
      ps.gravity.set(0, -14, 0);
      ps.minSize = 2.0;
      ps.maxSize = 4.8;
      ps.minLifeTime = 0.32;
      ps.maxLifeTime = 0.66;
      ps.color1.set(1, 0.42, 0.12, 1);
      ps.color2.set(1, 0.9, 0.36, 1);
      ps.colorDead.set(0.95, 0.2, 0.05, 0);
      ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      startOneShotParticles(ps, 36, burstPool);
    }
    triggerSmiteOverlayPulse(0.25, 0.5);
    state.shakeMag = Math.max(state.shakeMag, 2.4);
  }

  function triggerGraceReviveVfx() {
    graceAnim = { born: state.time, dur: 1.45, landed: false, wx: state.hero.x, wz: state.hero.z };
    graceRedRing.isVisible = true;
    graceFeatherEl.hidden = false;
    state.shakeMag = Math.max(state.shakeMag, 4.0);
    pulseScreenOverlay(graceFlashEl, 0.86, 0.9, false);
    const y = height(state.hero.x, state.hero.z);
    spawnFlashCard(state.hero.x, y + 22, state.hero.z, 26, 0.42, "#ff3636", 1.5, 0, 2.2);
    spawnFlashCard(state.hero.x, y + 22, state.hero.z + 0.1, 34, 0.52, "#ff7878", 1.6, Math.PI / 4, -1.7);
    spawnFlashCard(state.hero.x, y + 1.2, state.hero.z, 32, 0.55, "#e61919", 1.75, 0, 1.4, true);
    spawnBurst(state.hero.x, state.hero.z, new Color4(1, 0.16, 0.16, 1), 40, 24, new Color4(1, 0.52, 0.42, 1), true);
    spawnFloatingText(state.hero.x, 48, state.hero.z, "GRACE!", "hurt");
  }

  function triggerSmiteScreenFlash() {
    triggerSmiteOverlayPulse(0.92, 0.55);
  }

  function prewarmVfx(): () => void {
    const warmText = acquireCombatText();
    warmText.mesh.position.set(state.hero.x, 30, state.hero.z);
    warmText.mat.alpha = 0.01;
    const warmFlash = acquireFlash();
    warmFlash.mesh.position.set(state.hero.x, 20, state.hero.z);
    warmFlash.mat.alpha = 0.01;
    const warmSwoosh = acquireSwoosh();
    warmSwoosh.mesh.position.set(state.hero.x, 20, state.hero.z);
    warmSwoosh.mat.alpha = 0.01;
    const warmPillar = acquireLvlPillarSet();
    warmPillar.outerCyl.position.set(state.hero.x, 190, state.hero.z);
    warmPillar.coreCyl.position.set(state.hero.x, 190, state.hero.z);
    warmPillar.flareCone.position.set(state.hero.x, 7, state.hero.z);
    warmPillar.flareCone.isVisible = true;
    warmPillar.outerCyl.visibility = 0.01;
    warmPillar.coreCyl.visibility = 0.01;
    warmPillar.flareCone.visibility = 0.01;
    fastBeamMesh.setEnabled(true);
    fastBeamMesh.isVisible = true;
    fastBeamMesh.position.set(state.hero.x, LVL_BEAM_H * LVL_BEAM_INV_SLOPE * 0.5, state.hero.z);
    fastBeamMesh.scaling.set(1, LVL_BEAM_INV_SLOPE, 1);
    fastBeamMesh.visibility = 0.01;
    return () => {
      warmText.mesh.isVisible = false;
      combatTextPool.push(warmText);
      warmFlash.mesh.isVisible = false;
      flashPool.push(warmFlash);
      warmSwoosh.mesh.isVisible = false;
      swooshPool.push(warmSwoosh);
      releaseLvlPillar(warmPillar);
      hideFastLvlQuad();
    };
  }

  function tickVfx(dt: number) {
    const { hero, time } = state;

    if (state.goldShotsOn && hero.hp > 0) {
      gsAuraRing.isVisible = true;
      gsAuraRing.position.set(hero.x, height(hero.x, hero.z) + 0.6, hero.z);
      const pulse = 0.92 + Math.sin(time * 12) * 0.14;
      gsAuraRing.scaling.set(pulse, pulse, pulse);
    } else {
      gsAuraRing.isVisible = false;
    }

    for (let i = activeFlashes.length - 1; i >= 0; i--) {
      const fl = activeFlashes[i];
      if (time < fl.born) {
        fl.mesh.isVisible = false;
        continue;
      }
      fl.mesh.isVisible = true;
      const age = (time - fl.born) / fl.dur;
      if (age >= 1) {
        fl.mesh.isVisible = false;
        flashPool.push({ mesh: fl.mesh, mat: fl.mat });
        activeFlashes.splice(i, 1);
      } else {
        const s = fl.baseSize * (0.55 + age * fl.maxScale);
        fl.mesh.scaling.set(s, s, 1);
        fl.mesh.rotation.z += fl.rotSpeed * dt;
        fl.mat.alpha = Math.max(0, 1 - age * age);
      }
    }

    for (let i = activeSwooshes.length - 1; i >= 0; i--) {
      const sw = activeSwooshes[i];
      if (time < sw.born) {
        sw.mesh.isVisible = false;
        continue;
      }
      sw.mesh.isVisible = true;
      const age = (time - sw.born) / sw.dur;
      if (age >= 1) {
        sw.mesh.isVisible = false;
        swooshPool.push({ mesh: sw.mesh, mat: sw.mat });
        activeSwooshes.splice(i, 1);
      } else {
        const s = sw.baseScale * (0.78 + age * 0.42);
        sw.mesh.scaling.x = s;
        sw.mesh.scaling.y = sw.flipY * s;
        sw.mesh.rotation.z += sw.spinSpeed * dt;
        sw.mat.alpha = Math.max(0, (1 - age) * (1 - age) * 0.92);
      }
    }

    for (let i = activeAbilityRings.length - 1; i >= 0; i--) {
      const rg = activeAbilityRings[i];
      if (time < rg.born) {
        rg.mesh.isVisible = false;
        continue;
      }
      rg.mesh.isVisible = true;
      const age = (time - rg.born) / rg.dur;
      if (age >= 1) {
        rg.mesh.isVisible = false;
        abilityRingPool.push({ mesh: rg.mesh, mat: rg.mat });
        activeAbilityRings.splice(i, 1);
      } else {
        const easeOut = 1 - (1 - age) * (1 - age);
        const s = rg.startSize + (rg.endSize - rg.startSize) * easeOut;
        rg.mesh.scaling.set(s, s, 1);
        rg.mesh.rotation.y += rg.spinSpeed * dt;
        rg.mat.alpha = Math.max(0, (1 - age * age) * rg.peakAlpha);
      }
    }

    for (let i = activeStreaks.length - 1; i >= 0; i--) {
      const st = activeStreaks[i];
      if (time < st.born) {
        st.mesh.isVisible = false;
        continue;
      }
      st.mesh.isVisible = true;
      const age = (time - st.born) / st.dur;
      if (age >= 1) {
        st.mesh.isVisible = false;
        streakPool.push({ mesh: st.mesh, mat: st.mat });
        activeStreaks.splice(i, 1);
      } else {
        const moveK = 1 - Math.pow(1 - age, 1.5);
        st.mesh.position.set(st.x0 + st.dx * moveK, st.y0 + st.dy * moveK, st.z0 + st.dz * moveK);
        const lenScale = 1 + age * st.growLength;
        const thickScale = Math.max(0.25, 1.15 - age * 0.85);
        st.mesh.scaling.set(st.length * lenScale, st.thickness * thickScale, 1);
        st.mat.alpha = Math.max(0, (1 - age * age) * st.peakAlpha);
      }
    }

    for (let i = activeCombatTexts.length - 1; i >= 0; i--) {
      const ct = activeCombatTexts[i];
      const age = (time - ct.born) / ct.dur;
      if (age >= 1) {
        ct.mergeTarget = null;
        ct.calloutText = null;
        ct.dirty = false;
        ct.mesh.isVisible = false;
        combatTextPool.push({ mesh: ct.mesh, mat: ct.mat, tex: ct.tex });
        activeCombatTexts.splice(i, 1);
      } else {
        if (ct.dirty && canUploadDynamicText()) {
          bindCombatTextTex(ct.mat, ct.tex);
          drawCombatTextTexture(ct.tex, formatMergedDamageText(ct), ct.kind);
          ct.dirty = false;
        }
        ct.vy += ct.gravity * dt;
        ct.x += ct.vx * dt;
        ct.y += ct.vy * dt;
        ct.z += ct.vz * dt;
        ct.mesh.position.set(ct.x, ct.y, ct.z);
        let s = 1;
        const startScale = ct.mergeCount > 0 ? 0.88 : 0.4;
        if (age < 0.16) {
          const k = age / 0.16;
          s = startScale + k * (ct.peakScale - startScale);
        } else if (age < 0.34) {
          const k = (age - 0.16) / 0.18;
          s = ct.peakScale - k * (ct.peakScale - 1.0);
        } else {
          s = 1.0 - Math.max(0, (age - 0.72) / 0.28) * 0.16;
        }
        const scaled = s * ct.sizeMult;
        ct.mesh.scaling.set(scaled, scaled, 1);
        ct.mesh.rotation.z = ct.tilt * Math.max(0, 1 - age * 1.4);
        ct.mat.alpha = age > 0.7 ? Math.max(0, 1 - (age - 0.7) / 0.3) : ct.mergeCount > 0 ? 1 : Math.min(1, age * 10);
      }
    }

    for (let i = scheduledLvlCasts.length - 1; i >= 0; i--) {
      if (time >= scheduledLvlCasts[i].at) {
        const sc = scheduledLvlCasts[i];
        scheduledLvlCasts.splice(i, 1);
        spawnOneLevelUpPillar(sc.ox, sc.oz, sc.index);
      }
    }

    const halfPillarH = LVL_PILLAR_H * 0.5;
    for (let i = activeLvlPillars.length - 1; i >= 0; i--) {
      const p = activeLvlPillars[i];
      const age = (time - p.born) / p.dur;
      const px = hero.x + p.ox;
      const pz = hero.z + p.oz;
      const hy = height(px, pz);
      if (age >= 1) {
        releaseLvlPillar(p);
        activeLvlPillars.splice(i, 1);
      } else {
        const impactT = 0.18;
        if (age < impactT) {
          const dropK = age / impactT;
          const baseLift = (1 - dropK) * 110;
          p.outerCyl.position.set(px, hy + halfPillarH + baseLift, pz);
          p.coreCyl.position.set(px, hy + halfPillarH + baseLift, pz);
          p.outerCyl.scaling.set(0.32 + dropK * 0.48, 1, 0.32 + dropK * 0.48);
          p.coreCyl.scaling.set(0.28 + dropK * 0.52, 1, 0.28 + dropK * 0.52);
          p.outerCyl.rotation.y += 1.6 * dt;
          p.coreCyl.rotation.y -= 2.4 * dt;
          p.outerCyl.visibility = Math.min(0.55, dropK * 0.74);
          p.coreCyl.visibility = Math.min(0.64, dropK * 0.85);
        } else {
          if (!p.impacted) {
            p.impacted = true;
            state.shakeMag = Math.max(state.shakeMag, 2.2);
            if (p.castIndex === 0 || p.castIndex % 2 === 0) {
              const rise = acquirePooledParticles(burstPool, true);
              if (rise) {
                (rise.emitter as InstanceType<typeof V>).set(px, hy + 3, pz);
                rise.minEmitBox.set(-6, 0, -5);
                rise.maxEmitBox.set(6, 10, 5);
                rise.direction1.set(-5, 48, -5);
                rise.direction2.set(5, 92, 5);
                rise.minEmitPower = 0.85;
                rise.maxEmitPower = 1.45;
                rise.gravity.set(0, 0, 0);
                rise.minSize = 1.4;
                rise.maxSize = 3.2;
                rise.minLifeTime = 0.35;
                rise.maxLifeTime = 0.72;
                rise.color1.set(1, 0.92, 0.38, 0.72);
                rise.color2.set(1, 1, 0.96, 0.72);
                rise.colorDead.set(1, 0.78, 0.15, 0);
                rise.blendMode = ParticleSystem.BLENDMODE_ADD;
                startOneShotParticles(rise, 16, burstPool);
              }
              spawnFlashCard(px, hy + 1.2, pz, 14, 0.48, "#ffd54a", 2.0, 0, 1.4, true);
            }
            if (p.castIndex === 0) {
              spawnBurst(px, pz, new Color4(1, 0.88, 0.32, 0.7), 16, 12, new Color4(1, 1, 1, 0.7), true);
            }
          }
          const expK = (age - impactT) / (1 - impactT);
          const easeOut = 1 - Math.pow(1 - expK, 2);
          const fade = Math.max(0, 1 - expK * expK);

          p.flareCone.isVisible = true;
          p.outerCyl.position.set(px, hy + halfPillarH, pz);
          p.coreCyl.position.set(px, hy + halfPillarH, pz);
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
          p.outerCyl.visibility = fade * 0.55;
          p.coreCyl.visibility = Math.max(0, 1 - expK * 1.35) * 0.64;
          p.flareCone.visibility = fade * 0.59;

          p.ring1.isVisible = true;
          p.ring1.position.set(px, hy + 1.0, pz);
          const ringS = 0.6 + easeOut * 2.6;
          p.ring1.scaling.set(ringS, ringS, ringS);
          p.ring1.visibility = fade * 0.67;

          p.ring2.isVisible = true;
          p.ring2.position.set(px, hy + 1.3, pz);
          const ring2S = 0.4 + Math.max(0, easeOut - 0.12) * 2.2;
          p.ring2.scaling.set(ring2S, ring2S, ring2S);
          p.ring2.visibility = Math.max(0, 1 - expK * 1.15) * 0.67;
        }
      }
    }

    if (fastLvlAnim) {
      const fAge = (time - fastLvlAnim.born) / fastLvlAnim.dur;
      if (fAge >= 1) {
        hideFastLvlQuad();
      } else {
        const hy = height(hero.x, hero.z);
        const halfBeamH = LVL_BEAM_H * LVL_BEAM_INV_SLOPE * 0.5;
        const easeOut = 1 - Math.pow(1 - fAge, 2);
        const fade = Math.max(0, 1 - fAge * fAge);
        fastBeamMesh.position.set(hero.x, hy + halfBeamH, hero.z - 1.0);
        fastBeamMesh.scaling.set(1.0 + easeOut * 1.15, LVL_BEAM_INV_SLOPE, 1);
        fastBeamMesh.visibility = fade * 0.48;
        fastRingMesh.position.set(hero.x, hy + 1.0, hero.z);
        const rS = 0.6 + easeOut * 2.4;
        fastRingMesh.scaling.set(rS, rS, rS);
        fastRingMesh.visibility = fade * 0.58;
      }
    }

    if (graceAnim) {
      const age = (time - graceAnim.born) / graceAnim.dur;
      const hy = height(hero.x, hero.z);
      if (age >= 1) {
        clearGraceReviveVfx();
      } else {
        graceRedRing.isVisible = true;
        graceRedRing.position.set(hero.x, hy + 1.0, hero.z);
        const rScale = 0.65 + age * 2.3;
        graceRedRing.scaling.set(rScale, rScale, rScale);
        graceRedRing.visibility = Math.max(0, 1 - age);

        const rect = viewport.getBoundingClientRect();
        const dx = hero.x - state.lastCamX;
        const dy = (hero.z - state.lastCamZ) * Math.SQRT1_2 + 28 * Math.SQRT1_2;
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
          spawnBurst(hero.x, hero.z, new Color4(1, 0.2, 0.2, 1), 28, 18, new Color4(1, 0.65, 0.55, 1), true);
        }
      }
    }

    const moveRingPos = state.atCamp ? state.campTarget : state.steerTarget;
    if (moveRingPos && state.mode === "play" && hero.hp > 0) {
      steerRing.isVisible = true;
      steerRing.position.set(moveRingPos.x, height(moveRingPos.x, moveRingPos.z) + 0.5, moveRingPos.z);
      const pulse = 0.85 + Math.sin(time * 10) * 0.12;
      steerRing.scaling.set(pulse, pulse, pulse);
    } else {
      steerRing.isVisible = false;
    }

    if (state.priorityTarget && state.priorityTarget.hp > 0) {
      focusRing.isVisible = true;
      focusRing.position.set(state.priorityTarget.x, height(state.priorityTarget.x, state.priorityTarget.z) + 0.5, state.priorityTarget.z);
      const pulse = 0.92 + Math.sin(time * 8) * 0.1;
      focusRing.scaling.set(pulse, pulse, pulse);
    } else {
      focusRing.isVisible = false;
    }

    // Slice 11: Live 3D Fishing Bobber, Curved Line, Bite '!' & Catch Haul Leap
    const fc = state.fishingCast;
    if (fc && hero.hp > 0) {
      const dtPhase = Math.max(0, time - fc.phaseAt);
      let bx = fc.bobberX;
      let bz = fc.bobberZ;
      let by = 1.6;
      const tipX = fc.rodTipX || hero.x;
      const tipY = fc.rodTipY || 36;
      const tipZ = fc.rodTipZ || hero.z;

      if (fc.phase === "cast") {
        const p = Math.min(1, dtPhase / 0.32);
        bx = tipX + (fc.targetX - tipX) * p;
        bz = tipZ + (fc.targetZ - tipZ) * p;
        by = tipY * (1 - p) + 1.6 * p + Math.sin(p * Math.PI) * 28;
      } else if (fc.phase === "wait") {
        // Gentle Stardew pond bobbing + occasional subtle pre-bite nibble dips
        const nibble = Math.pow(Math.max(0, Math.sin(dtPhase * 4.6)), 12);
        by = 1.8 + Math.sin(time * 4.0) * 1.15 - nibble * 1.7;
      } else if (fc.phase === "bite") {
        by = -1.4 + Math.sin(time * 32) * 2.3;
        bx += Math.sin(time * 24) * 2.4;
      } else if (fc.phase === "reel") {
        const pull = 0.14 + fc.tension * 0.22;
        bx = fc.targetX + Math.sin(time * 14) * (4 + fc.tension * 5) + (hero.x - fc.targetX) * pull * 0.25;
        bz = fc.targetZ + Math.cos(time * 11) * (3 + fc.tension * 4) + (hero.z - fc.targetZ) * pull * 0.25;
        by = 0.8 + Math.sin(time * 22) * 1.5;
      } else {
        by = 10 + dtPhase * 42;
      }

      bobberMesh.isVisible = fc.phase !== "land";
      bobberMesh.position.set(bx, Math.max(0.5, by + 4), bz);
      bobberRing.isVisible = fc.phase === "wait" || fc.phase === "bite" || fc.phase === "reel";
      if (bobberRing.isVisible) {
        const rp = (time * (fc.phase === "reel" ? 2.4 : fc.phase === "bite" ? 3.2 : 0.95)) % 1;
        const sc = 0.45 + rp * (fc.phase === "wait" ? 1.05 : 1.45);
        bobberRing.position.set(bx, 0.25, bz);
        bobberRing.scaling.set(sc, sc, sc);
      }

      biteBangMesh.isVisible = fc.phase === "bite";
      if (biteBangMesh.isVisible) {
        const pop =
          dtPhase < 0.16
            ? 0.65 + Math.sin((dtPhase / 0.16) * Math.PI * 0.75) * 0.72
            : 1.0 + Math.sin(dtPhase * 20) * 0.06;
        biteBangMesh.scaling.set(pop, pop * Math.SQRT2, 1);
        biteBangMesh.position.set(bx, 26 + Math.abs(Math.sin(dtPhase * 16)) * 5, bz);
      }

      // Curved catenary fishing line ribbon from rod tip -> bobber
      fishLineMesh.isVisible = fc.phase !== "land";
      if (fishLineMesh.isVisible) {
        const sag = fc.phase === "reel" ? 3 * (1 - fc.tension) : fc.phase === "bite" ? 2 : 11;
        const halfW = 0.65;
        for (let s = 0; s <= LINE_SEGS; s++) {
          const u = s / LINE_SEGS;
          const lx = tipX + (bx - tipX) * u;
          const lz = tipZ + (bz - tipZ) * u;
          const ly = tipY + (Math.max(1.5, by + 3) - tipY) * u - Math.sin(u * Math.PI) * sag;
          const pi = s * 6;
          linePos[pi] = lx - halfW;
          linePos[pi + 1] = ly;
          linePos[pi + 2] = lz;
          linePos[pi + 3] = lx + halfW;
          linePos[pi + 4] = ly;
          linePos[pi + 5] = lz;
        }
        fishLineMesh.updateVerticesData("position", linePos, false, false);
        fishLineMesh.refreshBoundingInfo();
      }
    } else {
      bobberMesh.isVisible = false;
      bobberRing.isVisible = false;
      biteBangMesh.isVisible = false;
      fishLineMesh.isVisible = false;
    }

    if (catchArcAnim) {
      const p = (time - catchArcAnim.born) / catchArcAnim.dur;
      if (p >= 1) {
        catchArcAnim = null;
        catchArcMesh.isVisible = false;
      } else {
        const ax = catchArcAnim.x0 + (catchArcAnim.x1 - catchArcAnim.x0) * p;
        const az = catchArcAnim.z0 + (catchArcAnim.z1 - catchArcAnim.z0) * p;
        const ay = 6 + Math.sin(p * Math.PI) * 58 + p * 18;
        catchArcMesh.position.set(ax, ay, az);
        catchArcMesh.rotation.z = (1 - p) * 0.45 * Math.sin(p * Math.PI * 3);
        catchArcMesh.isVisible = true;
      }
    }
  }

  function spawnWaterSplash(x: number, z: number, intensity = 1): void {
    const count = Math.max(6, Math.round(10 * intensity));
    spawnBurst(
      x,
      z,
      new Color4(0.84, 0.93, 0.94, 0.95),
      count,
      11 + intensity * 6,
      new Color4(0.56, 0.78, 0.82, 0.85)
    );
    spawnAbilityRing(x, z, 8, 18 + intensity * 12, 0.38, "#cde6e8", 0, 0, 0.78, 0.5);
  }

  function triggerFishingCatchArc(x0: number, z0: number, x1: number, z1: number, iconUrl: string): void {
    if (catchArcTex) {
      catchArcTex.dispose();
      catchArcTex = null;
    }
    catchArcTex = new Texture(iconUrl, scene, true, true, Texture.NEAREST_SAMPLINGMODE);
    catchArcTex.hasAlpha = true;
    catchArcMat.diffuseTexture = catchArcTex;
    catchArcMat.useAlphaFromDiffuseTexture = true;
    catchArcAnim = { born: state.time, dur: 0.56, x0, z0, x1, z1 };
    catchArcMesh.position.set(x0, 8, z0);
    catchArcMesh.isVisible = true;
    spawnWaterSplash(x0, z0, 1.5);
  }

  function getBrightestFlash(): { x: number; z: number; radius: number; strength: number } | null {
    const { hero, time } = state;
    let brightFlash: { x: number; z: number; radius: number; strength: number } | null = null;
    const considerFlash = (x: number, z: number, radius: number, strength: number) => {
      if (strength > 0.04 && (!brightFlash || strength > brightFlash.strength)) {
        brightFlash = { x, z, radius, strength: Math.min(1, strength) };
      }
    };
    for (const p of activeLvlPillars) {
      considerFlash(hero.x + p.ox, hero.z + p.oz, 220, p.outerCyl.visibility * 1.9);
    }
    if (fastLvlAnim) {
      considerFlash(hero.x, hero.z, 180, fastBeamMesh.visibility * 1.4);
    }
    if (graceAnim) {
      const gAge = (time - graceAnim.born) / graceAnim.dur;
      considerFlash(hero.x, hero.z, 200, Math.max(0, 1 - gAge * 0.9));
    }
    for (const fl of activeFlashes) {
      if (fl.mesh.isVisible) considerFlash(fl.mesh.position.x, fl.mesh.position.z, 110 + fl.baseSize * 2.2, fl.mat.alpha * 0.95);
    }
    for (const rg of activeAbilityRings) {
      if (rg.mesh.isVisible) considerFlash(rg.mesh.position.x, rg.mesh.position.z, 100 + rg.mesh.scaling.x * 1.2, rg.mat.alpha * 0.72);
    }
    for (const st of activeStreaks) {
      if (st.mesh.isVisible) considerFlash(st.mesh.position.x, st.mesh.position.z, 115, st.mat.alpha * 0.75);
    }
    return brightFlash;
  }

  function rebaseZ(deltaZ: number): void {
    for (let i = 0; i < activeFlashes.length; i++) activeFlashes[i].mesh.position.z += deltaZ;
    for (let i = 0; i < activeSwooshes.length; i++) activeSwooshes[i].mesh.position.z += deltaZ;
    for (let i = 0; i < activeAbilityRings.length; i++) activeAbilityRings[i].mesh.position.z += deltaZ;
    for (let i = 0; i < activeStreaks.length; i++) {
      activeStreaks[i].z0 += deltaZ;
      activeStreaks[i].mesh.position.z += deltaZ;
    }
    for (let i = 0; i < activeCombatTexts.length; i++) {
      activeCombatTexts[i].z += deltaZ;
      activeCombatTexts[i].mesh.position.z += deltaZ;
    }
    for (let i = 0; i < burstPool.length; i++) {
      const em = burstPool[i].emitter;
      if (em && typeof (em as { z?: number }).z === "number") (em as { z: number }).z += deltaZ;
    }
    for (let i = 0; i < splatterPool.length; i++) {
      const em = splatterPool[i].emitter;
      if (em && typeof (em as { z?: number }).z === "number") (em as { z: number }).z += deltaZ;
    }
    if (state.fishingCast) {
      state.fishingCast.targetZ += deltaZ;
      state.fishingCast.bobberZ += deltaZ;
      state.fishingCast.rodTipZ += deltaZ;
    }
    if (catchArcAnim) {
      catchArcAnim.z0 += deltaZ;
      catchArcAnim.z1 += deltaZ;
    }
  }

  return {
    glint,
    dropTex,
    startOneShotParticles,
    flushDisposedParticles,
    spawnFlashCard,
    spawnFloatingText,
    spawnWeaponSwoosh,
    spawnWhirlwindArc,
    spawnAbilityRing,
    spawnAbilityStreak,
    spawnParryDeflectVfx,
    spawnParryCounterVfx,
    syncNpcTelegraphs,
    spawnWeaponSpecialVfx,
    spawnBurst,
    spawnSplatter,
    spawnGoldShotChargeVfx,
    spawnGoldShotImpactVfx,
    triggerLevelUpVfx,
    clearLevelUpVfx,
    triggerShrineSignVfx,
    triggerShrineFailVfx,
    triggerShrineBlessingVfx,
    triggerGraceReviveVfx,
    clearGraceReviveVfx,
    triggerSmiteScreenFlash,
    spawnWaterSplash,
    triggerFishingCatchArc,
    prewarmVfx,
    tickVfx,
    rebaseZ,
    getBrightestFlash,
    setCrowdCount,
    getCrowdCount,
    getActiveTextCount,
  };
}

export type VfxSystem = ReturnType<typeof createVfxSystem>;
