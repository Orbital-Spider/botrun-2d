import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { scene } from "./world";

export type EquipSlot =
  | "head"
  | "shoulders"
  | "chest"
  | "gloves"
  | "weapon1"
  | "wings"
  | "back"
  | "pants"
  | "boots"
  | "weapon2";

export const LEFT_SLOTS: readonly { slot: EquipSlot; label: string }[] = [
  { slot: "head", label: "head" },
  { slot: "shoulders", label: "shld" },
  { slot: "chest", label: "chest" },
  { slot: "gloves", label: "gloves" },
  { slot: "weapon1", label: "W1" },
];

export const RIGHT_SLOTS: readonly { slot: EquipSlot; label: string }[] = [
  { slot: "wings", label: "wings" },
  { slot: "back", label: "back" },
  { slot: "pants", label: "pants" },
  { slot: "boots", label: "boots" },
  { slot: "weapon2", label: "W2" },
];

export interface ItemStats {
  hp?: number;
  power?: number;
  speed?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  slot: EquipSlot;
  grade: "cloth" | "leather" | "metal";
  star: 0 | 1 | 2 | 3;
  nextId?: string;
  stats: ItemStats;
  /** 1920x768 transparent layer sheet matching game/human-combat.png */
  sheet?: string;
  /** Optional 32x32 PixelLab icon URL; falls back to simple shape icon */
  icon?: string;
  /** Simple shape colors for prototype 32x32 icon rendering */
  palette: [string, string, string];
}

export type EquippedMap = Partial<Record<EquipSlot, string>>;

const SHEET_W = 1920;
const SHEET_H = 768;
const CELL = 96;
// Row indices matching main.ts directions:
// 0:east 1:south-east 2:south 3:south-west 4:west 5:north-west 6:north 7:north-east
const NORTH_ROWS = new Set([5, 6, 7]);

const FRONT_ORDER: readonly EquipSlot[] = [
  "wings", "back", "pants", "boots", "chest", "shoulders", "gloves", "head", "weapon1", "weapon2",
];
const BACK_ORDER: readonly EquipSlot[] = [
  "pants", "boots", "chest", "shoulders", "gloves", "head", "weapon1", "weapon2", "back", "wings",
];

export const ITEMS: Record<string, ItemDef> = {
  "cloth-hands-0": {
    id: "cloth-hands-0",
    name: "Cloth Wraps",
    slot: "gloves",
    grade: "cloth",
    star: 0,
    nextId: "cloth-hands-1",
    stats: { hp: 5, speed: 1 },
    sheet: "./equipment/cloth-hands-0.png",
    palette: ["#d8ccb2", "#b4a383", "#7d6d55"],
  },
  "cloth-hands-1": {
    id: "cloth-hands-1",
    name: "Cloth Gloves",
    slot: "gloves",
    grade: "cloth",
    star: 1,
    nextId: "cloth-hands-2",
    stats: { hp: 10, speed: 2 },
    sheet: "./equipment/cloth-hands-1.png",
    palette: ["#c9ae84", "#9e8159", "#695237"],
  },
  "cloth-hands-2": {
    id: "cloth-hands-2",
    name: "Thick Cloth Gloves",
    slot: "gloves",
    grade: "cloth",
    star: 2,
    nextId: "cloth-hands-3",
    stats: { hp: 20, power: 1, speed: 3 },
    sheet: "./equipment/cloth-hands-2.png",
    palette: ["#a87d52", "#7d5837", "#4f3620"],
  },
  "cloth-hands-3": {
    id: "cloth-hands-3",
    name: "Thick Padded Cloth Gloves",
    slot: "gloves",
    grade: "cloth",
    star: 3,
    stats: { hp: 40, power: 2, speed: 5 },
    sheet: "./equipment/cloth-hands-3.png",
    palette: ["#8f6139", "#c4944d", "#452a16"],
  },
};

export function sumEquipmentStats(equipped: EquippedMap): Required<ItemStats> {
  let hp = 0, power = 0, speed = 0;
  for (const id of Object.values(equipped)) {
    const item = id ? ITEMS[id] : undefined;
    if (!item) continue;
    hp += item.stats.hp ?? 0;
    power += item.stats.power ?? 0;
    speed += item.stats.speed ?? 0;
  }
  return { hp, power, speed };
}

export function findCombinableGroups(bag: string[]): { itemId: string; indices: number[] }[] {
  const byId = new Map<string, number[]>();
  bag.forEach((id, i) => {
    if (!ITEMS[id]?.nextId) return;
    const list = byId.get(id) ?? [];
    list.push(i);
    byId.set(id, list);
  });
  const groups: { itemId: string; indices: number[] }[] = [];
  for (const [itemId, indices] of byId) {
    if (indices.length >= 3) groups.push({ itemId, indices: indices.slice(0, 3) });
  }
  return groups;
}

export function combineThree(bag: string[], itemId: string): string | null {
  const next = ITEMS[itemId]?.nextId;
  if (!next) return null;
  const matches: number[] = [];
  for (let i = 0; i < bag.length && matches.length < 3; i++) {
    if (bag[i] === itemId) matches.push(i);
  }
  if (matches.length < 3) return null;
  // Replace first match with upgraded item, remove the other two.
  bag[matches[0]] = next;
  bag.splice(matches[2], 1);
  bag.splice(matches[1], 1);
  return next;
}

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

