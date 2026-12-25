/** Independent craftsmanship grade; missing metadata is Normal (legacy saves). */
export type Quality = 1 | 2 | 3 | 4;
export const QUALITY_NAMES = ["Normal", "Good", "Excellent", "Masterpiece"] as const;
export const QUALITY_COLORS = ["#6b5a42", "#829097", "#dbe6ef", "#f7ca55"] as const;
export const QUALITY_MULT = [1, 1.08, 1.18, 1.30] as const;
export function getQuality(meta?: Record<string, unknown> | null): Quality {
  const q = meta?.quality;
  return q === 2 || q === 3 || q === 4 ? q : 1;
}
export function qualityName(q: Quality): string { return QUALITY_NAMES[q - 1]; }
export function qualityMult(q: Quality): number { return QUALITY_MULT[q - 1]; }
export function withQuality(meta: Record<string, unknown> | undefined, q: Quality): Record<string, unknown> | undefined {
  const next = { ...meta };
  if (q > 1) next.quality = q; else delete next.quality;
  return Object.keys(next).length ? next : undefined;
}
export function qualityFromMarks(total: number, perfects: number, misses: number): Quality {
  if (total <= 0) return 1;
  if (perfects === total) return 4;
  if (perfects === total - 1 && total > 1) return 3;
  return misses <= Math.floor(total * 0.3) && perfects >= Math.ceil(total * 0.35) ? 2 : 1;
}
export function qualityOnly(meta?: Record<string, unknown>): boolean {
  return !meta || Object.keys(meta).every(k => k === "quality");
}
export function qualityStackMatch(a?: Record<string, unknown>, b?: Record<string, unknown>): boolean {
  return qualityOnly(a) && qualityOnly(b) && getQuality(a) === getQuality(b);
}
export function qualityStat(value: number, q: Quality): number {
  return q === 1 || value <= 0 ? value : Math.max(value + 1, Math.round(value * qualityMult(q)));
}

export function arrowQualityBonus(q: Quality): number { return [0,1,2,4][q-1]; }

/** Average craftsmanship quality across 3 combined items, rounding down (1..4). */
export function averageCombinedQuality(q1: Quality, q2: Quality, q3: Quality): Quality {
  const avg = Math.floor((q1 + q2 + q3) / 3);
  return avg >= 4 ? 4 : avg === 3 ? 3 : avg === 2 ? 2 : 1;
}
