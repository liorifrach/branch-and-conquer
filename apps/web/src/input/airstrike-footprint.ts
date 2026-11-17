import { airstrikeDrops } from "@bac/content";
import type { Battlefield, PlayerId } from "@bac/shared";

export interface AimedTile {
  tileX: number;
  tileY: number;
}

/**
 * The tiles an airstrike aimed at (`tileX`, `tileY`) would hit, in column
 * order. It asks `airstrikeDrops`, the function the flight itself uses, about
 * a flight aimed at that tile, so the aiming preview can never disagree with
 * the real impacts: the center and its two horizontal neighbours, or only the
 * in-bounds ones at a map edge. A tile off the map gives no tiles, because the
 * airstrike command would be refused there.
 */
export function airstrikeFootprint(
  owner: PlayerId,
  tileX: number,
  tileY: number,
  map: Pick<Battlefield, "width" | "height">,
): AimedTile[] {
  if (
    !Number.isInteger(tileX) ||
    !Number.isInteger(tileY) ||
    tileX < 0 ||
    tileY < 0 ||
    tileX >= map.width ||
    tileY >= map.height
  )
    return [];
  return airstrikeDrops(
    { owner, headquartersId: 0, tileX, tileY, startTick: 0 },
    map.width,
  )
    .map((drop) => ({ tileX: drop.tileX, tileY }))
    .sort((a, b) => a.tileX - b.tileX);
}
