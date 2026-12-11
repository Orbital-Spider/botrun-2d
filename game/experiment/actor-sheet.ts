import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { type EquipSlot, type EquippedMap, ITEMS, type ItemDef, drawPrototypeIcon } from "./data/items";
import { scene } from "./world";

const SHEET_COLS = 27;
const SHEET_W = SHEET_COLS * 96;
const SHEET_H = 768;
const CELL = 96;
// Row indices matching 8-dir order: 0:east 1:SE 2:south 3:SW 4:west 5:NW 6:north 7:NE
const NORTH_ROWS = new Set([5, 6, 7]);

const FRONT_ORDER: readonly EquipSlot[] = [
  "wings", "back", "pants", "boots", "chest", "shoulders", "gloves", "head", "weapon1", "weapon2",
];
const BACK_ORDER: readonly EquipSlot[] = [
  "pants", "boots", "chest", "shoulders", "gloves", "head", "weapon1", "weapon2", "back", "wings",
];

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

const fallbackWeaponCache = new Map<string, Promise<HTMLImageElement | null>>();

function getFallbackWeaponImage(item: ItemDef): Promise<HTMLImageElement | null> {
  let cached = fallbackWeaponCache.get(item.id);
  if (!cached) {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext("2d");
    if (ctx) drawPrototypeIcon(ctx, item);
    cached = loadImage(c.toDataURL());
    fallbackWeaponCache.set(item.id, cached);
  }
  return cached;
}

async function loadWeaponImage(item?: ItemDef): Promise<HTMLImageElement | null> {
  if (!item) return null;
  if (item.icon) {
    const loaded = await loadImage(item.icon);
    if (loaded) return loaded;
  }
  return getFallbackWeaponImage(item);
}

type HandSocket = { x: number; y: number; angle: number; dx: number; dy: number; behind: boolean };
const HAND_SOCKETS: readonly HandSocket[] = [
  { x: 51, y: 53, angle: 34, dx: 1, dy: 0, behind: false },
  { x: 43, y: 55, angle: 66, dx: 0.7, dy: 0.6, behind: false },
  { x: 38, y: 54, angle: 122, dx: 0, dy: 0.9, behind: false },
  { x: 39, y: 54, angle: 148, dx: -0.7, dy: 0.6, behind: false },
  { x: 44, y: 53, angle: -152, dx: -1, dy: 0, behind: true },
  { x: 42, y: 52, angle: -125, dx: -0.7, dy: -0.6, behind: true },
  { x: 58, y: 53, angle: -34, dx: 0, dy: -0.9, behind: true },
  { x: 56, y: 52, angle: -18, dx: 0.7, dy: -0.6, behind: false },
];

const OFFHAND_SOCKETS: readonly HandSocket[] = [
  { x: 52, y: 52, angle: 22, dx: 1, dy: 0, behind: true },
  { x: 55, y: 54, angle: 36, dx: 0.7, dy: 0.6, behind: true },
  { x: 58, y: 54, angle: 58, dx: 0, dy: 0.9, behind: false },
  { x: 52, y: 55, angle: 114, dx: -0.7, dy: 0.6, behind: false },
  { x: 45, y: 53, angle: 146, dx: -1, dy: 0, behind: false },
  { x: 40, y: 52, angle: -162, dx: -0.7, dy: -0.6, behind: false },
  { x: 38, y: 53, angle: -146, dx: 0, dy: -0.9, behind: true },
  { x: 48, y: 52, angle: -54, dx: 0.7, dy: -0.6, behind: true },
];

function stampWeaponRow(
  ctx: CanvasRenderingContext2D,
  weaponImg: HTMLImageElement,
  row: number,
  isOffhand = false,
  isTwoHandMelee = false
) {
  const s = isOffhand ? OFFHAND_SOCKETS[row] : HAND_SOCKETS[row];
  const sy = row * CELL;
  const phaseSign = isOffhand ? -1 : 1;
  const drawAt = (col: number, ox: number, oy: number, extraDeg: number) => {
    const cx = col * CELL + s.x + ox;
    const cy = sy + s.y + oy;
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(((s.angle + extraDeg + 45) * Math.PI) / 180);
    const size = isTwoHandMelee ? 27 : 23;
    const gripX = ((isTwoHandMelee ? 8 : 7) / 32) * size;
    const gripY = ((isTwoHandMelee ? 23 : 25) / 32) * size;
    ctx.drawImage(weaponImg, -gripX, -gripY, size, size);
    ctx.restore();
  };

  drawAt(0, 0, 0, 0);
  for (let f = 0; f < 6; f++) {
    const swing = Math.sin((f / 6) * Math.PI * 2) * phaseSign;
    drawAt(1 + f, s.dx * swing * 3, Math.abs(swing) * -1.5 + s.dy * swing * 2, swing * 18);
  }
  const punchThrust = isOffhand ? [1, 7, 10, 4, -2, -1] : [-3, -5, 9, 11, 5, 1];
  const punchDeg = isOffhand ? [-12, 34, 48, 18, -22, -6] : [-32, -48, 42, 54, 22, 4];
  for (let f = 0; f < 6; f++) {
    drawAt(7 + f, s.dx * punchThrust[f], s.dy * punchThrust[f] - (f === 2 || f === 3 ? 3 : 0), punchDeg[f]);
  }
  for (let f = 0; f < 7; f++) {
    const lift = f >= 2 && f <= 4 ? -3 : 0;
    drawAt(20 + f, -s.dx * 2, lift, -14 * phaseSign);
  }
}

