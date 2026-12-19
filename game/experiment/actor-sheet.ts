import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import {
  type EnchantLevel,
  type EquipSlot,
  type EquippedEnchantsMap,
  type EquippedMap,
  ITEMS,
  type ItemDef,
  drawPrototypeIcon,
} from "./data/items";
import { scene } from "./world";

const SHEET_COLS = 27;
const SHEET_W = SHEET_COLS * 96;
const SHEET_H = 768;
const CELL = 96;
// Row indices matching 8-dir order: 0:east 1:SE 2:south 3:SW 4:west 5:NW 6:north 7:NE
const NORTH_ROWS = new Set([5, 6, 7]);

// Slice 7: Weapons (W1/W2) are rendered as 3D floating weapon cards in weapon-cards.ts,
// keeping ActorSheet purely armor + body (faster compositing & higher NPC pool cache hits).
const FRONT_ORDER: readonly EquipSlot[] = [
  "wings", "back", "pants", "boots", "chest", "shoulders", "gloves", "head",
];
const BACK_ORDER: readonly EquipSlot[] = [
  "pants", "boots", "chest", "shoulders", "gloves", "head", "back", "wings",
];

// Per-armor-piece alpha tags decoded by EnchantArmorPlugin (strictly zero skin or unenchanted-piece bleed).
const ENCHANT_ALPHA_TAG: readonly [number, number, number, number] = [255, 252, 248, 244];

let rowScratchCanvas: HTMLCanvasElement | null = null;
let rowScratchCtx: CanvasRenderingContext2D | null = null;
function getRowScratchCtx(): CanvasRenderingContext2D | null {
  if (!rowScratchCanvas) {
    rowScratchCanvas = document.createElement("canvas");
    rowScratchCanvas.width = SHEET_W;
    rowScratchCanvas.height = CELL;
    rowScratchCtx = rowScratchCanvas.getContext("2d", { willReadFrequently: true });
    if (rowScratchCtx) rowScratchCtx.imageSmoothingEnabled = false;
  }
  return rowScratchCtx;
}

let previewHandCanvas: HTMLCanvasElement | null = null;
let previewHandCtx: CanvasRenderingContext2D | null = null;
function getPreviewHandCtx(): CanvasRenderingContext2D | null {
  if (!previewHandCanvas) {
    previewHandCanvas = document.createElement("canvas");
    previewHandCanvas.width = CELL;
    previewHandCanvas.height = CELL;
    previewHandCtx = previewHandCanvas.getContext("2d", { willReadFrequently: true });
    if (previewHandCtx) previewHandCtx.imageSmoothingEnabled = false;
  }
  return previewHandCtx;
}

const BASE_HAND_MASK_URL = "./equipment/cloth-hands-1.png";
let cachedBaseHandMask: HTMLImageElement | null = null;
const cachedGloveMaskSheets = new Map<string, HTMLImageElement>();

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!imageCache.has(url)) {
    imageCache.set(
      url,
      new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      })
    );
  }
  return imageCache.get(url)!;
}

/** 5 natural human skin tones (0 = fair default, 1 = warm tan, 2 = olive, 3 = sun-bronzed, 4 = deep umber). */
export const HUMAN_SKIN_TONE_COUNT = 5;
const SKIN_TONE_MULTS: readonly (readonly [number, number, number] | null)[] = [
  null,
  [0.93, 0.86, 0.76],
  [0.86, 0.88, 0.72],
  [0.74, 0.62, 0.50],
  [0.50, 0.41, 0.34],
];
const skinBaseCache = new Map<string, HTMLCanvasElement>();

function getTintedHumanBase(baseImg: HTMLImageElement, baseUrl: string, skinTone: number): CanvasImageSource {
  const mult = SKIN_TONE_MULTS[skinTone];
  if (!mult) return baseImg;
  const key = `${baseUrl}#skin${skinTone}`;
  let cached = skinBaseCache.get(key);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = baseImg.naturalWidth || SHEET_W;
  c.height = baseImg.naturalHeight || SHEET_H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return baseImg;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(baseImg, 0, 0);
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const [mr, mg, mb] = mult;
  // On human-combat.png, skin pixels have warm peach chroma (r - g >= 34 && r - b >= 38),
  // cleanly separating them from beige linen shorts (r - g <= 30) and dark outlines.
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (r - g >= 34 && r - b >= 38) {
      d[i] = Math.min(255, Math.round(r * mr));
      d[i + 1] = Math.min(255, Math.round(g * mg));
      d[i + 2] = Math.min(255, Math.round(b * mb));
    }
  }
  ctx.putImageData(imgData, 0, 0);
  skinBaseCache.set(key, c);
  return c;
}

