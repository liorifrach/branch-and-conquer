import { TILE, type GameState, type Point } from "@bac/shared";
import { FOOTPRINT, tileCenter } from "@bac/content";
import {
  blockedByStructure,
  depositAt,
  isBuilding,
  tileOf,
} from "./buildings/occupancy";

/**
 * Whether ground units can stand on a tile: open terrain (or a bridge) with
 * no building and no crystal deposit on it (#288).
 */
export function walkable(state: GameState, x: number, y: number): boolean {
  const { width, height, terrain } = state.map;
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const tile = terrain[y * width + x];
  if (tile !== 0 && tile !== 3) return false;
  return !blockedByStructure(state, x, y) && !depositAt(state, x, y);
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
    let best: Point | null = null;
    let bestDistSq = Infinity;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq && walkable(state, x + dx, y + dy)) {
          bestDistSq = distSq;
          best = tileCenter(x + dx, y + dy);
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Path cost of a straight and a diagonal step, as integers (√2 ≈ 1.4). */
const STRAIGHT = 10,
  DIAGONAL = 14;

/** Straight steps first, then diagonals, in a fixed order. */
const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
] as const;

/** Reusable scratch buffers, so a search allocates nothing per call (#137). */
let scratchLen = 0;
let blockedBuf = new Uint8Array(0);
let parentsBuf = new Int32Array(0);
let costBuf = new Int32Array(0);
let closedBuf = new Uint8Array(0);

function ensureScratch(len: number) {
  if (len <= scratchLen) return;
  scratchLen = len;
  blockedBuf = new Uint8Array(len);
  parentsBuf = new Int32Array(len);
  costBuf = new Int32Array(len);
  closedBuf = new Uint8Array(len);
}

/**
 * The cheapest cost between two tiles with straight and diagonal steps and
 * nothing in the way. It never overestimates, so A* finds shortest paths.
 */
function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx),
    dy = Math.abs(ay - by);
  return STRAIGHT * Math.max(dx, dy) + (DIAGONAL - STRAIGHT) * Math.min(dx, dy);
}

/**
 * A min-heap of open tiles ordered by estimated total cost, then by the
 * estimate to the goal, then by tile index, so ties always resolve the same
 * way and paths are deterministic.
 */
