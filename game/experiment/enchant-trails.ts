import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Engine } from "@babylonjs/core/Engines/engine";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 as V } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Quality } from "./quality";
import type { EnchantLevel } from "./data/items";
import { isProceduralStreamerBusy, scene } from "./world";

const MAX_PARTICLES = 220;
const BUSY_PARTICLE_CAP = 110;
const SQRT2 = Math.SQRT2;
const SQRT1_2 = Math.SQRT1_2;

// 4x2 pixel-art sprite atlas UVs (64x32 texture, five occupied cells: star, diamond, rune-ring, ember, soft aura).
// Inset by 0.5 texel so nearest filtering never bleeds across cells.
const UV_CELLS: readonly (readonly [number, number, number, number])[] = [
  // [u0, u1, vBot, vTop]
  [0.5 / 64, 15.5 / 64, 16.5 / 32, 31.5 / 32], // 0: 4-point star glint (top-left)
  [16.5 / 64, 31.5 / 64, 16.5 / 32, 31.5 / 32], // 1: crisp diamond mote (top-right)
  [0.5 / 64, 15.5 / 64, 0.5 / 32, 15.5 / 32], // 2: hollow rune-diamond (bottom-left)
  [16.5 / 64, 31.5 / 64, 0.5 / 32, 15.5 / 32], // 3: ember dot (bottom-right)
  [32.5 / 64, 47.5 / 64, 16.5 / 32, 31.5 / 32], // soft radial aura
];

interface EnchantTierProfile {
  /** World-space travel distance (px) per emitted mote. */
  distPerMote: number;
  /** Stationary/idle emission rate (motes/sec). */
  idleRate: number;
  lifeMin: number;
  lifeMax: number;
  /** Half-size in world px (quad width = 2 * halfSize; height = 2 * halfSize * SQRT2 for 1:1 45° ortho). */
  halfSizeMin: number;
  halfSizeMax: number;
  swirlAmp: number;
  swirlFreq: number;
  twinkle: boolean;
  palette: readonly (readonly [number, number, number])[];
}

const TIER_PROFILES: Record<1 | 2 | 3, EnchantTierProfile> = {
  // +1: Muted crimson-magenta — subtle, crisp sparkle wake
  1: {
    distPerMote: 21.0,
    idleRate: 1.6,
    lifeMin: 0.45,
    lifeMax: 0.64,
    halfSizeMin: 1.5,
    halfSizeMax: 2.3,
    swirlAmp: 2.2,
    swirlFreq: 5.5,
    twinkle: false,
    palette: [
      [1.0, 0.20, 0.46],  // crimson
      [1.0, 0.62, 0.73],  // rose
      [0.94, 0.27, 0.53],
    ],
  },
  // +2: Arcane Amethyst-Violet — ~2x denser, longer swirling trail
  2: {
    distPerMote: 11.5,
    idleRate: 3.2,
    lifeMin: 0.78,
    lifeMax: 1.08,
    halfSizeMin: 1.85,
    halfSizeMax: 2.85,
    swirlAmp: 7.5,
    swirlFreq: 7.2,
    twinkle: false,
    palette: [
      [0.77, 0.30, 1.0],  // #c44dff
      [0.94, 0.34, 1.0],  // #f056ff
      [1.0, 0.82, 1.0],   // #ffd1ff
    ],
  },
  // +3: Abyssal Crimson-Magenta + Royal Violet + Molten Gold — rich twinkling comet wake within mobile budget
  3: {
    distPerMote: 7.0,
    idleRate: 5.2,
    lifeMin: 1.08,
    lifeMax: 1.45,
    halfSizeMin: 2.1,
    halfSizeMax: 3.4,
    swirlAmp: 13.5,
    swirlFreq: 8.8,
    twinkle: true,
    palette: [
      [1.0, 0.16, 0.52],  // #ff2985 Abyssal Crimson-Magenta
      [0.62, 0.19, 1.0],  // #9e30ff Royal Violet
      [1.0, 0.89, 0.33],  // #ffe354 Molten Gold
      [1.0, 0.44, 0.74],  // Bright rose-magenta accent
    ],
  },
};

