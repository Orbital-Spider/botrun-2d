// Dev 3D camera experiment: spooky pixel-art horizon backdrop (procedural mountain / hill / pine-line silhouettes).
// Rendered as background Layers behind the scene; world.ts positions them from the perspective camera each frame.
import { Layer } from "@babylonjs/core/Layers/layer";
import "@babylonjs/core/Layers/layerSceneComponent";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Constants } from "@babylonjs/core/Engines/constants";
import type { Scene } from "@babylonjs/core/scene";

const SPAN_DEG = 90; // horizontal angle one texture repeat covers
const TEX_W = 768;
const TEX_H = 160;
const BELOW_DEG = 1.5; // texture extends this far below the horizon (hidden behind far ground)

interface BackdropLayerDef {
  topDeg: number; // angle above horizon of the texture's top row
  parallax: number; // extra u scroll per art px of camera x travel
  phase: number;
  draw: (h: Float32Array) => void;
  fill: [number, number, number];
  rim: [number, number, number] | null;
}

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Periodic value noise over TEX_W columns. */
function pnoise(x: number, cells: number, seed: number) {
  const c = (x / TEX_W) * cells;
  const i = Math.floor(c);
  const f = c - i;
  const a = hash(((i % cells) + cells) % cells + seed * 97);
  const b = hash((((i + 1) % cells) + cells) % cells + seed * 97);
  const t = f * f * (3 - 2 * f);
  return a + (b - a) * t;
}

const LAYERS: BackdropLayerDef[] = [
  {
    // Far jagged mountains with a faint moonlit rim.
    topDeg: 13,
    parallax: 0,
    phase: 0.13,
    fill: [28, 32, 46],
    rim: [64, 72, 98],
    draw: h => {
      for (let x = 0; x < TEX_W; x++) {
        const v = pnoise(x, 5, 1) * 0.55 + pnoise(x, 13, 2) * 0.3 + pnoise(x, 41, 3) * 0.15;
        h[x] = 0.28 + v * 0.62;
      }
    },
  },
  {
    // Mid rolling hills.
    topDeg: 6,
    parallax: 0.00006,
    phase: 0.41,
    fill: [17, 20, 25],
    rim: [32, 37, 46],
    draw: h => {
      for (let x = 0; x < TEX_W; x++) {
        const v = pnoise(x, 7, 4) * 0.7 + pnoise(x, 23, 5) * 0.3;
        h[x] = 0.3 + v * 0.45;
      }
    },
  },
  {
    // Near pine tree line (spiky silhouettes).
    topDeg: 3.6,
    parallax: 0.00018,
    phase: 0.77,
    fill: [7, 9, 9],
    rim: null,
    draw: h => {
      for (let x = 0; x < TEX_W; x++) h[x] = 0.42 + pnoise(x, 9, 6) * 0.14;
      let x = 0;
      let k = 0;
      while (x < TEX_W) {
        const w = 5 + Math.floor(hash(k * 3.1 + 8) * 6);
        const peak = 0.2 + hash(k * 5.7 + 2) * 0.32;
        const cx = x + w * 0.5;
        for (let i = 0; i < w && x + i < TEX_W; i++) {
          const d = Math.abs(x + i + 0.5 - cx) / (w * 0.5);
          const col = x + i;
          h[col] = Math.max(h[col], h[col] + peak * (1 - d));
        }
        x += Math.max(3, Math.floor(w * (0.55 + hash(k * 9.3) * 0.5)));
        k++;
      }
    },
  },
];

function buildTexture(scene: Scene, def: BackdropLayerDef, idx: number): DynamicTexture {
  const tex = new DynamicTexture(`DevBackdrop${idx}`, { width: TEX_W, height: TEX_H }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  tex.hasAlpha = true;
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  const img = g.createImageData(TEX_W, TEX_H);
  const heights = new Float32Array(TEX_W);
  def.draw(heights);
  const horizonRow = TEX_H * (1 - BELOW_DEG / (def.topDeg + BELOW_DEG)); // canvas row of the horizon
  for (let x = 0; x < TEX_W; x++) {
    const ridge = Math.round(horizonRow - Math.min(1, heights[x]) * horizonRow);
    for (let y = Math.max(0, ridge); y < TEX_H; y++) {
      const o = (y * TEX_W + x) * 4;
      const c = def.rim && y === ridge ? def.rim : def.fill;
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  tex.update(true);
  return tex;
}

export interface DevBackdrop {
  setEnabled(on: boolean): void;
  /** pitch/fov/yaw in degrees (art-space camera), aspect = width/height, camX = camera x in art px. */
  update(pitchDeg: number, vfovDeg: number, aspect: number, yawDeg: number, camX: number): void;
}

export function createDevBackdrop(scene: Scene): DevBackdrop {
  const items = LAYERS.map((def, i) => {
    const layer = new Layer(`DevBackdropLayer${i}`, null, scene, true);
    layer.texture = buildTexture(scene, def, i);
    layer.alphaBlendingMode = Constants.ALPHA_COMBINE;
    layer.isEnabled = false;
    return { def, layer, tex: layer.texture as DynamicTexture };
  });
  const rad = Math.PI / 180;
  return {
    setEnabled(on) {
      for (const it of items) it.layer.isEnabled = on;
    },
    update(pitchDeg, vfovDeg, aspect, yawDeg, camX) {
      const tHalf = Math.tan((vfovDeg * rad) / 2);
      const hfovDeg = (2 * Math.atan(tHalf * aspect)) / rad;
      for (const { def, layer, tex } of items) {
        const ndc = (deg: number) => Math.tan(Math.min(89, Math.max(-89, pitchDeg + deg)) * rad) / tHalf;
        const yb = ndc(-BELOW_DEG);
        const yt = ndc(def.topDeg);
        if (yb > 1.05 || yt < -1.05) {
          layer.isEnabled = false;
          continue;
        }
        layer.isEnabled = true;
        // Quad covers only the band; texture UV follows screen position (layer UV = screen UV), so map [vb,vt] -> [0,1].
        layer.scale.set(1, Math.max(0.0001, (yt - yb) * 0.5));
        layer.offset.set(0, (yt + yb) * 0.5);
        const vb = yb * 0.5 + 0.5;
        const vt = yt * 0.5 + 0.5;
        // Babylon's texture matrix is v' = v * vScale + vOffset (rotation-centre terms cancel without rotation).
        tex.vScale = 1 / Math.max(0.0001, vt - vb);
        tex.vOffset = -vb * tex.vScale;
        tex.uScale = hfovDeg / SPAN_DEG;
        tex.uOffset = def.phase + yawDeg / SPAN_DEG + camX * def.parallax;
      }
    },
  };
}