const syncBackPreviewCache = new Map<string, HTMLImageElement>();
const syncBackCropCache = new Map<string, { sx: number; sy: number; sw: number; sh: number }>();

function getBackOpaqueCrop(url: string, img: HTMLImageElement): { sx: number; sy: number; sw: number; sh: number } {
  const hit = syncBackCropCache.get(url);
  if (hit) return hit;
  const w = img.naturalWidth || 32;
  const h = img.naturalHeight || 32;
  let crop = { sx: 0, sy: 0, sw: w, sh: h };
  try {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, w, h).data;
    let mx0 = w, mx1 = -1, my0 = h, my1 = -1;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (data[(py * w + px) * 4 + 3] > 20) {
          if (px < mx0) mx0 = px;
          if (px > mx1) mx1 = px;
          if (py < my0) my0 = py;
          if (py > my1) my1 = py;
        }
      }
    }
    if (mx1 >= mx0 && my1 >= my0) {
      crop = { sx: mx0, sy: my0, sw: mx1 - mx0 + 1, sh: my1 - my0 + 1 };
    }
  } catch {
    // Fallback to full image bounds
  }
  syncBackCropCache.set(url, crop);
  return crop;
}

function getCachedBackPreviewImg(url: string, onLoaded: () => void): HTMLImageElement | null {
  const hit = syncBackPreviewCache.get(url);
  if (hit) return hit;
  void loadImage(url).then(img => {
    if (img && !syncBackPreviewCache.has(url)) {
      syncBackPreviewCache.set(url, img);
      onLoaded();
    }
  });
  return null;
}

const fallbackWeaponCache = new Map<string, Promise<HTMLImageElement | null>>();
const syncWeaponImgCache = new Map<string, HTMLImageElement>();

export function getFallbackWeaponImage(item: ItemDef): Promise<HTMLImageElement | null> {
  let cached = fallbackWeaponCache.get(item.id);
  if (!cached) {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext("2d");
    if (ctx) drawPrototypeIcon(ctx, item);
    cached = loadImage(c.toDataURL()).then(img => {
      if (img) syncWeaponImgCache.set(item.id, img);
      return img;
    });
    fallbackWeaponCache.set(item.id, cached);
  }
  return cached;
}

export async function loadWeaponImage(item?: ItemDef): Promise<HTMLImageElement | null> {
  if (!item) return null;
  if (item.icon) {
    const loaded = await loadImage(item.icon);
    if (loaded) {
      syncWeaponImgCache.set(item.id, loaded);
      return loaded;
    }
  }
  return getFallbackWeaponImage(item);
}

export function getCachedWeaponImage(itemId?: string): HTMLImageElement | null {
  if (!itemId) return null;
  const hit = syncWeaponImgCache.get(itemId);
  if (hit) return hit;
  const def = ITEMS[itemId];
  if (def) void loadWeaponImage(def);
  return null;
}

export type HandSocket = { x: number; y: number; angle: number; dx: number; dy: number; behind: boolean };
export const HAND_SOCKETS: readonly HandSocket[] = [
  { x: 51, y: 53, angle: 34, dx: 1, dy: 0, behind: false },
  { x: 43, y: 55, angle: 66, dx: 0.7, dy: 0.6, behind: false },
  { x: 38, y: 54, angle: 122, dx: 0, dy: 0.9, behind: false },
  { x: 39, y: 54, angle: 148, dx: -0.7, dy: 0.6, behind: false },
  { x: 44, y: 53, angle: -152, dx: -1, dy: 0, behind: true },
  { x: 42, y: 52, angle: -125, dx: -0.7, dy: -0.6, behind: true },
  { x: 58, y: 53, angle: -34, dx: 0, dy: -0.9, behind: true },
  { x: 56, y: 52, angle: -18, dx: 0.7, dy: -0.6, behind: false },
];

export const OFFHAND_SOCKETS: readonly HandSocket[] = [
  { x: 52, y: 52, angle: 22, dx: 1, dy: 0, behind: true },
  { x: 55, y: 54, angle: 36, dx: 0.7, dy: 0.6, behind: true },
  { x: 58, y: 54, angle: 58, dx: 0, dy: 0.9, behind: false },
  { x: 52, y: 55, angle: 114, dx: -0.7, dy: 0.6, behind: false },
  { x: 45, y: 53, angle: 146, dx: -1, dy: 0, behind: false },
  { x: 40, y: 52, angle: -162, dx: -0.7, dy: -0.6, behind: false },
  { x: 38, y: 53, angle: -146, dx: 0, dy: -0.9, behind: true },
  { x: 48, y: 52, angle: -54, dx: 0.7, dy: -0.6, behind: true },
];