/**
 * Offscreen per-actor sprite-sheet compositor.
 * Bakes the base mannequin + all equipped item layers onto one 1920x768 DynamicTexture
 * so each human stays 1 mesh, 1 draw call, and 1 real-time shadow caster.
 */
export class ActorSheet {
  readonly texture: DynamicTexture;
  private readonly baseUrl: string;
  private version = 0;
  private listeners: (() => void)[] = [];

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

  onUpdate(fn: () => void) {
    this.listeners.push(fn);
  }

  async compose(equipped: EquippedMap): Promise<void> {
    const token = ++this.version;
    const baseImg = await loadImage(this.baseUrl);
    if (!baseImg || token !== this.version) return;

    const layerEntries = await Promise.all(
      (Object.entries(equipped) as [EquipSlot, string | undefined][]).map(async ([slot, id]) => {
        const sheetUrl = id ? ITEMS[id]?.sheet : undefined;
        if (!sheetUrl) return [slot, null] as const;
        return [slot, await loadImage(sheetUrl)] as const;
      })
    );
    if (token !== this.version) return;

    const layers = new Map<EquipSlot, HTMLImageElement>();
    for (const [slot, img] of layerEntries) {
      if (img) layers.set(slot, img);
    }

    const ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SHEET_W, SHEET_H);

    // Draw row-by-row so back/wings sit behind the body when facing south
    // and in front of the body when facing north.
    for (let row = 0; row < 8; row++) {
      const sy = row * CELL;
      const order = NORTH_ROWS.has(row) ? BACK_ORDER : FRONT_ORDER;
      const behindBase = NORTH_ROWS.has(row) ? [] : ["wings", "back"];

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
    }

    this.texture.update(true);
    for (const fn of this.listeners) fn();
  }

  /** Draw the live south-facing idle cell (row 2, col 0) for the inventory preview. */
  drawSouthIdle(ctx: CanvasRenderingContext2D, width: number, height: number) {
    const src = (this.texture.getContext() as unknown as CanvasRenderingContext2D).canvas;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    // Row 2 is "south", col 0 is "idle" in the 96x96 grid.
    ctx.drawImage(src, 0, 2 * CELL, CELL, CELL, 0, 0, width, height);
  }
}

/** Draw a simple 32x32 pixel-art prototype icon onto a 32x32 canvas context. */
export function drawPrototypeIcon(ctx: CanvasRenderingContext2D, item: ItemDef) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 32, 32);
  const [light, mid, dark] = item.palette;

  if (item.slot === "gloves") {
    // Simple pair of cloth wraps/gloves that visibly bulk up from 0* to 3*.
    const star = item.star;
    const drawOne = (ox: number, oy: number) => {
      // Outline / cuff shadow
      ctx.fillStyle = dark;
      if (star === 0) {
        // Fingerless hand wrap
        ctx.fillRect(ox + 1, oy + 6, 9, 10);
        ctx.fillStyle = mid;
        ctx.fillRect(ox + 2, oy + 7, 7, 8);
        ctx.fillStyle = light;
        ctx.fillRect(ox + 2, oy + 8, 7, 2);
        ctx.fillRect(ox + 2, oy + 12, 7, 2);
      } else {
        // Full-fingered glove, thickening with star level
        const extra = star >= 2 ? 1 : 0;
        // Fingers
        ctx.fillRect(ox + 1, oy + 2, 2, 6);
        ctx.fillRect(ox + 4, oy + 1, 2, 7);
        ctx.fillRect(ox + 7, oy + 2, 2, 6);
        // Thumb
        ctx.fillRect(ox - 1, oy + 8, 3, 4);
        // Palm & cuff
        ctx.fillRect(ox + 0 - extra, oy + 7, 10 + extra * 2, 10 + star);
        ctx.fillStyle = mid;
        ctx.fillRect(ox + 1, oy + 3, 1, 5);
        ctx.fillRect(ox + 4, oy + 2, 1, 6);
        ctx.fillRect(ox + 7, oy + 3, 1, 5);
        ctx.fillRect(ox + 1 - extra, oy + 8, 8 + extra * 2, 8 + star);
        // Highlight & folded/padded cuff details
        ctx.fillStyle = light;
        ctx.fillRect(ox + 2, oy + 8, 6, 3);
        if (star >= 2) {
          // Folded thick cuff
          ctx.fillRect(ox + 0, oy + 14, 10, 3);
        }
        if (star >= 3) {
          // Quilted knuckle pads + ochre trim
          ctx.fillStyle = mid;
          ctx.fillRect(ox + 1, oy + 7, 8, 2);
          ctx.fillStyle = light;
          ctx.fillRect(ox + 1, oy + 15, 8, 2);
          ctx.fillStyle = dark;
          ctx.fillRect(ox + 3, oy + 11, 4, 1);
        }
      }
    };
    drawOne(5, 7);
    drawOne(17, 9);
  }
}
