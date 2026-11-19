import {
  SUPPLY_CENTRE,
  VERDANT_DIVIDE_SUPPLY_REGION,
  createBattlefield,
} from "@bac/content";

/** Verdant Divide's size, for the half turn that mirrors a site. */
const { width, height } = createBattlefield();

/**
 * A pure 32-bit integer hash of the match seed and a pair index (the
 * MurmurHash3 finaliser). It uses only integer operations, so every platform
 * computes the same value.
 */
function mix(seed: number, pair: number): number {
  let h = (seed ^ Math.imul(pair + 1, 0x9e3779b9)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The half-turn mirror of a tile on Verdant Divide. */
const mirror = (tile: { tileX: number; tileY: number }) => ({
  tileX: width - 1 - tile.tileX,
  tileY: height - 1 - tile.tileY,
});

/**
 * The tile drop `k` (0 is the first) of a match with `seed` lands on. The
 * first crate lands on the centre tile for an even seed and on its half-turn
 * mirror for an odd seed: neither tile is equally near both sides' starting
 * Sentinels, so alternating by seed gives each side the nearer first crate in
 * half of the matches. Later drops come in pairs: drop 2p + 1 lands on a
 * region tile chosen by hashing the seed with `p`, and drop 2p + 2 on its
 * half-turn mirror, so each side gets the nearer crate of a pair once. The
 * site depends on `seed` and `k` only.
 */
export function supplyDropSite(
  seed: number,
  k: number,
): { tileX: number; tileY: number } {
  if (k === 0)
    return (seed >>> 0) % 2 === 0
      ? { ...SUPPLY_CENTRE }
      : mirror(SUPPLY_CENTRE);
  const region = VERDANT_DIVIDE_SUPPLY_REGION;
  const tile = region[mix(seed, (k - 1) >> 1) % region.length]!;
  return k % 2 === 1 ? { tileX: tile.tileX, tileY: tile.tileY } : mirror(tile);
}
