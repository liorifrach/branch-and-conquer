import { TILE, type GameState, type Point } from "@bac/shared";
import { tileCenter } from "@bac/content";
import { blockedByStructure } from "./buildings/occupancy";

export function walkable(state: GameState, x: number, y: number): boolean {
  const { width, height, terrain } = state.map;
  if (
    x < 0 ||
    y < 0 ||
    x >= width ||
    y >= height ||
    terrain[y * width + x] !== 0
  )
    return false;
  return !blockedByStructure(state, x, y);
}

export function nearestWalkable(state: GameState, point: Point): Point | null {
  const x = Math.max(
    0,
    Math.min(state.map.width - 1, Math.floor(point.x / TILE)),
  );
  const y = Math.max(
    0,
    Math.min(state.map.height - 1, Math.floor(point.y / TILE)),
  );
  for (
    let radius = 0;
    radius <= Math.max(state.map.width, state.map.height);
    radius++
  ) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        if (walkable(state, x + dx, y + dy)) return tileCenter(x + dx, y + dy);
      }
    }
  }
  return null;
}

const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** A deterministic breadth-first shortest path on a small, uniform-cost grid. */
export function findPath(
  state: GameState,
  from: Point,
  destination: Point,
  occupied?: ReadonlySet<number>,
): Point[] {
  const goal = nearestWalkable(state, destination);
  if (!goal) return [];
  const end = tileIndex(state, goal);
  return searchPath(state, from, (tile) => tile === end, occupied, end);
}

/** Find the nearest reachable tile center that satisfies an action's range. */
export function findPathTo(
  state: GameState,
  from: Point,
  accepts: (point: Point) => boolean,
  occupied?: ReadonlySet<number>,
): Point[] {
  return searchPath(
    state,
    from,
    (tile) =>
      accepts(
        tileCenter(tile % state.map.width, Math.floor(tile / state.map.width)),
      ),
    occupied,
  );
}

function tileIndex(state: GameState, point: Point): number {
  return (
    Math.floor(point.y / TILE) * state.map.width + Math.floor(point.x / TILE)
  );
}

function searchPath(
  state: GameState,
  from: Point,
  accepts: (index: number) => boolean,
  occupied?: ReadonlySet<number>,
  allowedOccupiedTile?: number,
): Point[] {
  const width = state.map.width;
  const start = tileIndex(state, from);
  const center = (index: number) =>
    tileCenter(index % width, Math.floor(index / width));
  const startCenter = center(start);
  if (
    walkable(state, start % width, Math.floor(start / width)) &&
    accepts(start)
  )
    return [startCenter];

  const parents = new Int32Array(width * state.map.height).fill(-1);
  const queue = new Int32Array(parents.length);
  let read = 0,
    write = 1;
  queue[0] = start;
  parents[start] = start;
  while (read < write) {
    const current = queue[read++]!;
    const x = current % width,
      y = Math.floor(current / width);
    for (const [dx, dy] of directions) {
      const nx = x + dx,
        ny = y + dy,
        next = ny * width + nx;
      if (
        parents[next] !== -1 ||
        (next !== allowedOccupiedTile && occupied?.has(next)) ||
        !walkable(state, nx, ny)
      )
        continue;
      parents[next] = current;
      if (accepts(next)) {
        const path: Point[] = [];
        let cursor = next;
        while (cursor !== start) {
          path.push(center(cursor));
          cursor = parents[cursor]!;
        }
        return path.reverse();
      }
      queue[write++] = next;
    }
  }
  return [];
}
