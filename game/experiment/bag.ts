import {
  ARROW_IDS_BEST_FIRST,
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  ITEMS,
  LOOT,
  bagSortCompare,
  getAxeWoodcuttingTier,
  getHammerMiningBonusTier,
  getSlotEnchant,
  isArrow,
  isCampFuel,
  isChest,
  isLoot,
  isPickaxeTool,
  isStackableItem,
} from "./equipment";

/**
 * Queued drop parcel stored externally per container ID (Guardrail #4: never put on `BagSlot.meta`,
 * so `0★–3★` Chests and Material Packs merge into `<= 8` clean stacked Bag slots).
 */
export interface ContainerParcel {
  readonly items: readonly string[];
  readonly gold: number;
  readonly source?: string;
}

export interface BagSlot {
  readonly uid: number;
  id: string;
  qty: number;
  /** Optional per-instance MMO metadata (enchants, affixes, sockets, crafter tag). */
  meta?: Record<string, unknown>;
}

export type BagInitEntry = string | { id: string; qty?: number; meta?: Record<string, unknown> };

export interface BagDerivedSnapshot {
  readonly version: number;
  readonly usedSlots: number;
  readonly arrowCount: number;
  readonly bestArrowId: string | null;
  readonly bestFood: { uid: number; id: string; qty: number } | null;
  readonly bestDrink: { uid: number; id: string; qty: number } | null;
  readonly hasRawFood: boolean;
  readonly woodCount: number;
  readonly bestAxeStar: number | null;
  readonly hasPickaxe: boolean;
  readonly bestHammerStar: 0 | 1 | 2 | 3 | null;
}

/**
 * Slot-based O(<=capacity) inventory bag with immutable slot UIDs and O(1) version-cached HUD counters.
 * - Stackable items (loot & chests without instance `meta`) merge into one BagSlot (`qty >= 1`).
 * - Equipment pieces (`ITEMS`) occupy 1 slot each (`qty = 1`) with distinct `uid`s so live drag/combine never races.
 */
export class Bag {
  readonly slots: BagSlot[] = [];
  private capacity: number;
  private nextUid = 1;
  private _version = 1;
  private cached: BagDerivedSnapshot | null = null;
  /** External FIFO drop-parcel queues keyed by container ID (`chest-*` / `pack-*`; Guardrail #4). */
  private readonly parcelQueues = new Map<string, ContainerParcel[]>();

  constructor(initial: readonly BagInitEntry[] = [], capacity = DEFAULT_BAG_CAPACITY) {
    this.capacity = Math.max(25, Math.floor(capacity));
    if (initial.length > 0) this.reset(initial);
  }

  get version(): number {
    return this._version;
  }

  get length(): number {
    return this.slots.length;
  }

  getCapacity(): number {
    return this.capacity;
  }

  setCapacity(cap: number): number {
    this.capacity = Math.max(25, Math.floor(cap));
    this.touch();
    return this.capacity;
  }

  private touch(): void {
    this._version++;
    this.cached = null;
  }

  private isValidId(id: string): boolean {
    return Boolean(ITEMS[id] || CHESTS[id] || LOOT[id]);
  }

  /** Sort slots in-place by RPG category order (higher enchant first on identical gear) while preserving each slot's immutable `uid`. */
  sort(): void {
    this.slots.sort((a, b) => bagSortCompare(a.id, b.id) || getSlotEnchant(b.meta) - getSlotEnchant(a.meta) || a.uid - b.uid);
    this.touch();
  }

  /** Whether at least 1 unit (or `qty` units when `requireAll` is true) of `id` can enter the bag. */
  canAdd(id: string, qty = 1, meta?: Record<string, unknown>, requireAll = false): boolean {
    if (qty <= 0 || !this.isValidId(id)) return false;
    if (!meta && isStackableItem(id)) {
      if (this.slots.some(s => s.id === id && !s.meta)) return true;
      return this.slots.length < this.capacity;
    }
    const free = this.capacity - this.slots.length;
    return requireAll ? free >= qty : free >= 1;
  }

  /**
   * Add up to `qty` units of `id` within capacity, auto-sorting on change.
   * Returns the number of units actually added (`0..qty`).
   */
  add(id: string, qty = 1, meta?: Record<string, unknown>): number {
    const n = Math.floor(qty);
    if (n <= 0 || !this.isValidId(id)) return 0;

    if (!meta && isStackableItem(id)) {
      const existing = this.slots.find(s => s.id === id && !s.meta);
      if (existing) {
        existing.qty += n;
        this.touch();
        return n;
      }
      if (this.slots.length >= this.capacity) return 0;
      this.slots.push({ uid: this.nextUid++, id, qty: n });
      this.sort();
      return n;
    }

    const free = Math.max(0, this.capacity - this.slots.length);
    const toAdd = Math.min(n, free);
    if (toAdd <= 0) return 0;
    for (let i = 0; i < toAdd; i++) {
      this.slots.push({
        uid: this.nextUid++,
        id,
        qty: 1,
        ...(meta ? { meta: { ...meta } } : {}),
      });
    }
    this.sort();
    return toAdd;
  }

