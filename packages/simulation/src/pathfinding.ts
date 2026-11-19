import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { FOOTPRINT, tileCenter } from "@bac/content";
import { structureAt, isBuilding, tileOf } from "./buildings/occupancy";
import { canEnterTrench, hasTrench } from "./systems/trenches";

export function walkable(
  state: GameState,
  x: number,
  y: number,
  mover?: Pick<Entity, "kind" | "owner">,
): boolean {
  const { width, height, terrain } = state.map;
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const tile = terrain[y * width + x];
  if (tile !== 0 && tile !== 3) return false;
  if (structureAt(state, x, y)) return false;
  return (
    !hasTrench(state, x, y) ||
    (mover !== undefined && canEnterTrench(state, mover, x, y))
  );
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
    let best: Point | null = null;
    let bestDistSq = Infinity;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq && walkable(state, x + dx, y + dy, mover)) {
          bestDistSq = distSq;
          best = tileCenter(x + dx, y + dy);
        }
      }
    }
    if (best) return best;
  }
  return null;
}

const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** Reusable scratch buffers for deterministic A* without per-call allocation. */
let scratchLen = 0;
let blockedBuf = new Uint8Array(0);
let parentsBuf = new Int32Array(0);
let gCostBuf = new Int32Array(0);
let closedBuf = new Uint8Array(0);
let heapNodeBuf = new Int32Array(0);
let heapScoreBuf = new Int32Array(0);

function ensureScratch(len: number) {
  if (len <= scratchLen) return;
  scratchLen = len;
  blockedBuf = new Uint8Array(len);
  parentsBuf = new Int32Array(len);
  gCostBuf = new Int32Array(len);
  closedBuf = new Uint8Array(len);
  heapNodeBuf = new Int32Array(len * 4);
  heapScoreBuf = new Int32Array(len * 4);
}

/** A deterministic Manhattan A* shortest path on a uniform-cost grid. */
export function findPath(
  state: GameState,
  from: Point,
  destination: Point,
  occupied = new Set<number>(),
  mover?: Pick<Entity, "kind" | "owner">,
): Point[] {
  const goal = nearestWalkable(state, destination, mover);
  if (!goal) return [];
  const width = state.map.width,
    height = state.map.height,
    terrain = state.map.terrain;
  const start = Math.floor(from.y / TILE) * width + Math.floor(from.x / TILE);
  const end = Math.floor(goal.y / TILE) * width + Math.floor(goal.x / TILE);
  if (start === end) return [goal];
  const total = width * height;
  ensureScratch(total);
  const blocked = blockedBuf;
  blocked.fill(0, 0, total);
  for (const entity of state.entities) {
    if (!isBuilding(entity)) continue;
    const { tileX, tileY } = tileOf(entity);
    const half = FOOTPRINT[entity.kind];
    for (let dy = -half; dy <= half; dy++) {
      const y = tileY + dy;
      if (y < 0 || y >= height) continue;
      for (let dx = -half; dx <= half; dx++) {
        const x = tileX + dx;
        if (x >= 0 && x < width) blocked[y * width + x] = 1;
      }
    }
  }
  for (const trench of state.trenches) {
    if (!mover || !canEnterTrench(state, mover, trench.tileX, trench.tileY))
      blocked[trench.tileY * width + trench.tileX] = 1;
  }
  const endX = end % width,
    endY = Math.floor(end / width);
  const parents = parentsBuf;
  const gCost = gCostBuf;
  const closed = closedBuf;
  parents.fill(-1, 0, total);
  gCost.fill(0x3fffffff, 0, total);
  closed.fill(0, 0, total);

  const heapNode = heapNodeBuf;
  const heapScore = heapScoreBuf;
  let heapSize = 1;
  heapNode[0] = start;
  heapScore[0] = 0;
  parents[start] = start;
  gCost[start] = 0;

  while (heapSize > 0) {
    const current: number = heapNode[0]!;
    heapSize--;
    if (heapSize > 0) {
      const lastNode = heapNode[heapSize]!;
      const lastScore = heapScore[heapSize]!;
      let i = 0;
      while (true) {
        const left = i * 2 + 1;
        if (left >= heapSize) break;
        const right = left + 1;
        const best =
          right < heapSize && heapScore[right]! < heapScore[left]!
            ? right
            : left;
        if (lastScore <= heapScore[best]!) break;
        heapNode[i] = heapNode[best]!;
        heapScore[i] = heapScore[best]!;
        i = best;
      }
      heapNode[i] = lastNode;
      heapScore[i] = lastScore;
    }

    if (closed[current]) continue;
    closed[current] = 1;
    if (current === end) {
      const path: Point[] = [];
      let cursor: number = end;
      while (cursor !== start) {
        path.push(tileCenter(cursor % width, Math.floor(cursor / width)));
        cursor = parents[cursor]!;
      }
      return path.reverse();
    }

    const x: number = current % width,
      y: number = Math.floor(current / width);
    const nextG = gCost[current]! + 1;
    for (const [dx, dy] of directions) {
      const nx: number = x + dx,
        ny: number = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const next = ny * width + nx;
      if (closed[next]) continue;
      const tile = terrain[next];
      if (
        (tile !== 0 && tile !== 3) ||
        blocked[next] === 1 ||
        (next !== end && occupied.has(next))
      )
        continue;
      if (nextG < gCost[next]!) {
        gCost[next] = nextG;
        parents[next] = current;
        const f = nextG + Math.abs(nx - endX) + Math.abs(ny - endY);
        // Deterministic integer score packing (f primary, cell index tie-breaker)
        const score = f * total + next;
        let idx = heapSize++;
        while (idx > 0) {
          const parentIdx = (idx - 1) >> 1;
          if (heapScore[parentIdx]! <= score) break;
          heapNode[idx] = heapNode[parentIdx]!;
          heapScore[idx] = heapScore[parentIdx]!;
          idx = parentIdx;
        }
        heapNode[idx] = next;
        heapScore[idx] = score;
      }
    }
  }
  return [];
}
