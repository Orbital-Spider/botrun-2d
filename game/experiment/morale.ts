import { baseSpecies, type MobKind } from "./data/creatures";
/** One temperament roll per life. Zero means stand and fight. */
export function moraleThreshold(kind: MobKind, roll = Math.random(), threshold = Math.random()): number {
  const species = baseSpecies(kind);
  if (species === "chicken" || species === "pig" || species === "cow") return roll < 0.84 ? 0.55 + threshold * 0.30 : 0;
  if (species === "boar" || species === "wolf" || species === "bear") return roll < 0.36 ? 0.18 + threshold * 0.24 : 0;
  if (species === "human") return roll < 0.22 ? 0.999 : roll < 0.64 ? 0.22 + threshold * 0.48 : 0;
  return roll < 0.02 ? 0.09 + threshold * 0.08 : 0;
}