  /**
   * Add 1 stacked container (`chest-*` / `pack-*`) and append its rolled mob drop parcel to the external FIFO queue.
   * Keeps `BagSlot.meta` undefined so identical star containers stack cleanly into one slot (Guardrail #4).
   */
  addContainer(id: string, parcel?: ContainerParcel): boolean {
    if (this.add(id, 1) <= 0) return false;
    if (parcel) this.enqueueParcel(id, parcel);
    return true;
  }

  enqueueParcel(id: string, parcel: ContainerParcel): void {
    let q = this.parcelQueues.get(id);
    if (!q) {
      q = [];
      this.parcelQueues.set(id, q);
    }
    q.push({ items: [...parcel.items], gold: parcel.gold, source: parcel.source });
  }

  dequeueParcel(id: string): ContainerParcel | undefined {
    const q = this.parcelQueues.get(id);
    if (!q || q.length === 0) return undefined;
    const next = q.shift();
    if (q.length === 0) this.parcelQueues.delete(id);
    return next;
  }

  dequeueParcels(id: string, maxCount: number): ContainerParcel[] {
    const out: ContainerParcel[] = [];
    const n = Math.max(0, Math.floor(maxCount));
    for (let i = 0; i < n; i++) {
      const p = this.dequeueParcel(id);
      if (!p) break;
      out.push(p);
    }
    return out;
  }

  peekParcel(id: string): ContainerParcel | undefined {
    return this.parcelQueues.get(id)?.[0];
  }

  queuedParcelCount(id: string): number {
    return this.parcelQueues.get(id)?.length ?? 0;
  }

  getQueuedParcelItemIds(): string[] {
    const out: string[] = [];
    for (const q of this.parcelQueues.values()) {
      for (let i = 0; i < q.length; i++) {
        const items = q[i].items;
        for (let j = 0; j < items.length; j++) out.push(items[j]);
      }
    }
    return out;
  }

  private trimParcelQueueToOwned(id: string): void {
    const q = this.parcelQueues.get(id);
    if (!q) return;
    const owned = this.count(id);
    if (owned <= 0) {
      this.parcelQueues.delete(id);
    } else if (q.length > owned) {
      q.splice(0, q.length - owned);
    }
  }

  /** Add up to `qty` units, spilling any excess onto the ground callback so rewards never vanish. */
  addOrSpill(
    id: string,
    qty: number,
    onSpill?: (itemId: string, count: number, meta?: Record<string, unknown>) => void,
    meta?: Record<string, unknown>
  ): { added: number; spilled: number } {
    const total = Math.max(0, Math.floor(qty));
    const added = this.add(id, total, meta);
    const spilled = total - added;
    if (spilled > 0) onSpill?.(id, spilled, meta);
    return { added, spilled };
  }

  has(id: string): boolean {
    return this.slots.some(s => s.id === id && s.qty > 0);
  }

