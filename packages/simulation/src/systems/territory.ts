import type { GameState, PlayerId, TerritoryState } from "@bac/shared";
import { TERRITORY, type TerritoryRules } from "@bac/content";
import { headquarters } from "../entities";
import { tileOf } from "../buildings/occupancy";

/** Each player's headquarters tile, or undefined when either is missing. */
function hqTiles(
  state: Readonly<GameState>,
):
  | [{ tileX: number; tileY: number }, { tileX: number; tileY: number }]
  | undefined {
  const blue = headquarters(state, 0),
    red = headquarters(state, 1);
  if (!blue || !red) return undefined;
  return [tileOf(blue), tileOf(red)];
}

const distanceSq = (
  x: number,
  y: number,
  hq: { tileX: number; tileY: number },
) => (x - hq.tileX) ** 2 + (y - hq.tileY) ** 2;

/**
 * The territory at the start of a match: each player owns the tiles within
 * `startRadiusTiles` of its headquarters. A tile within both radii goes to
 * the nearer headquarters, and an exact tie stays neutral.
 */
export function startTerritory(
  state: Readonly<GameState>,
  rules: TerritoryRules = TERRITORY,
): TerritoryState {
  const { width, height } = state.map;
  const owner = Array<number>(width * height).fill(-1);
  const hqs = hqTiles(state);
  if (hqs) {
    const limit = rules.startRadiusTiles ** 2;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const d0 = distanceSq(x, y, hqs[0]),
          d1 = distanceSq(x, y, hqs[1]);
        if (d0 <= limit && (d1 > limit || d0 < d1)) owner[y * width + x] = 0;
        else if (d1 <= limit && (d0 > limit || d1 < d0))
          owner[y * width + x] = 1;
      }
  }
  return { owner, progress: Array<number>(width * height).fill(0) };
}

/** The tile's owner, or null for a neutral or off-map tile. */
export function territoryOwner(
  state: Readonly<GameState>,
  tileX: number,
  tileY: number,
): PlayerId | null {
  const { width, height } = state.map;
  if (
    !state.territory ||
    tileX < 0 ||
    tileY < 0 ||
    tileX >= width ||
    tileY >= height
  )
    return null;
  const owner = state.territory.owner[tileY * width + tileX];
  return owner === 0 || owner === 1 ? owner : null;
}

/** Whether the tile lies within `coreRadiusTiles` of a headquarters. */
export function isCoreTile(
  state: Readonly<GameState>,
  tileX: number,
  tileY: number,
  rules: TerritoryRules = TERRITORY,
): boolean {
  const hqs = hqTiles(state);
  if (!hqs) return false;
  const limit = rules.coreRadiusTiles ** 2;
  return hqs.some((hq) => distanceSq(tileX, tileY, hq) <= limit);
}