export function equippedSignature(equipped: EquippedMap): string {
  let out = "";
  for (const slot of FRONT_ORDER) {
    const v = equipped[slot];
    if (v) out += `${slot}:${v}|`;
  }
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
  private lastSig: string | null = null;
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

  onUpdate(fn: () => void) {
    this.listeners.push(fn);
  }

  async compose(equipped: EquippedMap): Promise<void> {
    if (this.disposed) return;
    const sig = equippedSignature(equipped);
    if (sig === this.lastSig) return;
    const token = ++this.version;
    const baseImg = await loadImage(this.baseUrl);
    if (!baseImg || this.disposed || token !== this.version) return;

    const weapon1Item = equipped.weapon1 ? ITEMS[equipped.weapon1] : undefined;
    const weapon2Item = equipped.weapon2 ? ITEMS[equipped.weapon2] : undefined;
    const [weapon1Img, weapon2Img, ...layerEntries] = await Promise.all([
      loadWeaponImage(weapon1Item),
      loadWeaponImage(weapon2Item),
      ...(Object.entries(equipped) as [EquipSlot, string | undefined][]).map(async ([slot, id]) => {
        const sheetUrl = id ? ITEMS[id]?.sheet : undefined;
        if (!sheetUrl) return [slot, null] as const;
        return [slot, await loadImage(sheetUrl)] as const;
      }),
    ]);
    if (this.disposed || token !== this.version) return;

    const layers = new Map<EquipSlot, HTMLImageElement>();
    for (const [slot, img] of layerEntries) {
      if (img) layers.set(slot, img);
    }

    const ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SHEET_W, SHEET_H);

    const w1TwoHandMelee = Boolean(weapon1Item?.twoHanded && !weapon1Item.id.startsWith("weapon-bow"));
    for (let row = 0; row < 8; row++) {
      const sy = row * CELL;
      const order = NORTH_ROWS.has(row) ? BACK_ORDER : FRONT_ORDER;
      const behindBase = NORTH_ROWS.has(row) ? [] : ["wings", "back"];

      if (weapon1Img && HAND_SOCKETS[row].behind) stampWeaponRow(ctx, weapon1Img, row, false, w1TwoHandMelee);
      if (weapon2Img && OFFHAND_SOCKETS[row].behind) stampWeaponRow(ctx, weapon2Img, row, true);

      for (const slot of behindBase) {
        const img = layers.get(slot as EquipSlot);
        if (img) ctx.drawImage(img, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);
      }

      ctx.drawImage(baseImg, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);

      for (const slot of order) {
        if (behindBase.includes(slot)) continue;
        const img = layers.get(slot);
        if (img) ctx.drawImage(img, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);
      }

      if (weapon1Img && !HAND_SOCKETS[row].behind) stampWeaponRow(ctx, weapon1Img, row, false, w1TwoHandMelee);
      if (weapon2Img && !OFFHAND_SOCKETS[row].behind) stampWeaponRow(ctx, weapon2Img, row, true);
    }

    this.lastSig = sig;
    this.texture.update(true);
    for (const fn of this.listeners) fn();
  }

  drawSouthIdle(ctx: CanvasRenderingContext2D, width: number, height: number) {
    if (this.disposed) return;
    const src = (this.texture.getContext() as unknown as CanvasRenderingContext2D).canvas;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    const srcW = Math.min(CELL, Math.round(width / 2));
    const srcH = Math.min(CELL, Math.round(height / 2));
    const sx = Math.floor((CELL - srcW) / 2);
    const sy = 2 * CELL + Math.floor((CELL - srcH) / 2);
    ctx.drawImage(src, sx, sy, srcW, srcH, 0, 0, srcW * 2, srcH * 2);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.length = 0;
    this.texture.dispose();
  }
}

