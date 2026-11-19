import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { tileCenter } from "@bac/content";
import { structureAt } from "./buildings/occupancy";
import { canEnterTrench, hasTrench } from "./systems/trenches";

export function walkable(
  state: GameState,
  x: number,
  y: number,
  mover?: Pick<Entity, "kind" | "owner">,
): boolean {
  const { width, height, terrain } = state.map;
  if (
    x < 0 ||
    y < 0 ||
    x >= width ||
    y >= height ||
    terrain[y * width + x] !== 0
  )
    return false;
  if (structureAt(state, x, y) !== undefined) return false;
  if (hasTrench(state, x, y)) {
    return mover !== undefined && canEnterTrench(state, mover, x, y);
  }
  return true;
}

export function nearestWalkable(
  state: GameState,
  point: Point,
  mover?: Pick<Entity, "kind" | "owner">,
): Point | null {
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
        if (walkable(state, x + dx, y + dy, mover))
          return tileCenter(x + dx, y + dy);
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
  mover?: Pick<Entity, "kind" | "owner">,
): Point[] {
  const goal = nearestWalkable(state, destination, mover);
  if (!goal) return [];
  const width = state.map.width;
  const start = Math.floor(from.y / TILE) * width + Math.floor(from.x / TILE);
  const end = Math.floor(goal.y / TILE) * width + Math.floor(goal.x / TILE);
  if (start === end) return [goal];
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
        !walkable(state, nx, ny, mover) ||
        parents[next] !== -1 ||
        (next !== end && occupied.has(next))
      )
        continue;
      parents[next] = current;
      if (next === end) {
        const path: Point[] = [];
        let cursor = end;
        while (cursor !== start) {
          path.push(tileCenter(cursor % width, Math.floor(cursor / width)));
          cursor = parents[cursor]!;
        }
        return path.reverse();
      }
      queue[write++] = next;
    }
  }
  return [];
}
