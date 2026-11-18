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
  occupied = new Set<number>(),
): Point[] {
  const goal = nearestWalkable(state, destination);
  if (!goal) return [];
  const width = state.map.width;
  const end = Math.floor(goal.y / TILE) * width + Math.floor(goal.x / TILE);
  return findPathToAny(state, from, (tile) => tile === end, occupied);
}

/** Finds the shortest route to any matching walkable tile in stable neighbor order. */
export function findPathToAny(
  state: GameState,
  from: Point,
  isGoal: (tile: number) => boolean,
  occupied = new Set<number>(),
): Point[] {
  const width = state.map.width;
  const start = Math.floor(from.y / TILE) * width + Math.floor(from.x / TILE);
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
    if (isGoal(current)) {
      const path: Point[] = [];
      let cursor = current;
      do {
        path.push(tileCenter(cursor % width, Math.floor(cursor / width)));
        cursor = parents[cursor]!;
      } while (cursor !== start);
      return path.reverse();
    }
    for (const [dx, dy] of directions) {
      const nx = x + dx,
        ny = y + dy,
        next = ny * width + nx;
      if (
        !walkable(state, nx, ny) ||
        parents[next] !== -1 ||
        (occupied.has(next) && !isGoal(next))
      )
        continue;
      parents[next] = current;
      queue[write++] = next;
    }
  }
  return [];
}
