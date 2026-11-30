import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { isHarvester } from "@bac/content";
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
 * Lower-id friendly Harvester sharing this unit's tile while both can mine
 * the same deposit. Tile identity (not body radius) so two units cannot park
 * on one of the eight sides just outside `2 × radius` (#908).
 */
export function stackedOnMiningTile(
  state: GameState,
  entity: Entity,
  deposit: Point,
): Entity | undefined {
  if (!canMine(entity, deposit)) return undefined;
  const here = tileIndex(state, entity);
  return friendlyHarvesters(state, entity).find(
    (e) =>
      e.id < entity.id && canMine(e, deposit) && tileIndex(state, e) === here,
  );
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