  count(id: string): number {
    let total = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.id === id) total += s.qty;
    }
    return total;
  }

  findByUid(uid: number): BagSlot | undefined {
    return this.slots.find(s => s.uid === uid);
  }

  /**
   * Remove up to `qty` units (default: entire slot) from the exact slot with `uid`.
   * Safe against concurrent live-loot mutations: if `uid` already vanished, removes 0 without touching other slots.
   */
  removeByUid(uid: number, qty?: number): number {
    const idx = this.slots.findIndex(s => s.uid === uid);
    if (idx === -1) return 0;
    const slot = this.slots[idx];
    const take = qty === undefined ? slot.qty : Math.min(slot.qty, Math.max(0, Math.floor(qty)));
    if (take <= 0) return 0;
    const removedId = slot.id;
    slot.qty -= take;
    if (slot.qty <= 0) this.slots.splice(idx, 1);
    this.trimParcelQueueToOwned(removedId);
    this.touch();
    return take;
  }

  /** Remove up to `qty` units matching `id` across slots. Returns units removed. */
  removeById(id: string, qty = 1): number {
    let rem = Math.max(0, Math.floor(qty));
    let removed = 0;
    for (let i = this.slots.length - 1; i >= 0 && rem > 0; i--) {
      const s = this.slots[i];
      if (s.id !== id) continue;
      const take = Math.min(s.qty, rem);
      s.qty -= take;
      rem -= take;
      removed += take;
      if (s.qty <= 0) this.slots.splice(i, 1);
    }
    if (removed > 0) {
      this.trimParcelQueueToOwned(id);
      this.touch();
    }
    return removed;
  }

  /** Replace a 1-unit equipment slot in-place by `uid` (returns new slot `uid`, or `null` if not found). */
  replaceByUid(uid: number, nextId: string, nextMeta?: Record<string, unknown>): number | null {
    if (!this.isValidId(nextId)) return null;
    const idx = this.slots.findIndex(s => s.uid === uid);
    if (idx === -1) return null;
    if (!nextMeta && isStackableItem(nextId)) {
      this.slots.splice(idx, 1);
      this.add(nextId, 1);
      return this.slots.find(s => s.id === nextId && !s.meta)?.uid ?? null;
    }
    const nextUid = this.nextUid++;
    this.slots[idx] = {
      uid: nextUid,
      id: nextId,
      qty: 1,
      ...(nextMeta ? { meta: { ...nextMeta } } : {}),
    };
    this.sort();
    return nextUid;
  }

  /** Replace entire bag contents cleanly (ignoring capacity only if explicitly expanding, else respecting capacity). */
  reset(entries: readonly BagInitEntry[]): void {
    this.slots.length = 0;
    this.parcelQueues.clear();
    for (const entry of entries) {
      if (typeof entry === "string") {
        this.addNoSort(entry, 1);
      } else {
        this.addNoSort(entry.id, entry.qty ?? 1, entry.meta);
      }
    }
    this.sort();
  }

  private addNoSort(id: string, qty: number, meta?: Record<string, unknown>): void {
    const n = Math.floor(qty);
    if (n <= 0 || !this.isValidId(id)) return;
    if (!meta && isStackableItem(id)) {
      const existing = this.slots.find(s => s.id === id && !s.meta);
      if (existing) {
        existing.qty += n;
        return;
      }
      if (this.slots.length >= this.capacity) return;
      this.slots.push({ uid: this.nextUid++, id, qty: n });
      return;
    }
    const free = Math.max(0, this.capacity - this.slots.length);
    const toAdd = Math.min(n, free);
    for (let i = 0; i < toAdd; i++) {
      this.slots.push({
        uid: this.nextUid++,
        id,
        qty: 1,
        ...(meta ? { meta: { ...meta } } : {}),
      });
    }
  }

  /** O(1) version-cached derived HUD/combat snapshot (recomputed only after a bag mutation). */
  snapshot(): BagDerivedSnapshot {
    if (this.cached && this.cached.version === this._version) return this.cached;

    let arrowCount = 0;
    let hasRawFood = false;
    let woodCount = 0;
    let bestAxeStar: number | null = null;
    let hasPickaxe = false;
    let bestHammerStar: 0 | 1 | 2 | 3 | null = null;
    let bestFood: { uid: number; id: string; qty: number } | null = null;
    let bestFoodHp = -1;
    let bestFoodStar = -1;
    let bestDrink: { uid: number; id: string; qty: number } | null = null;
    let bestDrinkEp = -1;
    const arrowPresent = new Set<string>();

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.qty <= 0) continue;
      const id = s.id;
      if (isArrow(id)) {
        arrowCount += s.qty;
        arrowPresent.add(id);
      }
      if (isCampFuel(id)) {
        woodCount += s.qty;
      }
      const axTier = getAxeWoodcuttingTier(id);
      if (axTier !== null) {
        if (bestAxeStar === null || axTier > bestAxeStar) bestAxeStar = axTier;
      }
      if (!hasPickaxe && isPickaxeTool(id)) {
        hasPickaxe = true;
      }
      const hamTier = getHammerMiningBonusTier(id);
      if (hamTier !== null) {
        if (bestHammerStar === null || hamTier > bestHammerStar) bestHammerStar = hamTier;
      }
      const def = LOOT[id];
      if (!def) continue;
      if (def.cookable) hasRawFood = true;
      if (def.isFood && def.healHp) {
        const star = def.star ?? -1;
        if (def.healHp > bestFoodHp || (def.healHp === bestFoodHp && star > bestFoodStar)) {
          bestFoodHp = def.healHp;
          bestFoodStar = star;
          bestFood = { uid: s.uid, id, qty: s.qty };
        }
      }
      if (def.isDrink && def.restoreEp) {
        if (def.restoreEp > bestDrinkEp) {
          bestDrinkEp = def.restoreEp;
          bestDrink = { uid: s.uid, id, qty: s.qty };
        }
      }
    }

    let bestArrowId: string | null = null;
    for (const aid of ARROW_IDS_BEST_FIRST) {
      if (arrowPresent.has(aid)) {
        bestArrowId = aid;
        break;
      }
    }

    this.cached = {
      version: this._version,
      usedSlots: this.slots.length,
      arrowCount,
      bestArrowId,
      bestFood,
      bestDrink,
      hasRawFood,
      woodCount,
      bestAxeStar,
      hasPickaxe,
      bestHammerStar,
    };
    return this.cached;
  }
}