class OpenTiles {
  private readonly f: number[] = [];
  private readonly h: number[] = [];
  private readonly tile: number[] = [];
  get size(): number {
    return this.tile.length;
  }
  private less(i: number, j: number): boolean {
    return (
      this.f[i]! < this.f[j]! ||
      (this.f[i] === this.f[j] &&
        (this.h[i]! < this.h[j]! ||
          (this.h[i] === this.h[j] && this.tile[i]! < this.tile[j]!)))
    );
  }
  private swap(i: number, j: number): void {
    for (const list of [this.f, this.h, this.tile])
      [list[i], list[j]] = [list[j]!, list[i]!];
  }
  push(f: number, h: number, tile: number): void {
    this.f.push(f);
    this.h.push(h);
    this.tile.push(tile);
    let i = this.tile.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop(): number {
    const top = this.tile[0]!;
    const last = this.tile.length - 1;
    this.swap(0, last);
    this.f.pop();
    this.h.pop();
    this.tile.pop();
    let i = 0;
    for (;;) {
      const left = 2 * i + 1,
        right = left + 1;
      let smallest = i;
      if (left < this.tile.length && this.less(left, smallest)) smallest = left;
      if (right < this.tile.length && this.less(right, smallest))
        smallest = right;
      if (smallest === i) break;
      this.swap(i, smallest);
      i = smallest;
    }
    return top;
  }
}

/**
 * A deterministic shortest path with A*: straight and diagonal steps on the
 * tile grid. A diagonal step is allowed only when both tiles beside it are
 * walkable, so a unit never squeezes past the corner of a rock or building,
 * and every diagonal step could also be made as two straight steps (which
 * tiles are reachable is the same as with straight steps only).
 *
 * `occupied` tiles (units, when replanning around them) are avoided except
 * the destination, and a diagonal step never squeezes past one either.
 *
 * Building footprints are marked once per search and the search's arrays
 * are reused between calls (#137), so it allocates nothing per tile.
 */
export function findPath(
  state: GameState,
  from: Point,
  destination: Point,
  occupied = new Set<number>(),
): Point[] {
  return pathToPoint(state, obstacleGrid(state), from, destination, occupied);
}

/** Find the lowest-cost reachable tile center that satisfies the action. */
export function findPathTo(
  state: GameState,
  from: Point,
  accepts: (point: Point) => boolean,
  occupied = new Set<number>(),
): Point[] {
  return pathToArea(state, obstacleGrid(state), from, accepts, occupied);
}

/** Whether a tile can be walked on, for one search: `walkable` without the per-tile building scan. */
type Passable = (x: number, y: number) => boolean;

/**
 * Marks building footprints and deposits once into a reused buffer (#137)
 * and returns a check of the same tiles `walkable` accepts. Valid until the
 * next call.
 */
function obstacleGrid(state: GameState): Passable {
  const { width, height, terrain } = state.map;
  const total = width * height;
  ensureScratch(total);
  // Building footprints, marked once: the same tiles `walkable` refuses.
  const blocked = blockedBuf;
  blocked.fill(0, 0, total);
  for (const entity of state.entities) {
    if (!isBuilding(entity)) continue;
    const { tileX, tileY } = tileOf(entity);
    const half = FOOTPRINT[entity.kind];
    for (
      let by = Math.max(0, tileY - half);
      by <= Math.min(height - 1, tileY + half);
      by++
    )
      for (
        let bx = Math.max(0, tileX - half);
        bx <= Math.min(width - 1, tileX + half);
        bx++
      )
        blocked[by * width + bx] = 1;
  }
  // Deposits with crystals left, as `walkable` refuses them (#288).
  for (const deposit of state.map.deposits) {
    if (deposit.amount <= 0) continue;
    const { tileX, tileY } = tileOf(deposit);
    if (tileX >= 0 && tileY >= 0 && tileX < width && tileY < height)
      blocked[tileY * width + tileX] = 1;
  }
  return (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const i = y * width + x;
    const tile = terrain[i];
    return (tile === 0 || tile === 3) && blocked[i] === 0;
  };
}

function pathToPoint(
  state: GameState,
  passable: Passable,
  from: Point,
  destination: Point,
  occupied: ReadonlySet<number>,
): Point[] {
  const goal = nearestWalkable(state, destination);
  if (!goal) return [];
  const { width } = state.map;
  const end = Math.floor(goal.y / TILE) * width + Math.floor(goal.x / TILE);
  return searchPath(
    state,
    passable,
    from,
    (tile) => tile === end,
    occupied,
    end,
  );
}

function pathToArea(
  state: GameState,
  passable: Passable,
  from: Point,
  accepts: (point: Point) => boolean,
  occupied: ReadonlySet<number>,
): Point[] {
  const { width } = state.map;
  return searchPath(
    state,
    passable,
    from,
    (index) => accepts(tileCenter(index % width, Math.floor(index / width))),
    occupied,
  );
}

function searchPath(
  state: GameState,
  passable: Passable,
  from: Point,
  accepts: (index: number) => boolean,
  occupied: ReadonlySet<number>,
  end?: number,
): Point[] {
  const { width, height } = state.map;
  const start = Math.floor(from.y / TILE) * width + Math.floor(from.x / TILE);
  const heuristic = (x: number, y: number) =>
    end === undefined ? 0 : octile(x, y, end % width, Math.floor(end / width));
  const total = width * height;
  const cost = costBuf.fill(-1, 0, total);
  const parents = parentsBuf.fill(-1, 0, total);
  const done = closedBuf.fill(0, 0, total);
  const frontier = new OpenTiles();
  cost[start] = 0;
  frontier.push(heuristic(start % width, Math.floor(start / width)), 0, start);
  while (frontier.size) {
    const current = frontier.pop();
    if (done[current]) continue;
    done[current] = 1;
    if (
      (current !== start ||
        passable(start % width, Math.floor(start / width))) &&
      accepts(current)
    ) {
      if (current === start)
        return [tileCenter(start % width, Math.floor(start / width))];
      const path: Point[] = [];
      for (let cursor = current; cursor !== start; cursor = parents[cursor]!)
        path.push(tileCenter(cursor % width, Math.floor(cursor / width)));
      return path.reverse();
    }
    const x = current % width,
      y = Math.floor(current / width);
    for (const [dx, dy] of directions) {
      const nx = x + dx,
        ny = y + dy,
        next = ny * width + nx;
      if (!passable(nx, ny) || done[next]) continue;
      const diagonal = dx !== 0 && dy !== 0;
      // No squeezing past a corner: both tiles beside a diagonal step must be
      // open, and when replanning around units, not occupied either.
      if (
        diagonal &&
        (!passable(x + dx, y) ||
          !passable(x, y + dy) ||
          occupied.has(y * width + x + dx) ||
          occupied.has((y + dy) * width + x))
      )
        continue;
      if (next !== end && occupied.has(next)) continue;
      const step = cost[current]! + (diagonal ? DIAGONAL : STRAIGHT);
      if (cost[next] !== -1 && cost[next]! <= step) continue;
      cost[next] = step;
      parents[next] = current;
      const h = heuristic(nx, ny);
      frontier.push(step + h, h, next);
    }
  }
  return [];
}

/**
 * The route a unit actually walks to a point (#288): `findPath`'s tile path
 * with every waypoint dropped that a straight line can skip, so units cross
 * open ground at any angle and turn only around obstacles. See `straighten`.
 *
 * When the destination point lies in the goal tile, the last waypoint is the
 * destination itself, so the final straight line is checked to where the
 * unit really stops. Positions stay integers: waypoints are tile centers or
 * the given destination.
 */
export function findRoute(
  state: GameState,
  from: Point,
  destination: Point,
  clearance: number,
  occupied: ReadonlySet<number> = new Set<number>(),
): Point[] {
  const grid = obstacleGrid(state);
  const path = pathToPoint(state, grid, from, destination, occupied);
  if (!path.length) return path;
  const { width } = state.map;
  const last = path[path.length - 1]!;
  const goalTile =
    Math.floor(last.y / TILE) * width + Math.floor(last.x / TILE);
  if (
    Math.floor(destination.x / TILE) === Math.floor(last.x / TILE) &&
    Math.floor(destination.y / TILE) === Math.floor(last.y / TILE)
  )
    path[path.length - 1] = { x: destination.x, y: destination.y };
  return straighten(state, grid, from, path, clearance, occupied, goalTile);
}

/**
 * The route a unit actually walks into an area (#284's movement goals:
 * firing range, unloading, mining): `findPathTo`'s tile path, straightened
 * like `findRoute`. The last waypoint is the nearest tile center the area
 * accepts, so the route still ends inside it.
 */
export function findRouteTo(
  state: GameState,
  from: Point,
  accepts: (point: Point) => boolean,
  clearance: number,
  occupied: ReadonlySet<number> = new Set<number>(),
): Point[] {
  const grid = obstacleGrid(state);
  const path = pathToArea(state, grid, from, accepts, occupied);
  return straighten(state, grid, from, path, clearance, occupied, -1);
}

/**
 * Drops every waypoint of a tile path that a straight line can skip.
 *
 * A straight line is accepted only when a square of half-size `clearance`
 * swept along it touches no blocked tile (terrain, buildings, deposits and,
 * when replanning, `occupied` unit tiles other than `goalTile`), so the
 * unit's body never brushes a corner. The result only ever shortens the tile
 * path: each kept waypoint is one of its points, and the next waypoint is
 * always kept, even when the unit starts off-center and the line to it isn't
 * clear, so a route is never worse than the tile path.
 */
function straighten(
  state: GameState,
  grid: Passable,
  from: Point,
  path: Point[],
  clearance: number,
  occupied: ReadonlySet<number>,
  goalTile: number,
): Point[] {
  if (path.length < 2) return path;
  const { width } = state.map;
  const open: Passable = occupied.size
    ? (x, y) =>
        grid(x, y) &&
        (!occupied.has(y * width + x) || y * width + x === goalTile)
    : grid;
  const route: Point[] = [];
  let anchor = from;
  for (let i = 0; i < path.length;) {
    let j = i;
    while (
      j + 1 < path.length &&
      sweepIsClear(open, anchor, path[j + 1]!, clearance)
    )
      j++;
    route.push(path[j]!);
    anchor = path[j]!;
    i = j + 1;
  }
  return route;
}

/**
 * Whether a body of half-size `clearance` can move in a straight line from
 * `a` to `b` without touching a blocked tile (`walkable`). For an occasional
 * check (a unit turning a corner); route planning uses the faster grid.
 */
export function lineIsClear(
  state: GameState,
  a: Point,
  b: Point,
  clearance: number,
): boolean {
  return sweepIsClear((x, y) => walkable(state, x, y), a, b, clearance);
}

/**
 * Whether a route walked from `from` (straight lines through each waypoint)
 * comes within `clearance` of any of `tiles` (tile indices). Since a
 * straightened route skips tiles, this checks the lines, not just the
 * waypoints.
 */
export function routeCrosses(
  state: GameState,
  from: Point,
  route: readonly Point[],
  tiles: ReadonlySet<number>,
  clearance: number,
): boolean {
  const { width } = state.map;
  const open: Passable = (x, y) => !tiles.has(y * width + x);
  let anchor = from;
  for (const point of route) {
    if (!sweepIsClear(open, anchor, point, clearance)) return true;
    anchor = point;
  }
  return false;
}

/**
 * Whether a square of half-size `r`, moved in a straight line from `a` to
 * `b`, stays clear of every blocked tile. Column by column, it takes the
 * range of y the square covers while any part of it is in that column and
 * checks each tile there. That slightly over-covers (it is a box around the
 * true swept shape), so it may refuse a line that would just fit, but never
 * accepts one that touches a blocked tile. Edges touching exactly count as
 * clear (a box is [x - r, x + r)).
 */
function sweepIsClear(open: Passable, a: Point, b: Point, r: number): boolean {
  const left = Math.min(a.x, b.x),
    right = Math.max(a.x, b.x);
  const firstColumn = Math.floor((left - r) / TILE),
    lastColumn = Math.ceil((right + r) / TILE) - 1;
  for (let column = firstColumn; column <= lastColumn; column++) {
    // The part of the line whose square reaches into this column.
    const from = Math.max(left, column * TILE - r),
      to = Math.min(right, (column + 1) * TILE + r);
    let top: number, bottom: number;
    if (a.x === b.x) {
      top = Math.min(a.y, b.y);
      bottom = Math.max(a.y, b.y);
    } else {
      const yFrom = a.y + ((b.y - a.y) * (from - a.x)) / (b.x - a.x);
      const yTo = a.y + ((b.y - a.y) * (to - a.x)) / (b.x - a.x);
      top = Math.min(yFrom, yTo);
      bottom = Math.max(yFrom, yTo);
    }
    const lastRow = Math.ceil((bottom + r) / TILE) - 1;
    for (let row = Math.floor((top - r) / TILE); row <= lastRow; row++)
      if (!open(column, row)) return false;
  }
  return true;
}