// Leading bow-hand sockets across all 8 rows (0:E, 1:SE, 2:S, 3:SW, 4:W, 5:NW, 6:N, 7:NE).
// Bows are ALWAYS gripped by their middle leather riser with curved belly facing outward along `angle`.
export const BOW_SOCKETS: readonly HandSocket[] = [
  { x: 56, y: 51, angle: 0, dx: 1, dy: 0, behind: false },
  { x: 53, y: 54, angle: 45, dx: 0.7, dy: 0.6, behind: false },
  { x: 48, y: 55, angle: 84, dx: 0, dy: 0.9, behind: false },
  { x: 42, y: 54, angle: 135, dx: -0.7, dy: 0.6, behind: false },
  { x: 40, y: 51, angle: 180, dx: -1, dy: 0, behind: false },
  { x: 41, y: 49, angle: -135, dx: -0.7, dy: -0.6, behind: true },
  { x: 48, y: 47, angle: -90, dx: 0, dy: -0.9, behind: true },
  { x: 55, y: 49, angle: -45, dx: 0.7, dy: -0.6, behind: true },
];

function drawLayerRow(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  sy: number,
  enchant: EnchantLevel
) {
  if (enchant <= 0) {
    ctx.drawImage(img, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);
    return;
  }
  const sCtx = getRowScratchCtx();
  if (!sCtx) {
    ctx.drawImage(img, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);
    return;
  }
  sCtx.clearRect(0, 0, SHEET_W, CELL);
  sCtx.drawImage(img, 0, sy, SHEET_W, CELL, 0, 0, SHEET_W, CELL);
  const srcData = sCtx.getImageData(0, 0, SHEET_W, CELL);
  const dstData = ctx.getImageData(0, sy, SHEET_W, CELL);
  const sd = srcData.data;
  const dd = dstData.data;
  const tagA = ENCHANT_ALPHA_TAG[enchant] ?? 255;
  for (let i = 0; i < sd.length; i += 4) {
    if (sd[i + 3] >= 128) {
      dd[i] = sd[i];
      dd[i + 1] = sd[i + 1];
      dd[i + 2] = sd[i + 2];
      dd[i + 3] = tagA;
    }
  }
  ctx.putImageData(dstData, 0, sy);
}

export function equippedSignature(
  equipped: EquippedMap,
  skinTone = 0,
  enchants?: EquippedEnchantsMap
): string {
  let out = "";
  for (const slot of FRONT_ORDER) {
    const v = equipped[slot];
    if (v) {
      const ench = enchants?.[slot] ?? 0;
      out += ench > 0 ? `${slot}:${v}+${ench}|` : `${slot}:${v}|`;
    }
  }
  if (out && skinTone > 0) out += `skin:${skinTone}|`;
  return out;
}

/**
 * Offscreen per-actor sprite-sheet compositor (`2592x768` DynamicTexture).
 * Keeps each visible human at 1 mesh, 1 draw call, and 1 real-time ground shadow caster.
 */
export class ActorSheet {
  readonly texture: DynamicTexture;
  private readonly baseUrl: string;
  private version = 0;
  private composeRev = 0;
  private lastSig: string | null = null;
  private inFlightSig: string | null = null;
  private inFlightPromise: Promise<void> | null = null;
  private listeners: (() => void)[] = [];
  private disposed = false;

  constructor(name: string, baseUrl: string) {
    this.baseUrl = baseUrl;
    this.texture = new DynamicTexture(
      `${name} sheet`,
      { width: SHEET_W, height: SHEET_H },
      scene,
      false,
      Texture.NEAREST_SAMPLINGMODE
    );
    this.texture.hasAlpha = true;
    this.texture.anisotropicFilteringLevel = 1;
    this.texture.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  }

  get composedSignature(): string | null {
    return this.lastSig;
  }

  get composeRevision(): number {
    return this.composeRev;
  }

  getCanvas(): HTMLCanvasElement {
    return (this.texture.getContext() as unknown as CanvasRenderingContext2D).canvas;
  }

  onUpdate(fn: () => void) {
    this.listeners.push(fn);
  }

