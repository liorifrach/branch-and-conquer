import type { GameState } from "@bac/shared";

/**
 * Advances the match's seeded xorshift32 generator and returns its new
 * value, an integer from 1 to 2^32 - 1. Outcomes that need chance call this
 * from the simulation only, so snapshots and replays repeat them exactly.
 */
export function nextRandom(state: GameState): number {
  let x = state.randomState >>> 0 || 1;
  x ^= x << 13;
  x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5;
  x >>>= 0;
  state.randomState = x;
  return x;
}

/** Whether `value` is a state the generator can hold: an integer 1..2^32-1. */
export const validRandomState = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 1 &&
  value <= 0xffffffff;
