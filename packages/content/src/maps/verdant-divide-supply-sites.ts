import { TILE, type Battlefield } from "@bac/shared";
import { FOOTPRINT } from "../buildings";
import { createBattlefield } from "./verdant-divide";

export interface SupplySite {
  tileX: number;
  tileY: number;
}

/**
 * Headquarters tiles placed by `createGame` on Verdant Divide. The map does
 * not carry them, so the region and site validation need them separately.
 */
export const VERDANT_DIVIDE_HEADQUARTERS_TILES: readonly Readonly<SupplySite>[] =
  Object.freeze([
    Object.freeze({ tileX: 5, tileY: 13 }),
    Object.freeze({ tileX: 34, tileY: 14 }),
  ]);

/**
 * The centre tile of Verdant Divide. A 40x28 half-turn map has no single
 * centre tile; this one and its half-turn mirror (19,14) are both 13
 * `findPath` steps from both headquarters' facing exits, (7,13) and (32,14).
 * The starting Sentinels are not balanced, though: the nearest is 12 tiles
 * from (20,13) for Blue (8,13) and 11 for Red (31,13), and the other way
 * round for (19,14). With the first crate always here, Red took it in 24 of
 * 24 computer-vs-computer matches, so the first crate lands here for an even
 * seed and on the mirror for an odd seed (12 of 24 each way).
 */
export const SUPPLY_CENTRE: Readonly<SupplySite> = Object.freeze({
  tileX: 20,
  tileY: 13,
});

/** The middle band of columns later crates may land in. */
const BAND = { minTileX: 11, maxTileX: 28 };
/** Rows this close to the top or bottom edge are left out. */
const EDGE_MARGIN = 2;
/** Tiles within this Chebyshev distance of a deposit are left out. */
const DEPOSIT_CLEARANCE = 2;
/** Minimum Chebyshev distance from each headquarters' centre tile. */
const HEADQUARTERS_DISTANCE = 10;

const chebyshev = (a: SupplySite, b: SupplySite) =>
  Math.max(Math.abs(a.tileX - b.tileX), Math.abs(a.tileY - b.tileY));

/**
 * The tiles later crates may land on, in row-major order: open tiles whose
 * 3x3 neighbourhood is open, inside the middle band of columns, at least
 * `EDGE_MARGIN` rows from the top and bottom, with no crystal deposit within
 * `DEPOSIT_CLEARANCE` tiles and at least `HEADQUARTERS_DISTANCE` tiles from
 * every headquarters. On a half-turn symmetric map the result is closed under
 * the half turn.
 */
export function supplyRegion(
  map: Battlefield,
  headquarters: readonly Readonly<SupplySite>[] = VERDANT_DIVIDE_HEADQUARTERS_TILES,
): SupplySite[] {
  const open = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < map.width &&
    y < map.height &&
    map.terrain[y * map.width + x] === 0;
  const deposits = map.deposits.map((d) => ({
    tileX: Math.floor(d.x / TILE),
    tileY: Math.floor(d.y / TILE),
  }));
  const region: SupplySite[] = [];
  for (let tileY = EDGE_MARGIN; tileY <= map.height - 1 - EDGE_MARGIN; tileY++)
    for (let tileX = BAND.minTileX; tileX <= BAND.maxTileX; tileX++) {
      const tile = { tileX, tileY };
      let clear = true;
      for (let dy = -1; dy <= 1 && clear; dy++)
        for (let dx = -1; dx <= 1 && clear; dx++)
          clear = open(tileX + dx, tileY + dy);
      if (
        clear &&
        deposits.every((d) => chebyshev(d, tile) > DEPOSIT_CLEARANCE) &&
        headquarters.every((hq) => chebyshev(hq, tile) >= HEADQUARTERS_DISTANCE)
      )
        region.push(tile);
    }
  return region;
}

/**
 * The supply region of Verdant Divide, computed once from the map in
 * row-major order. Later crates index it with the seed hash, so the order is
 * part of the schedule.
 */
export const VERDANT_DIVIDE_SUPPLY_REGION: readonly Readonly<SupplySite>[] =
  Object.freeze(
    supplyRegion(createBattlefield()).map((tile) => Object.freeze(tile)),
  );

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

/**
 * Throws unless the centre site is one of the region's tiles. The centre on
 * its own is not closed under the half turn, so it is checked by membership
 * in the validated region instead of by `validateSupplySites`. Because that
 * region is closed under the half turn, the centre's mirror, where the first
 * crate of odd seeds lands, is then in the region too.
 */
export function validateSupplyCentre(
  region: readonly Readonly<SupplySite>[],
  centre: Readonly<SupplySite>,
): void {
  if (!region.some((t) => t.tileX === centre.tileX && t.tileY === centre.tileY))
    throw new Error(
      `Supply centre ${centre.tileX},${centre.tileY} is not in the region`,
    );
}