  compose(equipped: EquippedMap, skinTone = 0, enchants?: EquippedEnchantsMap): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const sig = equippedSignature(equipped, skinTone, enchants);
    if (this.inFlightSig === sig && this.inFlightPromise) {
      return this.inFlightPromise;
    }
    if (this.inFlightSig === null && sig === this.lastSig) {
      return Promise.resolve();
    }
    const token = ++this.version;
    this.inFlightSig = sig;
    const snapshot: EquippedMap = { ...equipped };
    const enchantSnapshot: EquippedEnchantsMap = enchants ? { ...enchants } : {};
    const promise = this.runCompose(snapshot, enchantSnapshot, skinTone, sig, token);
    this.inFlightPromise = promise;
    return promise;
  }

  private async runCompose(
    equipped: EquippedMap,
    enchants: EquippedEnchantsMap,
    skinTone: number,
    sig: string,
    token: number
  ): Promise<void> {
    try {
      const baseImg = await loadImage(this.baseUrl);
      if (!baseImg || this.disposed || token !== this.version) return;
      const bodySource = getTintedHumanBase(baseImg, this.baseUrl, skinTone);

      const layerEntries = await Promise.all(
        FRONT_ORDER.map(async slot => {
          const id = equipped[slot];
          const sheetUrl = id ? ITEMS[id]?.sheet : undefined;
          if (!sheetUrl) return [slot, null] as const;
          return [slot, await loadImage(sheetUrl)] as const;
        })
      );
      if (this.disposed || token !== this.version) return;

      const layers = new Map<EquipSlot, HTMLImageElement>();
      for (const [slot, img] of layerEntries) {
        if (img) layers.set(slot, img);
      }

      const ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, SHEET_W, SHEET_H);

      for (let row = 0; row < 8; row++) {
        const sy = row * CELL;
        const order = NORTH_ROWS.has(row) ? BACK_ORDER : FRONT_ORDER;
        const behindBase = NORTH_ROWS.has(row) ? [] : ["wings", "back"];

        for (const slot of behindBase) {
          const eqSlot = slot as EquipSlot;
          const img = layers.get(eqSlot);
          if (img) drawLayerRow(ctx, img, sy, enchants[eqSlot] ?? 0);
        }

        ctx.drawImage(bodySource, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);

        for (const slot of order) {
          if (behindBase.includes(slot)) continue;
          const img = layers.get(slot);
          if (img) drawLayerRow(ctx, img, sy, enchants[slot] ?? 0);
        }
      }

      this.lastSig = sig;
      this.inFlightSig = null;
      this.inFlightPromise = null;
      this.composeRev++;
      this.texture.update(true);
      for (const fn of this.listeners) fn();
    } finally {
      if (token === this.version) {
        this.inFlightSig = null;
        this.inFlightPromise = null;
      }
    }
  }

  drawSouthIdle(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    equipped?: EquippedMap,
    enchants?: EquippedEnchantsMap
  ) {
    if (this.disposed) return;
    const src = (this.texture.getContext() as unknown as CanvasRenderingContext2D).canvas;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    const scale = width === 184 && height === 148 ? 1 : 2;
    const srcW = Math.min(CELL, Math.round(width / scale));
    const srcH = Math.min(CELL, Math.round(height / scale));
    const sx = Math.floor((CELL - srcW) / 2);
    const sy = 2 * CELL + Math.floor((CELL - srcH) / 2);
    const dstW = srcW * scale;
    const dstH = srcH * scale;
    const dstX = Math.round((width - dstW) * 0.5);
    const dstY = Math.round((height - dstH) * 0.5 + (scale === 1 ? 10 : 0));
    const notify = () => { for (const fn of this.listeners) fn(); };

    // Slice 10: Draw equipped 3D Wings (wide-spaced behind shoulders) & Back gear (Cape/Quiver/Pack) behind South-Idle hero!
    if (equipped) {
      const shoulderCx = dstX + (48 - sx) * scale;
      const shoulderCy = dstY + (36.5 - (sy - 2 * CELL)) * scale;
      const collarCy = dstY + (29.5 - (sy - 2 * CELL)) * scale;
      const wingsId = equipped.wings;
      if (wingsId && ITEMS[wingsId]?.backTexture) {
        const wDef = ITEMS[wingsId];
        const wImg = getCachedBackPreviewImg(wDef.backTexture!, notify);
        if (wImg) {
          const spanScale = wDef.star === 0 ? 0.82 : wDef.star === 1 ? 0.94 : wDef.star === 2 ? 1.02 : 1.12;
          const dw = Math.round((wImg.naturalWidth || 48) * spanScale * (0.725 * scale));
          const dh = Math.round((wImg.naturalHeight || 48) * spanScale * (0.725 * scale));
          const gap = 5 * scale;
          for (const side of [-1, 1] as const) {
            ctx.save();
            ctx.translate(Math.round(shoulderCx + side * gap), Math.round(shoulderCy));
            ctx.scale(side, 1);
            ctx.drawImage(wImg, 0, Math.round(-dh * 0.48), dw, dh);
            ctx.restore();
          }
        }
      }
      const backId = equipped.back;
      if (backId && ITEMS[backId]?.backTexture) {
        const bDef = ITEMS[backId];
        const bImg = getCachedBackPreviewImg(bDef.backTexture!, notify);
        if (bImg) {
          ctx.save();
          if (bDef.backKind === "cape") {
            const crop = getBackOpaqueCrop(bDef.backTexture!, bImg);
            const drop = Math.min(49 * scale, Math.round((bDef.capeLengthPx ?? 25) * 0.975 * scale));
            const cw = Math.round((23 + bDef.star * 2.5) * scale);
            ctx.drawImage(
              bImg,
              crop.sx, crop.sy, crop.sw, crop.sh,
              Math.round(shoulderCx - cw / 2), Math.round(collarCy), cw, drop
            );
          } else if (bDef.backKind === "quiver") {
            const qs = 22 * scale;
            ctx.translate(Math.round(shoulderCx + 6 * scale), Math.round(shoulderCy + 3 * scale));
            ctx.rotate(0.24);
            ctx.drawImage(bImg, -qs / 2, -qs / 2, qs, qs);
          } else {
            const ps = 24 * scale;
            ctx.drawImage(bImg, Math.round(shoulderCx - ps / 2), Math.round(shoulderCy - 3 * scale), ps, ps);
          }
          ctx.restore();
        }
      }
    }

    ctx.drawImage(src, sx, sy, srcW, srcH, dstX, dstY, dstW, dstH);

    if (!equipped) return;
    const drawPreviewWeapon = (id: string | undefined, isOffhand: boolean, _enchant: EnchantLevel) => {
      if (!id) return;
      const item = ITEMS[id];
      if (!item) return;
      const img = getCachedWeaponImage(id);
      if (!img) {
        void loadWeaponImage(item).then(() => {
          for (const fn of this.listeners) fn();
        });
        return;
      }
      const isBowItem = id.startsWith("weapon-bow");
      const is2HMelee = Boolean(item.twoHanded && !isBowItem);
      const anchorX = isBowItem ? 37.0 : is2HMelee ? 47.5 : isOffhand ? 57.5 : 37.0;
      const anchorY = 52.5;
      const cx = dstX + (anchorX - sx) * scale;
      const cy = dstY + (anchorY - (sy - 2 * CELL)) * scale;
      const size = (isBowItem ? 24 : is2HMelee ? 32 : 23) * scale;
      ctx.save();
      ctx.translate(Math.round(cx), Math.round(cy));
      if (isBowItem) {
        const gripX = (11 / 32) * size;
        const gripY = (11 / 32) * size;
        ctx.rotate(((102 + 135) * Math.PI) / 180);
        ctx.drawImage(img, -gripX, -gripY, size, size);
      } else {
        const gripX = ((is2HMelee ? 11 : 7.5) / 32) * size;
        const gripY = ((is2HMelee ? 21 : 24.5) / 32) * size;
        const previewAngle = is2HMelee ? 22 : isOffhand ? 75 : 105;
        ctx.rotate(((previewAngle + 45) * Math.PI) / 180);
        ctx.drawImage(img, -gripX, -gripY, size, size);
      }
      ctx.restore();
    };

    const hasPreviewWeapon = Boolean(equipped.weapon1 || equipped.weapon2);
    drawPreviewWeapon(equipped.weapon1, false, enchants?.weapon1 ?? 0);
    if (!ITEMS[equipped.weapon1 ?? ""]?.twoHanded) {
      drawPreviewWeapon(equipped.weapon2, true, enchants?.weapon2 ?? 0);
    }

    if (hasPreviewWeapon) {
      if (!cachedBaseHandMask) {
        void loadImage(BASE_HAND_MASK_URL).then(img => {
          if (img && !cachedBaseHandMask) {
            cachedBaseHandMask = img;
            for (const fn of this.listeners) fn();
          }
        });
      }
      const gloveSheetUrl = equipped.gloves ? ITEMS[equipped.gloves]?.sheet : undefined;
      let gloveMaskImg: HTMLImageElement | null = null;
      if (gloveSheetUrl) {
        gloveMaskImg = cachedGloveMaskSheets.get(gloveSheetUrl) ?? null;
        if (!gloveMaskImg) {
          void loadImage(gloveSheetUrl).then(img => {
            if (img && !cachedGloveMaskSheets.has(gloveSheetUrl)) {
              cachedGloveMaskSheets.set(gloveSheetUrl, img);
              for (const fn of this.listeners) fn();
            }
          });
        }
      }
      const hCtx = cachedBaseHandMask ? getPreviewHandCtx() : null;
      if (cachedBaseHandMask && hCtx && previewHandCanvas) {
        hCtx.globalCompositeOperation = "source-over";
        hCtx.clearRect(0, 0, CELL, CELL);
        hCtx.drawImage(cachedBaseHandMask, 0, 2 * CELL, CELL, CELL, 0, 0, CELL, CELL);
        if (gloveMaskImg) {
          hCtx.drawImage(gloveMaskImg, 0, 2 * CELL, CELL, CELL, 0, 0, CELL, CELL);
        }
        hCtx.globalCompositeOperation = "source-in";
        hCtx.drawImage(src, 0, 2 * CELL, CELL, CELL, 0, 0, CELL, CELL);
        hCtx.globalCompositeOperation = "source-over";
        const band = hCtx.getImageData(30, 44, 34, 16);
        const bd = band.data;
        for (let i = 3; i < bd.length; i += 4) {
          if (bd[i] >= 128) bd[i] = 255;
        }
        hCtx.putImageData(band, 30, 44);
        ctx.drawImage(previewHandCanvas, sx, sy - 2 * CELL, srcW, srcH, dstX, dstY, dstW, dstH);
      }
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.length = 0;
    this.texture.dispose();
  }
}