const WING_THEME_PALETTES: Record<"seraph" | "abyss" | "astral", readonly (readonly [number, number, number])[]> = {
  // Radiant Seraphim 3★: Celestial Gold & Warm Sunlight Ivory
  seraph: [
    [1.0, 0.86, 0.36],
    [1.0, 0.96, 0.72],
    [0.98, 0.74, 0.24],
  ],
  // Obsidian Abyssal Dragon 3★: Hellfire Crimson-Ruby & Ember Rose
  abyss: [
    [1.0, 0.20, 0.30],
    [1.0, 0.42, 0.36],
    [0.86, 0.12, 0.28],
  ],
  // Astral Sovereign 3★: Cosmic Starlight Sapphire-Indigo & Star-Gold
  astral: [
    [0.44, 0.62, 1.0],
    [0.64, 0.78, 1.0],
    [1.0, 0.86, 0.40],
  ],
};

interface EmitterTrack {
  lastStamp: number;
  lastX: number;
  lastY: number;
  lastZ: number;
  distCarry: number;
  timeCarry: number;
}

function buildParticleAtlas(): DynamicTexture {
  const tex = new DynamicTexture(
    "EnchantTrailAtlasTex",
    { width: 64, height: 32 },
    scene,
    false,
    Texture.NEAREST_SAMPLINGMODE
  );
  tex.hasAlpha = true;
  tex.anisotropicFilteringLevel = 1;
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;

  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  g.clearRect(0, 0, 64, 32);

  // Cell 0 (0, 0): 4-point pixel star glint
  g.fillStyle = "rgba(255,255,255,0.45)";
  g.fillRect(7, 1, 2, 14);
  g.fillRect(1, 7, 14, 2);
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.fillRect(7, 3, 2, 10);
  g.fillRect(3, 7, 10, 2);
  g.fillRect(6, 6, 4, 4);
  g.fillStyle = "#ffffff";
  g.fillRect(7, 7, 2, 2);

  // Cell 1 (16, 0): Crisp solid pixel diamond mote
  for (let dy = -5; dy <= 5; dy++) {
    const span = 5 - Math.abs(dy);
    g.fillStyle = Math.abs(dy) <= 2 ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.62)";
    g.fillRect(24 - span, 8 + dy, span * 2, 1);
  }
  g.fillStyle = "#ffffff";
  g.fillRect(23, 7, 2, 2);

  // Cell 2 (0, 16): Hollow arcane rune-diamond with inner spark
  for (let dy = -5; dy <= 5; dy++) {
    const span = 5 - Math.abs(dy);
    g.fillStyle = "rgba(255,255,255,0.90)";
    g.fillRect(8 - span, 24 + dy, 1, 1);
    g.fillRect(8 + span - 1, 24 + dy, 1, 1);
    if (span >= 1) {
      g.fillStyle = "rgba(255,255,255,0.42)";
      g.fillRect(8 - span + 1, 24 + dy, 1, 1);
      g.fillRect(8 + span - 2, 24 + dy, 1, 1);
    }
  }
  g.fillStyle = "#ffffff";
  g.fillRect(7, 23, 2, 2);

  // Cell 3 (16, 16): Glowing ember dot
  g.fillStyle = "rgba(255,255,255,0.40)";
  g.fillRect(22, 21, 4, 6);
  g.fillRect(21, 22, 6, 4);
  g.fillStyle = "rgba(255,255,255,0.92)";
  g.fillRect(22, 22, 4, 4);
  g.fillStyle = "#ffffff";
  g.fillRect(23, 23, 2, 2);

  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const a = Math.max(0, 1 - Math.hypot(x - 7.5, y - 7.5) / 8);
    g.fillStyle = `rgba(255,255,255,${a * a})`;
    g.fillRect(32 + x, y, 1, 1);
  }
  tex.update(true);
  return tex;
}

/**
 * Zero-GC 1-draw-call world-space additive particle trail system for all enchanted (+1/+2/+3) equipment:
 * weapons (W1/W2), 3D wingtips, billowing cape hems, quivers/packs, and worn body armor slots.
 */
