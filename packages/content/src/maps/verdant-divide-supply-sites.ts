import { TILE, type Battlefield } from "@bac/shared";
import { FOOTPRINT } from "../buildings";

export interface SupplySite {
  tileX: number;
  tileY: number;
}

/**
 * Neutral crate sites on Verdant Divide, in the order the seeded generator
 * indexes them. The list is closed under the map's half turn, so both
 * headquarters face the same set of sites.
 */
export const VERDANT_DIVIDE_SUPPLY_SITES: readonly Readonly<SupplySite>[] =
  Object.freeze([
    Object.freeze({ tileX: 20, tileY: 3 }),
    Object.freeze({ tileX: 20, tileY: 10 }),
    Object.freeze({ tileX: 19, tileY: 17 }),
    Object.freeze({ tileX: 19, tileY: 24 }),
  ]);

/**
 * Headquarters tiles placed by `createGame` on Verdant Divide. The map does
 * not carry them, so site validation needs them separately.
 */
export const VERDANT_DIVIDE_HEADQUARTERS_TILES: readonly Readonly<SupplySite>[] =
  Object.freeze([
    Object.freeze({ tileX: 5, tileY: 13 }),
    Object.freeze({ tileX: 34, tileY: 14 }),
  ]);

/**
 * Throws unless every site is a whole, in-bounds, open tile that is not a
 * crystal deposit and not inside a headquarters footprint or its exit ring,
 * and the list is non-empty and closed under the half turn.
 */
export function validateSupplySites(
  map: Battlefield,
  sites: readonly Readonly<SupplySite>[],
  headquarters: readonly Readonly<SupplySite>[] = VERDANT_DIVIDE_HEADQUARTERS_TILES,
): void {
  if (sites.length === 0) throw new Error("No supply drop sites");
  const ring = FOOTPRINT.headquarters + 1;
  for (const { tileX, tileY } of sites) {
    const name = `Supply site ${tileX},${tileY}`;
    if (
      !Number.isInteger(tileX) ||
      !Number.isInteger(tileY) ||
      tileX < 0 ||
      tileY < 0 ||
      tileX >= map.width ||
      tileY >= map.height
    )
      throw new Error(`${name} is not a tile on the map`);
    if (map.terrain[tileY * map.width + tileX] !== 0)
      throw new Error(`${name} is not open ground`);
    if (
      map.deposits.some(
        (d) =>
          Math.floor(d.x / TILE) === tileX && Math.floor(d.y / TILE) === tileY,
      )
    )
      throw new Error(`${name} is a crystal deposit`);
    if (
      headquarters.some(
        (hq) =>
          Math.max(Math.abs(hq.tileX - tileX), Math.abs(hq.tileY - tileY)) <=
          ring,
      )
    )
      throw new Error(`${name} blocks a headquarters or its exits`);
    if (
      !sites.some(
        (s) =>
          s.tileX === map.width - 1 - tileX &&
          s.tileY === map.height - 1 - tileY,
      )
    )
      throw new Error(`${name} has no half-turn counterpart`);
  }
}
