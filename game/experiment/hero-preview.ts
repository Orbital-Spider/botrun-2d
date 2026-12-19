import type { ActorSheet } from "./actor-sheet";
import type { EquippedEnchantsMap, EquippedMap } from "./data/items";

export const PREVIEW_ART_W = 184;
export const PREVIEW_ART_H = 148;
const PREVIEW_HALF_W = PREVIEW_ART_W * 0.5; // 92 art px
const PREVIEW_HALF_H = PREVIEW_ART_H * 0.5; // 74 art px
const PREVIEW_CENTER_Y_SHIFT = 10.0; // +10 art px headroom above cell center (matched by CSS top: calc(50% - 20px))
const HERO_FOOT_Y = 31 * Math.SQRT2;
const CELL = 96;
const FLOATS_PER_VERT = 8; // dx, dyRel, dz, u, v, r, g, b
const FLOATS_PER_QUAD = FLOATS_PER_VERT * 4;

export interface HeroQuadSink {
  pushQuad(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    u0: number, u1: number, v0: number, v1: number,
    r: number, g: number, b: number
  ): void;
}

export interface AtlasCanvasSource {
  readonly canvas: HTMLCanvasElement;
  readonly rev: number;
}

export interface HeroCaptureBeginOpts {
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  vScale: number;
  safeRow: number;
  col: number;
  bodyX0: number;
  bodyX1: number;
  bodyY0: number;
  bodyY1: number;
  envR: number;
  envG: number;
  envB: number;
  heroR: number;
  heroG: number;
  heroB: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec3 aColor;
out vec2 vUv;
out vec3 vColor;
out vec2 vLocalPos;
void main() {
  float sx = aPos.x;
  float sy = (aPos.y + aPos.z) * 0.70710678;
  float camDepth = (aPos.z - aPos.y) * 0.70710678;
  gl_Position = vec4(
    sx / ${PREVIEW_HALF_W.toFixed(1)},
    (sy - ${PREVIEW_CENTER_Y_SHIFT.toFixed(1)}) / ${PREVIEW_HALF_H.toFixed(1)},
    clamp(camDepth / 256.0, -0.99, 0.99),
    1.0
  );
  vUv = aUv;
  vColor = aColor;
  vLocalPos = vec2(aPos.x, aPos.y + ${HERO_FOOT_Y.toFixed(5)});
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uTime;
uniform int uLayerMode;
in vec2 vUv;
in vec3 vColor;
in vec2 vLocalPos;
out vec4 fragColor;

void main() {
  vec4 tex = texture(uTex, vUv);
  if (tex.a < 0.45) discard;
  vec3 rawRgb = tex.rgb;
  vec3 outRgb = rawRgb * vColor;

  if (uLayerMode == 0) {
    // ActorSheet per-armor-piece alpha-tag enchant shader (252=+1, 248=+2, 244=+3, 255=normal/skin)
    if (tex.a < 0.994) {
      float eaLum = clamp(dot(rawRgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
      vec3 eaLit = max(vColor, vec3(0.42, 0.40, 0.46));
      if (tex.a >= 0.980) {
        float eaPhase = (vLocalPos.x * 0.12 + vLocalPos.y * 0.14) - uTime * 3.0;
        float eaBand = pow(0.5 + 0.5 * sin(eaPhase), 7.0);
        float eaRim = 0.08 + 0.05 * sin(uTime * 3.6 + vLocalPos.y * 0.08);
        vec3 eaTint = mix(rawRgb, vec3(0.40, 0.90, 1.00), 0.16 + eaRim * 0.4);
        outRgb = eaTint * vColor + vec3(0.32, 0.90, 1.00) * (eaBand * (0.28 + 0.36 * eaLum)) * eaLit;
      } else if (tex.a >= 0.964) {
        float eaPhase = (vLocalPos.x * 0.11 + vLocalPos.y * 0.15) - uTime * 4.2;
        float eaBand = pow(0.5 + 0.5 * sin(eaPhase), 6.0);
        float eaPulse = 0.5 + 0.5 * sin(uTime * 5.0 + vLocalPos.y * 0.10);
        vec3 eaTint = mix(rawRgb, vec3(0.76, 0.38, 1.00), 0.24 + 0.10 * eaPulse);
        outRgb = eaTint * vColor + (vec3(0.76, 0.34, 1.00) * (0.14 + 0.12 * eaPulse) + vec3(0.98, 0.78, 1.00) * eaBand * (0.45 + 0.42 * eaLum)) * eaLit;
      } else {
        float eaPhase1 = (vLocalPos.x * 0.13 + vLocalPos.y * 0.16) - uTime * 5.2;
        float eaPhase2 = (vLocalPos.x * 0.16 - vLocalPos.y * 0.13) + uTime * 4.1;
        float eaBand = pow(0.5 + 0.5 * sin(eaPhase1), 5.0);
        float eaGold = pow(0.5 + 0.5 * sin(eaPhase2), 10.0);
        float eaPulse = 0.5 + 0.5 * sin(uTime * 6.4);
        vec3 eaShift = mix(vec3(0.95, 0.16, 0.54), vec3(0.66, 0.20, 1.00), 0.5 + 0.5 * sin(uTime * 3.4 + vLocalPos.y * 0.12));
        vec3 eaTint = mix(rawRgb, eaShift, 0.30 + 0.12 * eaPulse);
        vec3 eaGlow = eaShift * (0.20 + 0.16 * eaPulse) + vec3(1.00, 0.46, 0.76) * eaBand * (0.50 + 0.45 * eaLum) + vec3(1.00, 0.88, 0.36) * eaGold * (0.55 + 0.45 * eaLum);
        outRgb = eaTint * vColor + eaGlow * max(vColor, vec3(0.58, 0.50, 0.58));
      }
    }
  } else {
    // Back/Wings & Weapons vertex-color band enchant shader (+4 Golden, +8=+1, +12=+2, +16=+3)
    if (vColor.r >= 3.0) {
      float bcLum = clamp(dot(rawRgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
      if (vColor.r < 7.0) {
        vec3 bcLight = vec3(max(0.0, vColor.r - 4.0), vColor.g, vColor.b);
        float bcMetal = smoothstep(0.03, 0.93, bcLum);
        vec3 bcGold = bcMetal < 0.46
          ? mix(vec3(0.24, 0.12, 0.015), vec3(0.96, 0.70, 0.10), bcMetal / 0.46)
          : mix(vec3(0.96, 0.70, 0.10), vec3(1.00, 0.96, 0.62), (bcMetal - 0.46) / 0.54);
        float bcSpec = pow(0.5 + 0.5 * sin((vLocalPos.x * 0.10 + vLocalPos.y * 0.12) - uTime * 3.8), 7.0) * (0.35 + 0.65 * bcMetal);
        outRgb = (bcGold + vec3(1.0, 0.97, 0.78) * bcSpec * 0.55) * bcLight;
      } else if (vColor.r < 11.0) {
        vec3 bcLight = vec3(max(0.0, vColor.r - 8.0), vColor.g, vColor.b);
        vec3 bcLit = max(bcLight, vec3(0.46, 0.46, 0.52));
        float bcBand = pow(0.5 + 0.5 * sin((vLocalPos.x * 0.12 + vLocalPos.y * 0.14) - uTime * 3.2), 6.0);
        outRgb = mix(rawRgb, vec3(0.36, 0.92, 1.00), 0.20) * bcLight + vec3(0.36, 0.94, 1.00) * (0.09 + bcBand * (0.34 + 0.38 * bcLum)) * bcLit;
      } else if (vColor.r < 15.0) {
        vec3 bcLight = vec3(max(0.0, vColor.r - 12.0), vColor.g, vColor.b);
        vec3 bcLit = max(bcLight, vec3(0.52, 0.46, 0.58));
        float bcBand = pow(0.5 + 0.5 * sin((vLocalPos.x * 0.12 + vLocalPos.y * 0.15) - uTime * 4.4), 5.0);
        float bcPulse = 0.5 + 0.5 * sin(uTime * 5.0);
        outRgb = mix(rawRgb, vec3(0.78, 0.36, 1.00), 0.26 + 0.08 * bcPulse) * bcLight + (vec3(0.78, 0.32, 1.00) * (0.16 + 0.12 * bcPulse) + vec3(1.00, 0.80, 1.00) * bcBand * (0.46 + 0.42 * bcLum)) * bcLit;
      } else {
        vec3 bcLight = vec3(max(0.0, vColor.r - 16.0), vColor.g, vColor.b);
        vec3 bcLit = max(bcLight, vec3(0.60, 0.50, 0.58));
        float bcBand = pow(0.5 + 0.5 * sin((vLocalPos.x * 0.14 + vLocalPos.y * 0.16) - uTime * 5.4), 4.5);
        float bcGold = pow(0.5 + 0.5 * sin((vLocalPos.x * 0.16 - vLocalPos.y * 0.12) + uTime * 4.2), 9.0);
        float bcPulse = 0.5 + 0.5 * sin(uTime * 6.2);
        vec3 bcShift = mix(vec3(1.00, 0.18, 0.56), vec3(0.68, 0.20, 1.00), 0.5 + 0.5 * sin(uTime * 3.5 + vLocalPos.y * 0.12));
        outRgb = mix(rawRgb, bcShift, 0.32 + 0.10 * bcPulse) * bcLight + (bcShift * (0.20 + 0.16 * bcPulse) + vec3(1.00, 0.50, 0.78) * bcBand * (0.50 + 0.40 * bcLum) + vec3(1.00, 0.90, 0.38) * bcGold * (0.58 + 0.38 * bcLum)) * bcLit;
      }
    }
  }

  fragColor = vec4(clamp(outRgb, 0.0, 1.0), 1.0);
}
`;

interface QuadStore {
  data: Float32Array;
  cap: number;
  count: number;
}

function makeQuadStore(initialCap: number): QuadStore {
  return {
    data: new Float32Array(initialCap * FLOATS_PER_QUAD),
    cap: initialCap,
    count: 0,
  };
}

function growQuadStore(store: QuadStore): void {
  const nextCap = store.cap * 2;
  const next = new Float32Array(nextCap * FLOATS_PER_QUAD);
  next.set(store.data);
  store.data = next;
  store.cap = nextCap;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn("HeroPreview shader compile error:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createNearestTex(gl: WebGL2RenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/**
 * Zero-GC live animated WebGL2 Hero Mirror for the Camp/Dev Inventory paperdoll.
 * Mirrors exact in-game animation frames, 3D multi-plane flapping Wings, 3D Verlet Capes,
 * Quivers/Packs, 3D volumetric Weapons/Bows/Swings, and real GLSL +1..+3 Enchanted Shaders.
 */
export function createHeroPreviewRenderer(
  canvas: HTMLCanvasElement,
  sheet: ActorSheet,
  isVisibleFn: () => boolean
) {
  canvas.width = PREVIEW_ART_W;
  canvas.height = PREVIEW_ART_H;

  let gl: WebGL2RenderingContext | null = null;
  let ctx2d: CanvasRenderingContext2D | null = null;
  let contextLost = false;

  let prog: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let vbo: WebGLBuffer | null = null;
  let ibo: WebGLBuffer | null = null;
  let uTexLoc: WebGLUniformLocation | null = null;
  let uTimeLoc: WebGLUniformLocation | null = null;
  let uLayerModeLoc: WebGLUniformLocation | null = null;

  let heroCellTex: WebGLTexture | null = null;
  let backAtlasTex: WebGLTexture | null = null;
  let weaponAtlasTex: WebGLTexture | null = null;

  let vboCapQuads = 0;
  let iboCapQuads = 0;
  let lastSheetRev = -1;
  let lastCellRow = -1;
  let lastCellCol = -1;
  let uploadedBackRev = -1;
  let uploadedWepRev = -1;
  let last2dFallbackSig = "";

  const bodyStore = makeQuadStore(2);
  const backStore = makeQuadStore(96);
  const wepStore = makeQuadStore(32);

  let anchorX = 0;
  let anchorY = 0;
  let anchorZ = 0;
  let invScale = 1;
  let invEnvR = 1;
  let invEnvG = 1;
  let invEnvB = 1;
  let curSafeRow = 2;
  let curCol = 0;

  function ensureIndexCapacity(g: WebGL2RenderingContext, quadCount: number): void {
    if (quadCount <= iboCapQuads || !ibo) return;
    let nextCap = Math.max(128, iboCapQuads || 128);
    while (nextCap < quadCount) nextCap *= 2;
    const idx = new Uint16Array(nextCap * 6);
    for (let i = 0; i < nextCap; i++) {
      const v0 = i * 4;
      const o = i * 6;
      idx[o] = v0;
      idx[o + 1] = v0 + 1;
      idx[o + 2] = v0 + 2;
      idx[o + 3] = v0;
      idx[o + 4] = v0 + 2;
      idx[o + 5] = v0 + 3;
    }
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ibo);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, idx, g.STATIC_DRAW);
    iboCapQuads = nextCap;
  }

  function initGlResources(g: WebGL2RenderingContext): boolean {
    const vs = compileShader(g, g.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(g, g.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return false;

    const p = g.createProgram();
    if (!p) return false;
    g.attachShader(p, vs);
    g.attachShader(p, fs);
    g.linkProgram(p);
    g.deleteShader(vs);
    g.deleteShader(fs);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) {
      console.warn("HeroPreview link error:", g.getProgramInfoLog(p));
      g.deleteProgram(p);
      return false;
    }
    prog = p;
    uTexLoc = g.getUniformLocation(p, "uTex");
    uTimeLoc = g.getUniformLocation(p, "uTime");
    uLayerModeLoc = g.getUniformLocation(p, "uLayerMode");

    vao = g.createVertexArray();
    vbo = g.createBuffer();
    ibo = g.createBuffer();
    if (!vao || !vbo || !ibo) return false;

    g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER, vbo);
    vboCapQuads = 128;
    g.bufferData(g.ARRAY_BUFFER, vboCapQuads * FLOATS_PER_QUAD * 4, g.DYNAMIC_DRAW);

    const stride = FLOATS_PER_VERT * 4;
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, stride, 0);
    g.enableVertexAttribArray(1);
    g.vertexAttribPointer(1, 2, g.FLOAT, false, stride, 12);
    g.enableVertexAttribArray(2);
    g.vertexAttribPointer(2, 3, g.FLOAT, false, stride, 20);

    iboCapQuads = 0;
    ensureIndexCapacity(g, 128);
    g.bindVertexArray(null);

    heroCellTex = createNearestTex(g);
    if (heroCellTex) {
      g.bindTexture(g.TEXTURE_2D, heroCellTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, CELL, CELL, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    }
    backAtlasTex = createNearestTex(g);
    weaponAtlasTex = createNearestTex(g);

    lastSheetRev = -1;
    lastCellRow = -1;
    lastCellCol = -1;
    uploadedBackRev = -1;
    uploadedWepRev = -1;
    return true;
  }

  gl = canvas.getContext("webgl2", {
    alpha: true,
    depth: true,
    stencil: false,
    antialias: false,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  });
  if (gl && !initGlResources(gl)) {
    gl = null;
  }
  if (!gl) {
    ctx2d = canvas.getContext("2d");
  }

  canvas.addEventListener("webglcontextlost", e => {
    e.preventDefault();
    contextLost = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    if (gl) initGlResources(gl);
  });

  function pushRawQuad(
    store: QuadStore,
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    u0: number, u1: number, v0: number, v1: number,
    r: number, g: number, b: number,
    normalizeBands: boolean
  ): void {
    if (store.count >= store.cap) growQuadStore(store);

    let nr = r;
    let ng = g;
    let nb = b;
    if (normalizeBands) {
      const band = r >= 15.0 ? 16.0 : r >= 11.0 ? 12.0 : r >= 7.0 ? 8.0 : r >= 3.0 ? 4.0 : 0.0;
      if (band === 4.0) {
        nr = 4.0 + Math.min(1.5, Math.max(0.0, r - 4.0));
        ng = Math.min(1.5, Math.max(0.0, g));
        nb = Math.min(1.5, Math.max(0.0, b));
      } else {
        const baseR = Math.min(1.5, Math.max(0.0, (r - band) * invEnvR));
        nr = band + baseR;
        ng = Math.min(1.5, Math.max(0.0, g * invEnvG));
        nb = Math.min(1.5, Math.max(0.0, b * invEnvB));
      }
    }

    const d = store.data;
    let o = store.count * FLOATS_PER_QUAD;

    d[o] = (x0 - anchorX) * invScale;
    d[o + 1] = (y0 - anchorY) * invScale - HERO_FOOT_Y;
    d[o + 2] = (z0 - anchorZ) * invScale;
    d[o + 3] = u0;
    d[o + 4] = v0;
    d[o + 5] = nr;
    d[o + 6] = ng;
    d[o + 7] = nb;
    o += 8;

    d[o] = (x1 - anchorX) * invScale;
    d[o + 1] = (y1 - anchorY) * invScale - HERO_FOOT_Y;
    d[o + 2] = (z1 - anchorZ) * invScale;
    d[o + 3] = u1;
    d[o + 4] = v0;
    d[o + 5] = nr;
    d[o + 6] = ng;
    d[o + 7] = nb;
    o += 8;

    d[o] = (x2 - anchorX) * invScale;
    d[o + 1] = (y2 - anchorY) * invScale - HERO_FOOT_Y;
    d[o + 2] = (z2 - anchorZ) * invScale;
    d[o + 3] = u1;
    d[o + 4] = v1;
    d[o + 5] = nr;
    d[o + 6] = ng;
    d[o + 7] = nb;
    o += 8;

    d[o] = (x3 - anchorX) * invScale;
    d[o + 1] = (y3 - anchorY) * invScale - HERO_FOOT_Y;
    d[o + 2] = (z3 - anchorZ) * invScale;
    d[o + 3] = u0;
    d[o + 4] = v1;
    d[o + 5] = nr;
    d[o + 6] = ng;
    d[o + 7] = nb;

    store.count++;
  }

  const backSink: HeroQuadSink = {
    pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, r, g, b) {
      pushRawQuad(backStore, x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, r, g, b, true);
    },
  };

  const weaponSink: HeroQuadSink = {
    pushQuad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, r, g, b) {
      pushRawQuad(wepStore, x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, u0, u1, v0, v1, r, g, b, true);
    },
  };

  function beginCapture(opts: HeroCaptureBeginOpts): void {
    anchorX = opts.anchorX;
    anchorY = opts.anchorY;
    anchorZ = opts.anchorZ;
    invScale = 1 / Math.max(0.01, opts.vScale);
    invEnvR = 1 / Math.max(0.08, opts.envR);
    invEnvG = 1 / Math.max(0.08, opts.envG);
    invEnvB = 1 / Math.max(0.08, opts.envB);
    curSafeRow = Math.max(0, Math.min(7, opts.safeRow | 0));
    curCol = Math.max(0, Math.min(26, opts.col | 0));

    bodyStore.count = 0;
    backStore.count = 0;
    wepStore.count = 0;

    const hr = Math.min(1.5, Math.max(0, opts.heroR * invEnvR));
    const hg = Math.min(1.5, Math.max(0, opts.heroG * invEnvG));
    const hb = Math.min(1.5, Math.max(0, opts.heroB * invEnvB));
    pushRawQuad(
      bodyStore,
      opts.bodyX0, opts.bodyY0, opts.anchorZ,
      opts.bodyX1, opts.bodyY0, opts.anchorZ,
      opts.bodyX1, opts.bodyY1, opts.anchorZ,
      opts.bodyX0, opts.bodyY1, opts.anchorZ,
      0, 1, 0, 1,
      hr, hg, hb,
      false
    );
  }

  function drawStore(g: WebGL2RenderingContext, store: QuadStore, tex: WebGLTexture | null, layerMode: 0 | 1): void {
    if (store.count <= 0 || !tex || !vbo) return;
    if (store.count > vboCapQuads) {
      while (vboCapQuads < store.count) vboCapQuads *= 2;
      g.bindBuffer(g.ARRAY_BUFFER, vbo);
      g.bufferData(g.ARRAY_BUFFER, vboCapQuads * FLOATS_PER_QUAD * 4, g.DYNAMIC_DRAW);
      ensureIndexCapacity(g, vboCapQuads);
    } else {
      g.bindBuffer(g.ARRAY_BUFFER, vbo);
    }
    g.bufferSubData(g.ARRAY_BUFFER, 0, store.data.subarray(0, store.count * FLOATS_PER_QUAD));
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex);
    g.uniform1i(uLayerModeLoc, layerMode);
    g.drawElements(g.TRIANGLES, store.count * 6, g.UNSIGNED_SHORT, 0);
  }

  function render(
    shaderTime: number,
    backAtlas: AtlasCanvasSource,
    weaponAtlas: AtlasCanvasSource,
    equipped: EquippedMap,
    equippedEnchants: EquippedEnchantsMap
  ): void {
    if (!isVisibleFn()) return;

    if (!gl || contextLost || !prog || !vao) {
      if (ctx2d) {
        const sig = `${sheet.composeRevision}|${equipped.weapon1 ?? ""}|${equipped.weapon2 ?? ""}|${equipped.back ?? ""}|${equipped.wings ?? ""}`;
        if (sig !== last2dFallbackSig) {
          last2dFallbackSig = sig;
          sheet.drawSouthIdle(ctx2d, canvas.width, canvas.height, equipped, equippedEnchants);
        }
      }
      return;
    }

    const g = gl;
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);

    // 1) Upload only the active 96x96 cell (36 KB) via getImageData when sheet or animation frame changes.
    // Preserves bit-exact unpremultiplied ENCHANT_ALPHA_TAG bytes (252 / 248 / 244 / 255).
    const sheetRev = sheet.composeRevision;
    if (heroCellTex && (sheetRev !== lastSheetRev || curSafeRow !== lastCellRow || curCol !== lastCellCol)) {
      const sheetCanvas = sheet.getCanvas();
      const sCtx = sheetCanvas.getContext("2d");
      if (sCtx) {
        const cellData = sCtx.getImageData(curCol * CELL, curSafeRow * CELL, CELL, CELL);
        g.bindTexture(g.TEXTURE_2D, heroCellTex);
        g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, cellData);
        lastSheetRev = sheetRev;
        lastCellRow = curSafeRow;
        lastCellCol = curCol;
      }
    }

    // 2) Upload 512x512 Back & Weapon atlases ONCE when built.
    if (backAtlasTex && backAtlas.rev > 0 && backAtlas.rev !== uploadedBackRev) {
      g.bindTexture(g.TEXTURE_2D, backAtlasTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, backAtlas.canvas);
      uploadedBackRev = backAtlas.rev;
    }
    if (weaponAtlasTex && weaponAtlas.rev > 0 && weaponAtlas.rev !== uploadedWepRev) {
      g.bindTexture(g.TEXTURE_2D, weaponAtlasTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, weaponAtlas.canvas);
      uploadedWepRev = weaponAtlas.rev;
    }

    g.viewport(0, 0, PREVIEW_ART_W, PREVIEW_ART_H);
    g.clearColor(0, 0, 0, 0);
    g.clearDepth(1.0);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    g.depthMask(true);
    g.disable(g.BLEND);
    g.disable(g.CULL_FACE);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);

    g.useProgram(prog);
    g.uniform1i(uTexLoc, 0);
    g.uniform1f(uTimeLoc, shaderTime);
    g.bindVertexArray(vao);

    drawStore(g, bodyStore, heroCellTex, 0);
    if (backStore.count > 0 && uploadedBackRev > 0) {
      drawStore(g, backStore, backAtlasTex, 1);
    }
    if (wepStore.count > 0 && uploadedWepRev > 0) {
      drawStore(g, wepStore, weaponAtlasTex, 1);
    }
    g.bindVertexArray(null);
  }

  return {
    isActive: isVisibleFn,
    backSink,
    weaponSink,
    beginCapture,
    render,
  };
}

export type HeroPreviewRenderer = ReturnType<typeof createHeroPreviewRenderer>;