export function createEnchantTrailSystem() {
  const atlasTex = buildParticleAtlas();

  const mat = new StandardMaterial("EnchantParticleTrailMat", scene);
  mat.diffuseTexture = atlasTex;
  mat.diffuseTexture.hasAlpha = true;
  mat.useAlphaFromDiffuseTexture = true;
  mat.opacityTexture = atlasTex;
  mat.alphaMode = Engine.ALPHA_ADD;
  mat.disableLighting = true;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mat.emissiveColor = Color3.White();
  mat.specularColor = Color3.Black();

  const mesh = new Mesh("EnchantParticleTrailBatch", scene);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.useVertexColors = true;
  mesh.hasVertexAlpha = true;
  const big = new BoundingInfo(new V(-1e5, -1e5, -1e5), new V(1e5, 1e5, 1e5));
  mesh.setBoundingInfo(big);

  const positions = new Float32Array(MAX_PARTICLES * 12);
  const normals = new Float32Array(MAX_PARTICLES * 12);
  const uvs = new Float32Array(MAX_PARTICLES * 8);
  const colors = new Float32Array(MAX_PARTICLES * 16);
  const indices = new Uint32Array(MAX_PARTICLES * 6);

  for (let i = 0; i < MAX_PARTICLES; i++) {
    const nOff = i * 12;
    normals[nOff + 1] = 1;
    normals[nOff + 4] = 1;
    normals[nOff + 7] = 1;
    normals[nOff + 10] = 1;
    const v0 = i * 4;
    const iOff = i * 6;
    indices[iOff] = v0;
    indices[iOff + 1] = v0 + 1;
    indices[iOff + 2] = v0 + 2;
    indices[iOff + 3] = v0;
    indices[iOff + 4] = v0 + 2;
    indices[iOff + 5] = v0 + 3;
  }

  {
    const vd = new VertexData();
    vd.positions = positions;
    vd.normals = normals;
    vd.uvs = uvs;
    vd.colors = colors;
    vd.indices = indices;
    vd.applyToMesh(mesh, true);
    mesh.setBoundingInfo(big);
    if (mesh.subMeshes[0]) mesh.subMeshes[0].setBoundingInfo(big);
    mesh.doNotSyncBoundingInfo = true;
    mesh.setEnabled(false);
  }

  // SoA particle pool (compact 0..aliveCount-1)
  const px = new Float32Array(MAX_PARTICLES);
  const py = new Float32Array(MAX_PARTICLES);
  const pz = new Float32Array(MAX_PARTICLES);
  const vx = new Float32Array(MAX_PARTICLES);
  const vy = new Float32Array(MAX_PARTICLES);
  const vz = new Float32Array(MAX_PARTICLES);
  const age = new Float32Array(MAX_PARTICLES);
  const life = new Float32Array(MAX_PARTICLES);
  const baseSize = new Float32Array(MAX_PARTICLES);
  const colR = new Float32Array(MAX_PARTICLES);
  const colG = new Float32Array(MAX_PARTICLES);
  const colB = new Float32Array(MAX_PARTICLES);
  const swirlAmp = new Float32Array(MAX_PARTICLES);
  const swirlFreq = new Float32Array(MAX_PARTICLES);
  const phase = new Float32Array(MAX_PARTICLES);
  const spriteIdx = new Uint8Array(MAX_PARTICLES);
  const opacity = new Float32Array(MAX_PARTICLES);
  const auraKey = new Float64Array(MAX_PARTICLES);
  const twinkle = new Uint8Array(MAX_PARTICLES);

  let aliveCount = 0;
  let evictCursor = 0;
  let activeCap = MAX_PARTICLES;
  let lastTime = -1;
  let curDt = 0;
  let frameStamp = 0;
  const emitters = new Map<number, EmitterTrack>();
  let prevActorEmitters = new Map<number, number>();
  let curActorEmitters = new Map<number, number>();

  function spawnParticle(
    x: number,
    y: number,
    z: number,
    enchant: 1 | 2 | 3,
    jitterRadius: number,
    backVx: number,
    backVz: number,
    paletteOverride?: readonly (readonly [number, number, number])[]
  ): number {
    const prof = TIER_PROFILES[enchant];
    let slot: number;
    if (aliveCount < activeCap) {
      slot = aliveCount++;
    } else {
      const cap = Math.max(1, aliveCount);
      if (evictCursor >= cap) evictCursor = 0;
      slot = evictCursor;
      evictCursor = (evictCursor + 1) % cap;
    }

    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * jitterRadius;
    px[slot] = x + Math.cos(ang) * rad;
    py[slot] = y + (Math.random() - 0.5) * jitterRadius * 1.1;
    pz[slot] = z + Math.sin(ang) * rad;

    // Gentle upward float + slight trailing wake drift + soft lateral spread
    vx[slot] = backVx * 0.14 + (Math.random() - 0.5) * (8 + enchant * 3.5);
    vy[slot] = 9 + Math.random() * (10 + enchant * 5);
    vz[slot] = backVz * 0.14 + (Math.random() - 0.5) * (6 + enchant * 2.5);

    age[slot] = 0;
    life[slot] = prof.lifeMin + Math.random() * (prof.lifeMax - prof.lifeMin);
    baseSize[slot] = prof.halfSizeMin + Math.random() * (prof.halfSizeMax - prof.halfSizeMin);

    const pal = paletteOverride ?? prof.palette;
    const rgb = pal[Math.floor(Math.random() * pal.length)];
    colR[slot] = rgb[0];
    colG[slot] = rgb[1];
    colB[slot] = rgb[2];

    swirlAmp[slot] = prof.swirlAmp * (0.65 + Math.random() * 0.7);
    swirlFreq[slot] = prof.swirlFreq * (0.85 + Math.random() * 0.35);
    phase[slot] = Math.random() * Math.PI * 2;
    spriteIdx[slot] =
      paletteOverride
        ? (Math.random() < 0.45 ? 0 : Math.random() < 0.78 ? 3 : 1)
        : enchant === 1
          ? (Math.random() < 0.55 ? 1 : 3)
          : enchant === 2
            ? (Math.random() < 0.45 ? 0 : Math.random() < 0.72 ? 1 : 2)
            : Math.floor(Math.random() * 4);
    twinkle[slot] = prof.twinkle || paletteOverride ? 1 : 0;
    opacity[slot] = enchant === 1 && !paletteOverride ? 0.67 : 1;
    auraKey[slot] = 0;
    return slot;
  }

  function updateAndBegin(t: number, uiOverlayOpen = false): void {
    frameStamp++;
    activeCap = isProceduralStreamerBusy() || uiOverlayOpen ? BUSY_PARTICLE_CAP : MAX_PARTICLES;
    const tmpMap = prevActorEmitters;
    prevActorEmitters = curActorEmitters;
    curActorEmitters = tmpMap;
    curActorEmitters.clear();
    if (lastTime < 0 || t < lastTime) {
      curDt = 0;
    } else {
      curDt = Math.min(0.05, Math.max(0, t - lastTime));
    }
    lastTime = t;

    if (curDt > 0 && aliveCount > 0) {
      const damp = Math.pow(0.42, curDt);
      let i = 0;
      while (i < aliveCount) {
        const nextAge = age[i] + curDt;
        if (nextAge >= life[i]) {
          // Swap-remove dead particle in O(1)
          const last = aliveCount - 1;
          if (i !== last) {
            px[i] = px[last];
            py[i] = py[last];
            pz[i] = pz[last];
            vx[i] = vx[last];
            vy[i] = vy[last];
            vz[i] = vz[last];
            age[i] = age[last];
            life[i] = life[last];
            baseSize[i] = baseSize[last];
            colR[i] = colR[last];
            colG[i] = colG[last];
            colB[i] = colB[last];
            swirlAmp[i] = swirlAmp[last];
            swirlFreq[i] = swirlFreq[last];
            phase[i] = phase[last];
            spriteIdx[i] = spriteIdx[last];
            twinkle[i] = twinkle[last];
            opacity[i] = opacity[last];
            auraKey[i] = auraKey[last];
          }
          aliveCount--;
          continue;
        }
        age[i] = nextAge;
        vx[i] *= damp;
        vz[i] *= damp;
        vy[i] *= Math.pow(0.75, curDt);
        px[i] += vx[i] * curDt;
        py[i] += vy[i] * curDt;
        pz[i] += vz[i] * curDt;
        i++;
      }
    }

    if (frameStamp % 180 === 0) {
      for (const [key, tr] of emitters) {
        if (frameStamp - tr.lastStamp > 120) emitters.delete(key);
      }
    }
  }

  /**
   * Emit enchanted trail particles along the smooth path `(lastPos -> curPos)` of an equipped item point.
   * Distance-driven emission guarantees gapless trails even at high flight/sprint/swing velocities,
   * while idle emission keeps enchanted gear visibly shimmering when standing still.
   */
  function emitSource(
    sourceKey: number,
    x: number,
    y: number,
    z: number,
    enchant: EnchantLevel,
    jitterRadius = 2.4,
    rateMult = 1.0
  ): void {
    if (enchant < 1 || rateMult <= 0) return;
    const tier = (enchant >= 3 ? 3 : enchant === 2 ? 2 : 1) as 1 | 2 | 3;
    const prof = TIER_PROFILES[tier];
    const actorKey = sourceKey >> 4;
    curActorEmitters.set(actorKey, (curActorEmitters.get(actorKey) ?? 0) + 1);
    const actorEmitterCount = Math.max(1, prevActorEmitters.get(actorKey) ?? 1);
    let effRate = rateMult / Math.sqrt(actorEmitterCount);
    const softStart = activeCap * 0.62;
    if (aliveCount > softStart) {
      const load = (aliveCount - softStart) / Math.max(1, activeCap - softStart);
      effRate *= Math.max(0.15, 1 - load * 0.85);
    }

    let tr = emitters.get(sourceKey);
    if (!tr || frameStamp - tr.lastStamp > 4) {
      tr = {
        lastStamp: frameStamp,
        lastX: x,
        lastY: y,
        lastZ: z,
        distCarry: Math.random() * prof.distPerMote * 0.5,
        timeCarry: Math.random() * 0.4,
      };
      emitters.set(sourceKey, tr);
      return;
    }

    const dx = x - tr.lastX;
    const dy = y - tr.lastY;
    const dz = z - tr.lastZ;
    const dist = Math.hypot(dx, dy * SQRT1_2, dz * SQRT1_2);

    // Guard against sudden teleports / chunk warps
    if (dist > 140) {
      tr.lastX = x;
      tr.lastY = y;
      tr.lastZ = z;
      tr.lastStamp = frameStamp;
      return;
    }

    let spawnCount = 0;
    const effDistPerMote = prof.distPerMote / Math.max(0.05, effRate);
    tr.distCarry += dist;
    if (tr.distCarry >= effDistPerMote) {
      const distMax = aliveCount >= activeCap ? 1 : 3;
      const nDist = Math.min(distMax, Math.floor(tr.distCarry / effDistPerMote));
      tr.distCarry -= nDist * effDistPerMote;
      spawnCount += nDist;
    }

    if (curDt > 0) {
      tr.timeCarry += curDt * prof.idleRate * effRate;
      if (tr.timeCarry >= 1) {
        const idleMax = aliveCount >= activeCap ? 0 : 1;
        const nIdle = Math.min(idleMax, Math.floor(tr.timeCarry));
        tr.timeCarry = Math.min(tr.timeCarry - nIdle, 1.5);
        spawnCount += nIdle;
      }
    }

    if (spawnCount > 0) {
      const invDt = curDt > 0.001 ? 1 / curDt : 0;
      const backVx = -Math.max(-90, Math.min(90, dx * invDt));
      const backVz = -Math.max(-90, Math.min(90, dz * invDt));
      for (let s = 0; s < spawnCount; s++) {
        const frac = (s + 0.5) / spawnCount;
        const sx = tr.lastX + dx * frac;
        const sy = tr.lastY + dy * frac;
        const sz = tr.lastZ + dz * frac;
        spawnParticle(sx, sy, sz, tier, jitterRadius, backVx, backVz);
      }
    }

    tr.lastX = x;
    tr.lastY = y;
    tr.lastZ = z;
    tr.lastStamp = frameStamp;
  }

  /** Emit subtle innate theme-colored glow motes from 3★ wingtips (Celestial Gold, Abyssal Crimson, Astral Sapphire/Gold). */
  function emitWingThemeMotes(
    ownerKey: number,
    x: number,
    y: number,
    z: number,
    style: "seraph" | "abyss" | "astral",
    jitterRadius = 3.6,
    rateMult = 0.85
  ): void {
    const prof = TIER_PROFILES[2];
    const pal = WING_THEME_PALETTES[style];
    let tr = emitters.get(ownerKey);
    if (!tr || frameStamp - tr.lastStamp > 4) {
      tr = { lastStamp: frameStamp, lastX: x, lastY: y, lastZ: z, distCarry: 0, timeCarry: Math.random() * 0.6 };
      emitters.set(ownerKey, tr);
      return;
    }
    const dx = x - tr.lastX;
    const dy = y - tr.lastY;
    const dz = z - tr.lastZ;
    const dist = Math.hypot(dx, dy * SQRT1_2, dz * SQRT1_2);
    if (dist > 140) {
      tr.lastX = x; tr.lastY = y; tr.lastZ = z; tr.lastStamp = frameStamp;
      return;
    }
    let spawnCount = 0;
    const effDistPerMote = prof.distPerMote / Math.max(0.1, rateMult);
    tr.distCarry += dist;
    if (tr.distCarry >= effDistPerMote) {
      const nDist = Math.min(aliveCount >= activeCap ? 1 : 2, Math.floor(tr.distCarry / effDistPerMote));
      tr.distCarry -= nDist * effDistPerMote;
      spawnCount += nDist;
    }
    if (curDt > 0) {
      tr.timeCarry += curDt * prof.idleRate * rateMult;
      if (tr.timeCarry >= 1) {
        const nIdle = Math.min(aliveCount >= activeCap ? 0 : 1, Math.floor(tr.timeCarry));
        tr.timeCarry = Math.min(tr.timeCarry - nIdle, 1.2);
        spawnCount += nIdle;
      }
    }
    if (spawnCount > 0) {
      const invDt = curDt > 0.001 ? 1 / curDt : 0;
      const backVx = -Math.max(-80, Math.min(80, dx * invDt));
      const backVz = -Math.max(-80, Math.min(80, dz * invDt));
      for (let s = 0; s < spawnCount; s++) {
        const frac = (s + 0.5) / spawnCount;
        spawnParticle(
          tr.lastX + dx * frac,
          tr.lastY + dy * frac,
          tr.lastZ + dz * frac,
          2,
          jitterRadius,
          backVx,
          backVz,
          pal
        );
      }
    }
    tr.lastX = x;
    tr.lastY = y;
    tr.lastZ = z;
    tr.lastStamp = frameStamp;
  }

  const qualityPalettes = [
    [[1, 1, 1]], [[0.8, 0.9, 1], [1, 1, 1]], [[1, 0.82, 0.34], [1, 0.96, 0.67]]
  ] as const;
  // Craftsmanship stays near the item instead of forming an enchant wake.
  function emitQuality(key: number, x: number, y: number, z: number, q: Quality, radius: number): void {
    if (q < 2) return;
    let tr = emitters.get(key);
    if (!tr || frameStamp - tr.lastStamp > 4) {
      tr = { lastStamp: frameStamp, lastX: x, lastY: y, lastZ: z, timeCarry: Math.random(), distCarry: 0 };
      emitters.set(key, tr);
    }
    tr.lastX = x; tr.lastY = y; tr.lastZ = z; tr.lastStamp = frameStamp;
    tr.timeCarry += curDt * (q === 2 ? 0.75 : q === 3 ? 1.75 : 2.5);
    const palette = qualityPalettes[q - 2];
    if (tr.timeCarry >= 1 && aliveCount < activeCap) {
      tr.timeCarry -= 1;
      const i = spawnParticle(x,y,z,1,radius,0,0,palette);
      spriteIdx[i] = 0; opacity[i] = 0.95; swirlAmp[i] = 0;
      if (q >= 3) baseSize[i] *= q === 4 ? 1.35 : 1.2;
      vx[i] *= 0.15; vy[i] *= 0.22; vz[i] *= 0.15;
      life[i] = (q >= 3 ? 0.70 : 0.55) + Math.random()*0.22;
    }
    if (q >= 3) {
      tr.distCarry += curDt;
      if (tr.distCarry >= 0.22 && aliveCount < activeCap) {
        tr.distCarry = 0;
        const i = spawnParticle(x,y,z,1,0,0,0,palette);
        spriteIdx[i] = 4; opacity[i] = q === 4 ? 0.36 : 0.24;
        life[i] = 0.42; baseSize[i] = radius * (q === 4 ? 2.65 : 2.45); swirlAmp[i] = 0;
        vx[i] = vy[i] = vz[i] = 0; twinkle[i] = 0; auraKey[i] = key;
      }
    }
  }

  function commit(): void {
    const n = aliveCount;
    if (n === 0) {
      if (mesh.isEnabled()) mesh.setEnabled(false);
      return;
    }
    if (!mesh.isEnabled()) mesh.setEnabled(true);

    for (let i = 0; i < n; i++) {
      const u = age[i] / life[i]; // 0 -> 1
      // Fast crisp pop-in (first 10%), long graceful fade-out (cheap polynomial approximation of (1-u)^1.45)
      const fadeIn = u < 0.10 ? u / 0.10 : 1;
      const mu = Math.max(0, 1 - u);
      const fadeOut = mu * (1 - 0.38 * u);
      let alpha = fadeIn * fadeOut * 0.96 * opacity[i];
      const aura = auraKey[i] ? emitters.get(auraKey[i]) : undefined;
      if (aura && aura.lastStamp === frameStamp) { px[i] = aura.lastX; py[i] = aura.lastY; pz[i] = aura.lastZ; }
      else if (auraKey[i]) alpha = 0;
      if (twinkle[i] === 1) {
        alpha *= 0.68 + 0.32 * Math.sin(age[i] * 14.0 * Math.PI * 2 + phase[i]);
      }

      // Taper size gracefully along the trailing wake
      const halfW = baseSize[i] * (0.42 + 0.72 * (1 - u * 0.65));
      // 45° ortho camera foreshortens vertical world Y by 1/SQRT2; multiply by SQRT2 so pixel motes stay 1:1 square
      const halfH = halfW * SQRT2;

      const sAng = age[i] * swirlFreq[i] + phase[i];
      const swirlGain = swirlAmp[i] * Math.min(1, u * 2.2) * (1 - u * 0.35);
      const wx = px[i] + Math.cos(sAng) * swirlGain;
      const wy = py[i] + Math.sin(sAng * 1.15) * (swirlGain * 0.35);
      const wz = pz[i] - 0.6 + Math.sin(sAng) * (swirlGain * 0.45);

      const p = i * 12;
      positions[p] = wx - halfW;     positions[p + 1] = wy - halfH; positions[p + 2] = wz;
      positions[p + 3] = wx + halfW; positions[p + 4] = wy - halfH; positions[p + 5] = wz;
      positions[p + 6] = wx + halfW; positions[p + 7] = wy + halfH; positions[p + 8] = wz;
      positions[p + 9] = wx - halfW; positions[p + 10] = wy + halfH; positions[p + 11] = wz;

      const uvCell = UV_CELLS[spriteIdx[i]];
      const uOff = i * 8;
      uvs[uOff] = uvCell[0];     uvs[uOff + 1] = uvCell[2];
      uvs[uOff + 2] = uvCell[1]; uvs[uOff + 3] = uvCell[2];
      uvs[uOff + 4] = uvCell[1]; uvs[uOff + 5] = uvCell[3];
      uvs[uOff + 6] = uvCell[0]; uvs[uOff + 7] = uvCell[3];

      const r = colR[i];
      const g = colG[i];
      const b = colB[i];
      const cOff = i * 16;
      for (let k = 0; k < 16; k += 4) {
        colors[cOff + k] = r;
        colors[cOff + k + 1] = g;
        colors[cOff + k + 2] = b;
        colors[cOff + k + 3] = alpha;
      }
    }

    const pVb = mesh.getVertexBuffer(VertexBuffer.PositionKind);
    const uVb = mesh.getVertexBuffer(VertexBuffer.UVKind);
    const cVb = mesh.getVertexBuffer(VertexBuffer.ColorKind);
    if (pVb) pVb.updateDirectly(positions.subarray(0, n * 12), 0);
    else mesh.updateVerticesData(VertexBuffer.PositionKind, positions, false, false);
    if (uVb) uVb.updateDirectly(uvs.subarray(0, n * 8), 0);
    else mesh.updateVerticesData(VertexBuffer.UVKind, uvs, false, false);
    if (cVb) cVb.updateDirectly(colors.subarray(0, n * 16), 0);
    else mesh.updateVerticesData(VertexBuffer.ColorKind, colors, false, false);
    if (mesh.subMeshes.length > 0) {
      mesh.subMeshes[0].verticesCount = n * 4;
      mesh.subMeshes[0].indexCount = n * 6;
    }
  }

  function rebaseZ(shiftZ: number): void {
    if (shiftZ === 0) return;
    for (let i = 0; i < aliveCount; i++) {
      pz[i] += shiftZ;
    }
    for (const tr of emitters.values()) {
      tr.lastZ += shiftZ;
    }
  }

  return {
    updateAndBegin,
    emitSource,
    emitWingThemeMotes,
    emitQuality,
    commit,
    rebaseZ,
  };
}

export type EnchantTrailSystem = ReturnType<typeof createEnchantTrailSystem>;
