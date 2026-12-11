/**
 * Pure zero-Babylon deterministic 32-bit PRNG (Mulberry32 + Murmur3/FNV-1a avalanche hashing)
 * for Botrun 2D's Seeded Director, road splines, set-piece stamps, and Weird Event Deck.
 */

export interface SeededRng {
  /** Uniform float in `[0, 1)`. */
  next(): number;
  /** Uniform integer in `[minIncl, maxIncl]` (inclusive). */
  int(minIncl: number, maxIncl: number): number;
  /** Uniform float in `[min, max)`. */
  range(min: number, max: number): number;
  /** True with probability `prob` (`0..1`). */
  chance(prob: number): boolean;
  /** Uniform element pick from a non-empty readonly array. */
  pick<T>(arr: readonly T[]): T;
  /** Returns a new Fisher-Yates shuffled copy of `arr`. */
  shuffle<T>(arr: readonly T[]): T[];
}

function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Deterministic 32-bit avalanche hash across arbitrary numeric & string seed components. */
export function hashSeed(...parts: (number | string)[]): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (typeof part === "number") {
      const n = Number.isFinite(part) ? Math.trunc(part) : 0;
      h ^= 0x9e3779b9;
      h = Math.imul(h, 0x01000193);
      h ^= n & 0xffff;
      h = Math.imul(h, 0x01000193);
      h ^= (n >>> 16) & 0xffff;
      h = Math.imul(h, 0x01000193);
    } else {
      h ^= 0x7f4a7c15;
      h = Math.imul(h, 0x01000193);
      for (let j = 0; j < part.length; j++) {
        h ^= part.charCodeAt(j);
        h = Math.imul(h, 0x01000193);
      }
    }
  }
  const mixed = fmix32(h);
  return mixed !== 0 ? mixed : 0x9e3779b9;
}

/** Create a deterministic Mulberry32 `SeededRng` stream from any 32-bit seed. */
export function createRng(seed: number): SeededRng {
  let s = fmix32(seed >>> 0) || 0x6d2b79f5;

  const next = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (minIncl: number, maxIncl: number): number => {
    const lo = Math.ceil(Math.min(minIncl, maxIncl));
    const hi = Math.floor(Math.max(minIncl, maxIncl));
    if (hi <= lo) return lo;
    return lo + Math.floor(next() * (hi - lo + 1));
  };

  const range = (min: number, max: number): number => min + next() * (max - min);

  const chance = (prob: number): boolean => {
    if (prob <= 0) return false;
    if (prob >= 1) return true;
    return next() < prob;
  };

  const pick = <T>(arr: readonly T[]): T => {
    if (arr.length === 0) {
      throw new Error("SeededRng.pick called on an empty array");
    }
    return arr[Math.floor(next() * arr.length)];
  };

  const shuffle = <T>(arr: readonly T[]): T[] => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  };

  return { next, int, range, chance, pick, shuffle };
}

/** Derive an isolated deterministic RNG stream for `(runSeed, chunkIndex, branchId[, salt])`. */
export function createChunkRng(
  runSeed: number,
  chunkIndex: number,
  branchId: string,
  salt?: string | number
): SeededRng {
  return createRng(
    salt !== undefined
      ? hashSeed(runSeed, chunkIndex, branchId, salt)
      : hashSeed(runSeed, chunkIndex, branchId)
  );
}

let seedNonce = 0;

/** Roll a fresh non-zero 24-bit unsigned run seed (`1..0xFFFFFF`) suitable for `#RRGGBB`-style hex display. */
export function createRunSeed(): number {
  seedNonce = (seedNonce + 1) >>> 0;
  let raw = 0;
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    raw = buf[0] ^ Math.imul(seedNonce, 0x9e3779b9);
  } else {
    raw = hashSeed(Date.now(), seedNonce, Math.floor(Math.random() * 0xffffffff));
  }
  const seed24 = (fmix32(raw) >>> 0) & 0xffffff;
  return seed24 !== 0 ? seed24 : 0x7a4f2c;
}

/** Roll a fresh 24-bit run seed guaranteed to differ from `prevSeed` so new Bots never repeat a dead Bot's road. */
export function nextDistinctRunSeed(prevSeed: number): number {
  const prev24 = (prevSeed >>> 0) & 0xffffff;
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = createRunSeed();
    if (candidate !== prev24) return candidate;
  }
  const fallback = ((prev24 ^ 0x5a9c3f) & 0xffffff) || 0x3c8e51;
  return fallback !== prev24 ? fallback : 0x7a4f2c;
}

/** Format a run seed as a 6-character uppercase hex tag (e.g. `#7A4F2C`). */
export function formatSeedHex(seed: number): string {
  const hex24 = ((seed >>> 0) & 0xffffff) || 0x7a4f2c;
  return `#${hex24.toString(16).toUpperCase().padStart(6, "0")}`;
}