export interface PooledSheetTarget {
  uid?: number;
  equipped: EquippedMap;
  equippedEnchants?: EquippedEnchantsMap;
  skinTone?: number;
  danger?: number;
  disposed?: boolean;
}

interface PoolSlot {
  readonly idx: number;
  readonly sheet: ActorSheet;
  owner: PooledSheetTarget | null;
  targetSig: string | null;
  templateBucket: number;
  isSquadTemplate: boolean;
  lastTouch: number;
}

/** Deterministic 0..(bucketCount-1) squad archetype hash by weapon family & gear star tier (zero per-frame thrash). */
function hashSquadBucket(equipped: EquippedMap, bucketCount: number): number {
  const w1 = equipped.weapon1;
  let wFam = 0;
  let starSum = 0;
  if (w1) {
    if (w1.startsWith("weapon-bow")) wFam = 1;
    else if (w1.startsWith("weapon-spear") || w1.startsWith("weapon-hammer") || w1.startsWith("weapon-mace")) wFam = 2;
    else if (w1.startsWith("weapon-sword") || w1.startsWith("weapon-axe") || w1 === "weapon-hatchet" || w1.startsWith("weapon-shank")) wFam = 3;
    else wFam = 0;
    starSum += ITEMS[w1]?.star ?? 0;
  }
  if (equipped.chest) starSum += ITEMS[equipped.chest]?.star ?? 0;
  if (equipped.head) starSum += ITEMS[equipped.head]?.star ?? 0;
  return ((wFam * 3 + starSum) >>> 0) % bucketCount;
}

