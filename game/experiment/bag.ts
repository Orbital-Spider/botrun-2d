import { getQuality, qualityOnly, qualityStackMatch, withQuality, qualityMult, arrowQualityBonus } from "./quality";
import {
  ARROW_IDS_BEST_FIRST,
  BAIT_IDS_BEST_FIRST,
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  ITEMS,
  LOOT,
  bagSortCompare,
  getAxeWoodcuttingTier,
  getFishingRodTier,
  getHammerMiningBonusTier,
  getSlotEnchant,
  isArrow,
  isBaitItem,
  isCampFuel,
  isChest,
  isLoot,
  isPickaxeTool,
  isStackableItem,
  normalizeLegacyItemId,
} from "./data/items";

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

export interface SavedBagSlot {
  readonly id: string;
  readonly qty: number;
  readonly meta?: Record<string, unknown>;
  readonly markedSell?: boolean;
}

export type BagInitEntry = string | { id: string; qty?: number; meta?: Record<string, unknown> };

export interface BagDerivedSnapshot {
  readonly version: number;
  readonly usedSlots: number;
  readonly arrowCount: number;
  readonly bestArrowId: string | null;
  readonly bestArrowBonus: number;
  readonly bestFood: { uid: number; id: string; qty: number } | null;
  readonly bestDrink: { uid: number; id: string; qty: number } | null;
  readonly hasRawFood: boolean;
  readonly woodCount: number;
  readonly bestAxeStar: number | null;
  readonly hasPickaxe: boolean;
  readonly bestHammerStar: 0 | 1 | 2 | 3 | null;
  readonly bestRodStar: 0 | 1 | 2 | 3 | null;
  readonly bestBaitId: string | null;
  readonly totalBaitCount: number;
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
    this.slots.sort((a, b) => bagSortCompare(a.id, b.id) || getSlotEnchant(b.meta) - getSlotEnchant(a.meta) || getQuality(b.meta) - getQuality(a.meta) || a.uid - b.uid);
    this.touch();
  }

  /** Whether at least 1 unit (or `qty` units when `requireAll` is true) of `id` can enter the bag. */
  canAdd(rawId: string, qty = 1, meta?: Record<string, unknown>, requireAll = false): boolean {
    const id = normalizeLegacyItemId(rawId);
    if (qty <= 0 || !this.isValidId(id)) return false;
    if (qualityOnly(meta) && isStackableItem(id) && (!isChest(id) || !meta)) {
      if (this.slots.some(s => s.id === id && qualityStackMatch(s.meta, meta))) return true;
      return this.slots.length < this.capacity;
    }
    const free = this.capacity - this.slots.length;
    return requireAll ? free >= qty : free >= 1;
  }

  /**
   * Add up to `qty` units of `id` within capacity, auto-sorting on change.
   * Returns the number of units actually added (`0..qty`).
   */
  add(rawId: string, qty = 1, meta?: Record<string, unknown>): number {
    const id = normalizeLegacyItemId(rawId);
    const n = Math.floor(qty);
    if (n <= 0 || !this.isValidId(id)) return 0;

    if (qualityOnly(meta) && isStackableItem(id) && (!isChest(id) || !meta)) {
      const existing = this.slots.find(s => s.id === id && qualityStackMatch(s.meta, meta));
      if (existing) {
        existing.qty += n;
        this.touch();
        return n;
      }
      if (this.slots.length >= this.capacity) return 0;
      this.slots.push({ uid: this.nextUid++, id, qty: n, ...(meta ? { meta: { ...meta } } : {}) });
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

  has(rawId: string): boolean {
    const id = normalizeLegacyItemId(rawId);
    return this.slots.some(s => s.id === id && s.qty > 0);
  }

  count(rawId: string): number {
    const id = normalizeLegacyItemId(rawId);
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
  removeById(rawId: string, qty = 1): number {
    const id = normalizeLegacyItemId(rawId);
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
  replaceByUid(uid: number, rawNextId: string, nextMeta?: Record<string, unknown>): number | null {
    const nextId = normalizeLegacyItemId(rawNextId);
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

  /** Export external FIFO container parcel queues for versioned Auto-Save (Guardrail #4). */
  exportParcels(): Record<string, ContainerParcel[]> {
    const out: Record<string, ContainerParcel[]> = {};
    for (const [cid, q] of this.parcelQueues.entries()) {
      if (q.length === 0) continue;
      out[cid] = q.map(p => ({
        items: [...p.items],
        gold: p.gold,
        ...(p.source ? { source: p.source } : {}),
      }));
    }
    return out;
  }

  /**
   * Restore serialized Bag slots and external FIFO parcel queues cleanly, filtering out any removed/unknown
   * item IDs and preserving Guardrail #4 (`parcelQueue.length <= owned container count`).
   * Returns newly assigned `uid`s for slots that had `markedSell: true`.
   */
  restoreSavedState(
    slots: readonly SavedBagSlot[],
    parcels: Record<string, readonly ContainerParcel[]>,
    capacity?: number
  ): number[] {
    const cap = Math.max(25, Math.floor(capacity ?? DEFAULT_BAG_CAPACITY), slots.length + 4);
    this.capacity = cap;
    this.slots.length = 0;
    this.parcelQueues.clear();
    const markedUids: number[] = [];

    for (let i = 0; i < slots.length; i++) {
      const entry = slots[i];
      if (!entry || typeof entry.id !== "string") continue;
      const normId = normalizeLegacyItemId(entry.id);
      if (!this.isValidId(normId)) continue;
      const rawQty = Number.isFinite(entry.qty) ? Math.floor(entry.qty) : 1;
      if (rawQty <= 0) continue;

      if (ITEMS[normId]) {
        const rawEnch = entry.meta && typeof entry.meta === "object" ? Number((entry.meta as { enchant?: unknown }).enchant) : 0;
        const cleanMeta = withQuality(
          { ...(ITEMS[normId].backKind === "quiver" ? {quiverQty: entry.meta?.quiverQty, quiverArrowId: entry.meta?.quiverArrowId, quiverQuality: getQuality({quality: entry.meta?.quiverQuality})} : {}), ...(rawEnch === 1 || rawEnch === 2 || rawEnch === 3 ? {enchant:rawEnch} : {}) }, getQuality(entry.meta));
        if (this.slots.length >= this.capacity) continue;
        const uid = this.nextUid++;
        this.slots.push({
          uid,
          id: normId,
          qty: 1,
          ...(cleanMeta ? { meta: cleanMeta } : {}),
        });
        if (entry.markedSell) markedUids.push(uid);
      } else if (isStackableItem(normId)) {
        const meta = isChest(normId) ? undefined : withQuality(undefined, getQuality(entry.meta));
        const existing = this.slots.find(s => s.id === normId && qualityStackMatch(s.meta, meta));
        if (existing) {
          existing.qty += rawQty;
          if (entry.markedSell && !isChest(normId) && !markedUids.includes(existing.uid)) {
            markedUids.push(existing.uid);
          }
        } else if (this.slots.length < this.capacity) {
          const uid = this.nextUid++;
          this.slots.push({ uid, id: normId, qty: rawQty, ...(meta ? { meta } : {}) });
          if (entry.markedSell && !isChest(normId)) markedUids.push(uid);
        }
      }
    }

    this.sort();

    if (parcels && typeof parcels === "object") {
      for (const [cid, list] of Object.entries(parcels)) {
        if (!CHESTS[cid] || !Array.isArray(list) || this.count(cid) <= 0) continue;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (!p || typeof p !== "object") continue;
          const cleanItems = Array.isArray(p.items)
            ? p.items.filter((x: unknown): x is string => typeof x === "string" && this.isValidId(x))
            : [];
          const cleanGold = Number.isFinite(p.gold) ? Math.max(0, Math.floor(p.gold)) : 0;
          const cleanSrc = typeof p.source === "string" && p.source.length > 0 ? p.source.slice(0, 48) : undefined;
          this.enqueueParcel(cid, { items: cleanItems, gold: cleanGold, ...(cleanSrc ? { source: cleanSrc } : {}) });
        }
        this.trimParcelQueueToOwned(cid);
      }
    }

    return markedUids;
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
    if (qualityOnly(meta) && isStackableItem(id) && (!isChest(id) || !meta)) {
      const existing = this.slots.find(s => s.id === id && qualityStackMatch(s.meta, meta));
      if (existing) {
        existing.qty += n;
        return;
      }
      if (this.slots.length >= this.capacity) return;
      this.slots.push({ uid: this.nextUid++, id, qty: n, ...(meta ? { meta: { ...meta } } : {}) });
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
    let bestRodStar: 0 | 1 | 2 | 3 | null = null;
    let totalBaitCount = 0;
    const baitPresent = new Set<string>();
    let bestFood: { uid: number; id: string; qty: number } | null = null;
    let bestFoodHp = -1;
    let bestFoodStar = -1;
    let bestDrink: { uid: number; id: string; qty: number } | null = null;
    let bestDrinkEp = -1;
    let bestArrowId: string | null = null;
    let bestArrowBonus = -1;

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.qty <= 0) continue;
      const id = s.id;
      if (isArrow(id)) {
        arrowCount += s.qty;
        const bonus = (LOOT[id].arrowBonusDmg ?? 0) + arrowQualityBonus(getQuality(s.meta));
        if (bonus > bestArrowBonus) {bestArrowId = id; bestArrowBonus = bonus;}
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
      const rodTier = getFishingRodTier(id);
      if (rodTier !== null) {
        if (bestRodStar === null || rodTier > bestRodStar) bestRodStar = rodTier;
      }
      if (isBaitItem(id)) {
        totalBaitCount += s.qty;
        baitPresent.add(id);
      }
      const def = LOOT[id];
      if (!def) continue;
      if (def.cookable) hasRawFood = true;
      if (def.isFood && def.healHp) {
        const star = def.star ?? -1;
        const foodHp = def.healHp * qualityMult(getQuality(s.meta));
        if (foodHp > bestFoodHp || (foodHp === bestFoodHp && star > bestFoodStar)) {
          bestFoodHp = foodHp;
          bestFoodStar = star;
          bestFood = { uid: s.uid, id, qty: s.qty };
        }
      }
      if (def.isDrink && def.restoreEp) {
        const drinkEp = def.restoreEp * qualityMult(getQuality(s.meta));
        if (drinkEp > bestDrinkEp) {
          bestDrinkEp = drinkEp;
          bestDrink = { uid: s.uid, id, qty: s.qty };
        }
      }
    }


    let bestBaitId: string | null = null;
    for (const bid of BAIT_IDS_BEST_FIRST) {
      if (baitPresent.has(bid)) {
        bestBaitId = bid;
        break;
      }
    }

    this.cached = {
      version: this._version,
      usedSlots: this.slots.length,
      arrowCount,
      bestArrowId,
      bestArrowBonus,
      bestFood,
      bestDrink,
      hasRawFood,
      woodCount,
      bestAxeStar,
      hasPickaxe,
      bestHammerStar,
      bestRodStar,
      bestBaitId,
      totalBaitCount,
    };
    return this.cached;
  }
}