export interface PooledSheetTarget {
  equipped: EquippedMap;
  mat: { diffuseTexture: unknown };
  mesh: { isDisposed: () => boolean };
}

interface PoolSlot {
  sheet: ActorSheet;
  owner: PooledSheetTarget | null;
  targetSig: string | null;
  lastTouch: number;
}

/**
 * Viewport-scoped LRU pool of `2592x768` `ActorSheet` compositors for NPC humans.
 * Caps human NPC texture memory to `maxSlots` sheets (~48 MB max instead of unbounded O(N) MMO crowds),
 * reusing matching `equippedSignature` sheets in O(1) without redrawing when actors re-enter view.
 */
export class ActorSheetPool {
  private readonly baseUrl: string;
  private readonly fallbackTex: Texture;
  private readonly maxSlots: number;
  private readonly slots: PoolSlot[] = [];
  private readonly byOwner = new Map<PooledSheetTarget, PoolSlot>();
  private clock = 1;

  constructor(baseUrl: string, fallbackTex: Texture, maxSlots = 6) {
    this.baseUrl = baseUrl;
    this.fallbackTex = fallbackTex;
    this.maxSlots = Math.max(2, maxSlots);
  }

  /** Acquire or refresh a pooled `ActorSheet` for `actor` before/while inside the camera + shadow frustum. */
  acquire(actor: PooledSheetTarget): Promise<void> {
    const wantSig = equippedSignature(actor.equipped);
    const existing = this.byOwner.get(actor);
    if (existing) {
      existing.lastTouch = ++this.clock;
      if (existing.targetSig === wantSig) {
        if (existing.sheet.composedSignature === wantSig) {
          actor.mat.diffuseTexture = existing.sheet.texture;
        }
        return Promise.resolve();
      }
      existing.targetSig = wantSig;
      return this.composeSlot(existing, actor, wantSig);
    }

    // 1) Exact signature cache hit among unowned slots (zero Canvas2D redraw!).
    let chosen: PoolSlot | undefined;
    for (const s of this.slots) {
      if (!s.owner && s.sheet.composedSignature === wantSig) {
        chosen = s;
        break;
      }
    }

    // 2) Least-recently-used unowned slot, or allocate up to `maxSlots`.
    if (!chosen) {
      if (this.slots.length < this.maxSlots) {
        chosen = {
          sheet: new ActorSheet(`NPC pool ${this.slots.length + 1}`, this.baseUrl),
          owner: null,
          targetSig: null,
          lastTouch: 0,
        };
        this.slots.push(chosen);
      } else {
        for (const s of this.slots) {
          if (!s.owner && (!chosen || s.lastTouch < chosen.lastTouch)) {
            chosen = s;
          }
        }
      }
    }

    // 3) Fallback if more than `maxSlots` human NPCs are simultaneously in view: evict oldest slot.
    if (!chosen) {
      chosen = this.slots[0];
      for (const s of this.slots) {
        if (s.lastTouch < chosen.lastTouch) chosen = s;
      }
      if (chosen.owner) {
        chosen.owner.mat.diffuseTexture = this.fallbackTex;
        this.byOwner.delete(chosen.owner);
        chosen.owner = null;
      }
    }

    chosen.owner = actor;
    chosen.targetSig = wantSig;
    chosen.lastTouch = ++this.clock;
    this.byOwner.set(actor, chosen);

    if (chosen.sheet.composedSignature === wantSig) {
      actor.mat.diffuseTexture = chosen.sheet.texture;
      return Promise.resolve();
    }
    actor.mat.diffuseTexture = this.fallbackTex;
    return this.composeSlot(chosen, actor, wantSig);
  }

  private composeSlot(slot: PoolSlot, actor: PooledSheetTarget, wantSig: string): Promise<void> {
    return slot.sheet.compose(actor.equipped).then(() => {
      if (slot.owner === actor && slot.targetSig === wantSig && !actor.mesh.isDisposed()) {
        actor.mat.diffuseTexture = slot.sheet.texture;
      }
    });
  }

  /** Notify pool when an in-view NPC's equipment changed (e.g., bandit stripped on death or respawned). */
  refreshIfOwned(actor: PooledSheetTarget): void {
    if (this.byOwner.has(actor)) {
      void this.acquire(actor);
    }
  }

  /** Release an NPC's slot when far off-screen or disposed, preserving its composed texture for O(1) cache hits. */
  release(actor: PooledSheetTarget): void {
    const slot = this.byOwner.get(actor);
    if (!slot) return;
    this.byOwner.delete(actor);
    slot.owner = null;
    if (!actor.mesh.isDisposed()) {
      actor.mat.diffuseTexture = this.fallbackTex;
    }
  }
}