/**
 * Adaptive viewport-scoped pool of `2592x768` `ActorSheet` compositors for batched NPC humanoids (Guardrail #6).
 * - Low crowd (`!hordeMode`, `<= 6` visible NPC humans): unique random outfits across slots `0..5`.
 * - Horde crowd (`hordeMode`, `> 6` visible NPC humans): slots `4..5` reserved for Leaders / highest-danger /
 *   priority-targeted humanoids; slots `0..3` serve as `4` shared squad templates batched in 1 draw call per template.
 * - Stripped/naked humans (`equippedSignature === ""`) return `-1` so callers batch them directly on `baseHumanTex`.
 */
export class ActorSheetPool {
  readonly maxSlots: number;
  private readonly baseUrl: string;
  private readonly slots: PoolSlot[] = [];
  private readonly byOwner = new Map<PooledSheetTarget, PoolSlot>();
  private clock = 1;
  private nextComposeAllowedMs = 0;

  /** Stagger runtime `2592x768` (`~8 MB`) NPC sheet Canvas2D + `gl.texImage2D` uploads (>= 180 ms apart) to prevent older mobile GPU stalls. */
  private tryComposeSlot(
    slot: PoolSlot,
    equipped: EquippedMap,
    skinTone: number,
    wantSig: string,
    enchants?: EquippedEnchantsMap
  ): boolean {
    if (slot.sheet.composedSignature === wantSig) {
      slot.targetSig = wantSig;
      return true;
    }
    const nowMs = performance.now();
    if (nowMs < this.nextComposeAllowedMs) return false;
    this.nextComposeAllowedMs = nowMs + 180;
    slot.targetSig = wantSig;
    void slot.sheet.compose(equipped, skinTone, enchants);
    return true;
  }

