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
 * Mining sides claimed by other friendly Harvesters: the tile they stand on
 * when it can mine this deposit, and the end of their current mine route when
 * that end is a mining side (#908). Pass-through still lets them cross while
 * moving; this only reserves parking/mining tiles.
 */
export function claimedMiningTiles(
  state: GameState,
  entity: Entity,
  deposit: Point,
): Set<number> {
  const claimed = new Set<number>();
  for (const other of friendlyHarvesters(state, entity)) {
    if (canMine(other, deposit)) claimed.add(tileIndex(state, other));
    const end = other.movement?.path.at(-1);
    if (
      end &&
      other.movement?.pathGoal.startsWith("mine:") &&
      canMine(end, deposit)
    )
      claimed.add(tileIndex(state, end));
  }
  return claimed;
}

/**
 * Whether `point`'s tile is already taken as a mining stand for this deposit.
 */
export function miningTileTaken(
  state: GameState,
  entity: Entity,
  deposit: Point,
  point: Point,
): boolean {
  return claimedMiningTiles(state, entity, deposit).has(
    tileIndex(state, point),
  );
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

/**
 * Unload tiles reserved by other friendly Harvesters: where they stand, and
 * any committed delivery destination. Always applied when planning unload
 * routes so several Harvesters do not converge on one HQ apron tile (#908).
 */
export function claimedUnloadTiles(
  state: GameState,
  entity: Entity,
): Set<number> {
  const claimed = new Set<number>();
  for (const other of friendlyHarvesters(state, entity)) {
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
