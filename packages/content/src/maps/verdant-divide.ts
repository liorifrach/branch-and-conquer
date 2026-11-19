import {
  TERRAIN_FOREST,
  TERRAIN_LAKE,
  TERRAIN_MUD,
  TERRAIN_ROCK,
  type Battlefield,
} from "@bac/shared";
import { tileCenter } from "../coordinates";

/** Fixed competitive layout; the seed changes ground detail, not starting fairness. */
export function createBattlefield(): Battlefield {
  const width = 40,
    height = 28;
  const terrain = Array<number>(width * height).fill(0);
  const paintMirrored = (tiles: readonly [number, number][], kind: number) => {
    for (const [x, y] of tiles) {
      terrain[y * width + x] = kind;
      terrain[(height - 1 - y) * width + (width - 1 - x)] = kind;
    }
  };
  const rocks: [number, number][] = [
    [17, 3],
    [18, 3],
    [17, 4],
    [18, 4],
    [16, 5],
    [17, 5],
    [17, 11],
    [18, 11],
    [17, 12],
    [18, 12],
    [12, 18],
    [13, 18],
    [12, 19],
    [13, 19],
    [11, 20],
    [7, 3],
    [8, 3],
    [7, 4],
  ];
  const lakes: [number, number][] = [
    [11, 2],
    [12, 2],
    [13, 2],
    [11, 3],
    [12, 3],
    [13, 3],
    [12, 4],
  ];
  const forests: [number, number][] = [
    [14, 7],
    [15, 7],
    [14, 8],
    [15, 8],
    [16, 8],
    [4, 21],
    [5, 21],
    [6, 21],
    [4, 22],
    [5, 22],
  ];
  const mud: [number, number][] = [
    [22, 22],
    [23, 22],
    [22, 23],
    [23, 23],
    [24, 23],
    [23, 3],
    [24, 3],
    [23, 4],
    [24, 4],
  ];
  paintMirrored(lakes, TERRAIN_LAKE);
  paintMirrored(forests, TERRAIN_FOREST);
  paintMirrored(mud, TERRAIN_MUD);
  paintMirrored(rocks, TERRAIN_ROCK);
  return {
    width,
    height,
    terrain,
    deposits: [
      { id: 1, ...tileCenter(8, 8), amount: 9000 },
      { id: 2, ...tileCenter(31, 19), amount: 9000 },
      { id: 3, ...tileCenter(20, 7), amount: 7000 },
      { id: 4, ...tileCenter(19, 20), amount: 7000 },
    ],
  };
}