  constructor(baseUrl: string, _fallbackTex?: Texture, maxSlots = 6) {
    this.baseUrl = baseUrl;
    this.maxSlots = Math.max(4, maxSlots);
    for (let i = 0; i < this.maxSlots; i++) {
      this.slots.push({
        idx: i,
        sheet: new ActorSheet(`NPC pool ${i + 1}`, this.baseUrl),
        owner: null,
        targetSig: null,
        templateBucket: -1,
        isSquadTemplate: false,
        lastTouch: 0,
      });
    }
  }

  /** Direct access to each pooled slot's `2592x768` `DynamicTexture` for `HumanoidSquadBatch` materials. */
  getSlotTexture(slotIdx: number): DynamicTexture | null {
    return slotIdx >= 0 && slotIdx < this.slots.length ? this.slots[slotIdx].sheet.texture : null;
  }

  private pickUniqueSlot(
    actor: PooledSheetTarget,
    wantSig: string,
    startIdx: number,
    endIdx: number
  ): PoolSlot {
    const squadCount = Math.max(2, this.maxSlots - 2);
    const existing = this.byOwner.get(actor);
    if (existing) {
      if (existing.idx >= startIdx && existing.idx < endIdx) {
        existing.lastTouch = ++this.clock;
        existing.isSquadTemplate = false;
        if (existing.targetSig !== wantSig) {
          existing.templateBucket = hashSquadBucket(actor.equipped, squadCount);
          this.tryComposeSlot(existing, actor.equipped, actor.skinTone ?? 0, wantSig, actor.equippedEnchants);
        } else if (existing.sheet.composedSignature !== wantSig) {
          this.tryComposeSlot(existing, actor.equipped, actor.skinTone ?? 0, wantSig, actor.equippedEnchants);
        }
        return existing;
      }
      this.byOwner.delete(actor);
      existing.owner = null;
    }

    // 1) Exact signature hit among unowned slots in [startIdx, endIdx) (zero Canvas2D redraw).
    let chosen: PoolSlot | undefined;
    for (let i = startIdx; i < endIdx; i++) {
      const s = this.slots[i];
      if (!s.owner && (s.sheet.composedSignature === wantSig || s.targetSig === wantSig)) {
        chosen = s;
        break;
      }
    }

    // 2) Least-recently-used unowned slot in [startIdx, endIdx).
    if (!chosen) {
      for (let i = startIdx; i < endIdx; i++) {
        const s = this.slots[i];
        if (!s.owner && (!chosen || s.lastTouch < chosen.lastTouch)) {
          chosen = s;
        }
      }
    }

    // 3) Evict oldest slot in [startIdx, endIdx).
    if (!chosen) {
      chosen = this.slots[startIdx];
      for (let i = startIdx + 1; i < endIdx; i++) {
        const s = this.slots[i];
        if (s.lastTouch < chosen.lastTouch) chosen = s;
      }
      if (chosen.owner) {
        this.byOwner.delete(chosen.owner);
        chosen.owner = null;
      }
    }

    chosen.owner = actor;
    chosen.isSquadTemplate = false;
    chosen.lastTouch = ++this.clock;
    this.byOwner.set(actor, chosen);

    if (chosen.targetSig !== wantSig) {
      chosen.templateBucket = hashSquadBucket(actor.equipped, squadCount);
      this.tryComposeSlot(chosen, actor.equipped, actor.skinTone ?? 0, wantSig, actor.equippedEnchants);
    } else if (chosen.sheet.composedSignature !== wantSig) {
      this.tryComposeSlot(chosen, actor.equipped, actor.skinTone ?? 0, wantSig, actor.equippedEnchants);
    }
    return chosen;
  }

