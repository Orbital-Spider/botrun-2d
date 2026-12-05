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

export interface ChestDef {
  id: string;
  name: string;
  tier: "wooden" | "red" | "prismatic";
  frames: readonly string[];
}

const SPIN_DIRS = [
  "south", "south-west", "west", "north-west", "north", "north-east", "east", "south-east",
] as const;

const chestFrames = (uuid: string) =>
  SPIN_DIRS.map(d => `./meadow/woodland/${uuid}-${d}.png`);

export const CHESTS: Record<string, ChestDef> = {
  "chest-wooden": {
    id: "chest-wooden",
    name: "Wooden Chest",
    tier: "wooden",
    frames: chestFrames("e4b348b6-32e7-48cc-b773-e4761dda06b6"),
  },
  "chest-red": {
    id: "chest-red",
    name: "Red & Gold Chest",
    tier: "red",
    frames: chestFrames("42b0b671-4d02-437a-b2a2-768efad1376e"),
  },
  "chest-prismatic": {
    id: "chest-prismatic",
    name: "Prismatic Chest",
    tier: "prismatic",
    frames: chestFrames("df87103e-c960-469d-8979-6d941a690476"),
  },
};

export function isChest(id: string): boolean {
  return id in CHESTS;
}

/** Roll a random chest tier (tougher enemies have better odds). */
export function rollChestId(danger = 0): string {
  const r = Math.random();
  const prismatic = 0.06 + danger * 0.06;
  const red = 0.24 + danger * 0.14;
  if (r < prismatic) return "chest-prismatic";
  if (r < prismatic + red) return "chest-red";
  return "chest-wooden";
}

/** Open a chest into zero, one, or several items (plus optional bonus gold). */
export function openChest(chestId: string): { items: string[]; gold: number } {
  const chest = CHESTS[chestId];
  if (!chest) return { items: [], gold: 0 };
  const r = Math.random();
  if (chest.tier === "wooden") {
    if (r < 0.1) return { items: [], gold: 0 }; // rarely empty
    if (r < 0.72) return { items: ["cloth-hands-0"], gold: 1 };
    if (r < 0.94) return { items: ["cloth-hands-1"], gold: 2 };
    return { items: [r < 0.985 ? "cloth-hands-2" : "cloth-hands-3"], gold: 3 };
  }
  if (chest.tier === "red") {
    if (r < 0.45) return { items: ["cloth-hands-1"], gold: 3 };
    if (r < 0.8) return { items: ["cloth-hands-2"], gold: 4 };
    if (r < 0.92) return { items: ["cloth-hands-1", "cloth-hands-1"], gold: 4 };
    return { items: ["cloth-hands-3"], gold: 5 };
  }
  // Prismatic
  if (r < 0.4) return { items: ["cloth-hands-2", "cloth-hands-2"], gold: 6 };
  if (r < 0.82) return { items: ["cloth-hands-3"], gold: 8 };
  return { items: ["cloth-hands-3", "cloth-hands-2"], gold: 10 };
}

/** Roll randomized NPC equipment weighted by road progress (0 = south, 1 = north). */
export function rollNpcEquipment(danger = 0): EquippedMap {
  const r = Math.random();
  let gloves = "cloth-hands-0";
  if (r < 0.05 + danger * 0.22) gloves = "cloth-hands-3";
  else if (r < 0.18 + danger * 0.35) gloves = "cloth-hands-2";
  else if (r < 0.48 + danger * 0.3) gloves = "cloth-hands-1";
  return { gloves };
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

/** Draw a simple 32x32 pixel-art prototype icon onto a 32x32 canvas context, filling the frame. */
export function drawPrototypeIcon(ctx: CanvasRenderingContext2D, item: ItemDef) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 32, 32);
  const [light, mid, dark] = item.palette;

  if (item.slot === "gloves") {
    const star = item.star;
    const drawOne = (ox: number, oy: number) => {
      ctx.fillStyle = dark;
      if (star === 0) {
        // Fingerless cloth wraps — bold, filling most of the 32x32 slot
        ctx.fillRect(ox + 1, oy + 4, 13, 16);
        ctx.fillStyle = mid;
        ctx.fillRect(ox + 2, oy + 5, 11, 14);
        ctx.fillStyle = light;
        ctx.fillRect(ox + 2, oy + 7, 11, 3);
        ctx.fillRect(ox + 2, oy + 13, 11, 3);
        ctx.fillStyle = dark;
        ctx.fillRect(ox + 2, oy + 10, 11, 1);
      } else {
        const extra = star >= 2 ? 1 : 0;
        // Fingers
        ctx.fillRect(ox + 2, oy + 1, 3, 8);
        ctx.fillRect(ox + 6, oy + 0, 3, 9);
        ctx.fillRect(ox + 10, oy + 1, 3, 8);
        // Thumb
        ctx.fillRect(ox - 1, oy + 9, 4, 6);
        // Palm & cuff
        ctx.fillRect(ox + 1 - extra, oy + 8, 13 + extra * 2, 13 + star);
        ctx.fillStyle = mid;
        ctx.fillRect(ox + 3, oy + 2, 1, 7);
        ctx.fillRect(ox + 7, oy + 1, 1, 8);
        ctx.fillRect(ox + 11, oy + 2, 1, 7);
        ctx.fillRect(ox + 0, oy + 10, 2, 4);
        ctx.fillRect(ox + 2 - extra, oy + 9, 11 + extra * 2, 11 + star);
        // Palm highlight
        ctx.fillStyle = light;
        ctx.fillRect(ox + 3, oy + 10, 9, 4);
        if (star >= 2) {
          // Sturdy wrist cuff
          ctx.fillRect(ox + 1, oy + 18, 13, 4);
          ctx.fillStyle = dark;
          ctx.fillRect(ox + 1, oy + 17, 13, 1);
        }
        if (star >= 3) {
          // Padded knuckle stitching + ochre cuff trim
          ctx.fillStyle = mid;
          ctx.fillRect(ox + 2, oy + 8, 11, 3);
          ctx.fillStyle = light;
          ctx.fillRect(ox + 1, oy + 19, 13, 3);
          ctx.fillStyle = dark;
          ctx.fillRect(ox + 4, oy + 14, 7, 1);
        }
      }
    };
    drawOne(2, 4);
    drawOne(15, 7);
  }
}
