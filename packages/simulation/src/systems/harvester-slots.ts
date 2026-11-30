import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { DEFINITIONS, isHarvester } from "@bac/content";
import { canMine } from "./harvest-target";

/** Map tile index for a world point. */
export function tileIndex(state: Pick<GameState, "map">, point: Point): number {
  return (
    Math.floor(point.y / TILE) * state.map.width + Math.floor(point.x / TILE)
  );
}

function friendlyHarvesters(
  state: GameState,
  entity: Entity,
): readonly Entity[] {
  return state.entities.filter(
    (e) =>
      e.id !== entity.id &&
      e.owner === entity.owner &&
      e.health > 0 &&
      isHarvester(e.kind),
  );
}

/** True when two Harvester bodies overlap (open disks), including across a tile edge. */
export function harvesterBodiesOverlap(
  a: Pick<Entity, "kind" | "x" | "y">,
  b: Pick<Entity, "kind" | "x" | "y">,
): boolean {
  const reach = DEFINITIONS[a.kind].radius + DEFINITIONS[b.kind].radius;
  return Math.hypot(a.x - b.x, a.y - b.y) < reach;
}

/** Parked mining stand: no active path, so pass-through movers are ignored. */
function parkedStand(entity: Entity): boolean {
  return !entity.movement?.path.length;
}

/**
 * How close both centres must sit to a shared tile boundary before a
 * cross-tile body nest counts as an edge stack (#908). Wide enough for the
 * ±1 edge fixture, narrow enough that ordinary deposit-facing stands on
 * neighbouring sides keep mining without thrashing.
 */
const EDGE_NEST_BAND = 64;

/**
 * Whether two points sit on orthogonally adjacent tiles and both hug the
 * shared boundary closely enough that body radii can nest across it.
 */
export function edgeNestOverlap(
  a: Pick<Entity, "kind" | "x" | "y">,
  b: Pick<Entity, "kind" | "x" | "y">,
): boolean {
  if (!harvesterBodiesOverlap(a, b)) return false;
  const ax = Math.floor(a.x / TILE);
  const ay = Math.floor(a.y / TILE);
  const bx = Math.floor(b.x / TILE);
  const by = Math.floor(b.y / TILE);
  if (Math.abs(ax - bx) + Math.abs(ay - by) !== 1) return false;
  if (ax === bx) {
    const edge = Math.max(ay, by) * TILE;
    return (
      Math.abs(a.y - edge) <= EDGE_NEST_BAND &&
      Math.abs(b.y - edge) <= EDGE_NEST_BAND
    );
  }
  const edge = Math.max(ax, bx) * TILE;
  return (
    Math.abs(a.x - edge) <= EDGE_NEST_BAND &&
    Math.abs(b.x - edge) <= EDGE_NEST_BAND
  );
}

/**
 * Mining sides occupied by other friendly Harvesters that are already on a
 * canMine stand (#908). Only parked/mining stands count — not path ends —
 * so approaching units may still cross (pass-through) and do not over-reserve
 * every approach tile. On arrival, `stackedOnMiningTile` yields the shared
 * side to the lower id.
 */
export function claimedMiningTiles(
  state: GameState,
  entity: Entity,
  deposit: Point,
): Set<number> {
  const claimed = new Set<number>();
  for (const other of friendlyHarvesters(state, entity)) {
    if (canMine(other, deposit)) claimed.add(tileIndex(state, other));
  }
  return claimed;
}

/**
 * Whether `point`'s tile is already taken as a mining stand for this deposit.
 */
export function miningTileTaken(
  claimed: ReadonlySet<number>,
  state: Pick<GameState, "map">,
  point: Point,
): boolean {
  return claimed.has(tileIndex(state, point));
}

/**
 * Lower-id friendly Harvester that owns this mining stand: same tile, or a
 * parked body-overlapping neighbour nested on a shared tile edge (#908).
 * Ordinary neighbouring-side stands (deposit-facing, not both on the edge)
 * keep mining; movers may still pass through a working miner (#226).
 */
export function stackedOnMiningTile(
  state: GameState,
  entity: Entity,
  deposit: Point,
): Entity | undefined {
  if (!canMine(entity, deposit)) return undefined;
  const here = tileIndex(state, entity);
  return friendlyHarvesters(state, entity).find((e) => {
    if (e.id >= entity.id || !canMine(e, deposit)) return false;
    if (tileIndex(state, e) === here) return true;
    return parkedStand(e) && edgeNestOverlap(entity, e);
  });
}

function returningCargo(entity: Entity): boolean {
  if (entity.cargo > 0) return true;
  const order = entity.order;
  return (
    (order.type === "harvest" || order.type === "return-cargo") &&
    order.delivery !== undefined
  );
}

/**
 * Unload tiles reserved by other friendly Harvesters that are actually
 * returning cargo (#908): their committed delivery destination, and their
 * current tile once they are on that trip. Empty miners near HQ are ignored
 * so home-field stands inside the HQ apron do not starve unload planning.
 */
export function claimedUnloadTiles(
  state: GameState,
  entity: Entity,
): Set<number> {
  const claimed = new Set<number>();
  for (const other of friendlyHarvesters(state, entity)) {
    if (!returningCargo(other)) continue;
    claimed.add(tileIndex(state, other));
    const order = other.order;
    if (
      (order.type === "harvest" || order.type === "return-cargo") &&
      order.delivery
    )
      claimed.add(tileIndex(state, order.delivery.destination));
  }
  return claimed;
}