  /**
   * Resolve a pooled `ActorSheet` slot (`0..maxSlots-1`) for `actor` during batch assembly.
   * Returns `-1` when naked/stripped (`baseHumanTex`) or while the target sheet is still composing (1–2 frames).
   */
  resolveSheetSlot(actor: PooledSheetTarget, hordeMode: boolean, isLeader: boolean): number {
    if (actor.disposed) {
      this.release(actor);
      return -1;
    }
    const wantSig = equippedSignature(actor.equipped, actor.skinTone ?? 0, actor.equippedEnchants);
    if (!wantSig) {
      this.release(actor);
      return -1;
    }

    if (!hordeMode) {
      const slot = this.pickUniqueSlot(actor, wantSig, 0, this.maxSlots);
      return slot.sheet.composedSignature === wantSig ? slot.idx : -1;
    }

    const squadCount = Math.max(2, this.maxSlots - 2);
    if (isLeader) {
      const slot = this.pickUniqueSlot(actor, wantSig, squadCount, this.maxSlots);
      return slot.sheet.composedSignature === wantSig ? slot.idx : -1;
    }

    // Horde squad grunt: release any prior unique ownership so slots 4..5 stay reserved for Leaders
    // and slots 0..3 share smoothly across all squad members without re-composing every frame.
    const prev = this.byOwner.get(actor);
    if (prev) {
      this.byOwner.delete(actor);
      prev.owner = null;
    }

    // 1) Exact signature hit across squad template slots 0..3.
    for (let i = 0; i < squadCount; i++) {
      const s = this.slots[i];
      if (s.targetSig === wantSig || s.sheet.composedSignature === wantSig) {
        if (s.owner) {
          this.byOwner.delete(s.owner);
          s.owner = null;
        }
        s.isSquadTemplate = true;
        s.lastTouch = ++this.clock;
        if (s.targetSig !== wantSig) s.targetSig = wantSig;
        return s.sheet.composedSignature === s.targetSig ? s.idx : -1;
      }
    }

    // 2) Deterministic weapon-family + star-tier squad template slot (0..3).
    const bucket = hashSquadBucket(actor.equipped, squadCount);
    const slot = this.slots[bucket];
    if (slot.owner) {
      this.byOwner.delete(slot.owner);
      slot.owner = null;
    }
    slot.lastTouch = ++this.clock;
    if (!slot.targetSig || !slot.isSquadTemplate || slot.templateBucket !== bucket) {
      if (this.tryComposeSlot(slot, actor.equipped, actor.skinTone ?? 0, wantSig, actor.equippedEnchants)) {
        slot.isSquadTemplate = true;
        slot.templateBucket = bucket;
      }
    } else if (slot.sheet.composedSignature !== slot.targetSig) {
      return slot.sheet.composedSignature ? slot.idx : -1;
    }
    return slot.sheet.composedSignature ? slot.idx : -1;
  }

  /** Pre-compose a pooled `ActorSheet` for `actor` (e.g. during startup `composeAllHumanSheets`). */
  acquire(actor: PooledSheetTarget): Promise<void> {
    if (actor.disposed) {
      this.release(actor);
      return Promise.resolve();
    }
    const wantSig = equippedSignature(actor.equipped, actor.skinTone ?? 0, actor.equippedEnchants);
    if (!wantSig) {
      this.release(actor);
      return Promise.resolve();
    }
    // During startup pre-warm, avoid evicting slots already claimed by other near humans if > maxSlots exist.
    if (!this.byOwner.has(actor)) {
      let hasFreeOrMatch = false;
      for (let i = 0; i < this.maxSlots; i++) {
        const s = this.slots[i];
        if (!s.owner || s.targetSig === wantSig || s.sheet.composedSignature === wantSig) {
          hasFreeOrMatch = true;
          break;
        }
      }
      if (!hasFreeOrMatch) return Promise.resolve();
    }
    const slot = this.pickUniqueSlot(actor, wantSig, 0, this.maxSlots);
    return slot.sheet.compose(actor.equipped, actor.skinTone ?? 0, actor.equippedEnchants);
  }

  /**
   * Notify pool when an NPC's equipment changed (e.g. bandit stripped on death or respawned).
   * Stripped corpses (`equippedSignature === ""`) release unique ownership without overwriting shared squad templates,
   * switching immediately to `-1` (`baseHumanTex`, the naked boxer human sheet).
   */
  refreshIfOwned(actor: PooledSheetTarget): void {
    const slot = this.byOwner.get(actor);
    const wantSig = equippedSignature(actor.equipped, actor.skinTone ?? 0, actor.equippedEnchants);
    if (!wantSig) {
      if (slot) {
        this.byOwner.delete(actor);
        slot.owner = null;
      }
      return;
    }
    if (slot && !slot.isSquadTemplate) {
      slot.targetSig = wantSig;
      slot.templateBucket = hashSquadBucket(actor.equipped, Math.max(2, this.maxSlots - 2));
      slot.lastTouch = ++this.clock;
      void slot.sheet.compose(actor.equipped, actor.skinTone ?? 0, actor.equippedEnchants);
    }
  }

  /** Release an NPC's unique slot when far off-screen or disposed, preserving its composed texture for O(1) cache hits. */
  release(actor: PooledSheetTarget): void {
    const slot = this.byOwner.get(actor);
    if (!slot) return;
    this.byOwner.delete(actor);
    slot.owner = null;
  }

  dispose(): void {
    this.byOwner.clear();
    for (const s of this.slots) {
      s.owner = null;
      s.sheet.dispose();
    }
    this.slots.length = 0;
  }
}
