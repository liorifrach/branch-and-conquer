import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { findPath, walkable } from "../pathfinding";
import { isUnit } from "../buildings/occupancy";

export const ARRIVAL_DISTANCE = 160;
/** Blocked ticks before a unit re-plans or may settle in a crowd. */
const BLOCKED_TICKS = 20;
/** How far from its destination a blocked unit may settle beside idle units. */
export const CROWD_ARRIVAL_DISTANCE = 3 * TILE;

export function occupiedTiles(state: GameState, entity: Entity): Set<number> {
  return new Set(
    state.entities
      .filter((e) => e.id !== entity.id && isUnit(e))
      .map(
        (e) =>
          Math.floor(e.y / TILE) * state.map.width + Math.floor(e.x / TILE),
      ),
  );
}

export function move(
  state: GameState,
  entity: Entity,
  destination: Point,
): boolean {
  if (distance(entity, destination) < ARRIVAL_DISTANCE) {
    entity.path = [];
    return true;
  }
  const goal = `${Math.floor(destination.x / TILE)},${Math.floor(destination.y / TILE)}`;
  if (
    entity.pathGoal !== goal ||
    entity.path.length === 0 ||
    entity.blockedTicks >= BLOCKED_TICKS
  ) {
    entity.path = findPath(
      state,
      entity,
      destination,
      entity.blockedTicks >= BLOCKED_TICKS
        ? occupiedTiles(state, entity)
        : undefined,
    );
    entity.pathGoal = goal;
    if (entity.blockedTicks >= BLOCKED_TICKS && entity.path.length === 0)
      entity.path = findPath(state, entity, destination);
    entity.blockedTicks = 0;
  }
  let target = entity.path[0];
  if (!target) return false;
  if (
    entity.path.length === 1 &&
    walkable(
      state,
      Math.floor(destination.x / TILE),
      Math.floor(destination.y / TILE),
    )
  )
    target = destination;
  const length = distance(entity, target);
  const speed = Math.min(DEFINITIONS[entity.kind].speed, length);
  const dx = Math.round(((target.x - entity.x) / Math.max(length, 1)) * speed);
  const dy = Math.round(((target.y - entity.y) / Math.max(length, 1)) * speed);
  const overlaps = (other: Entity, x: number, y: number): boolean =>
    other.id !== entity.id &&
    isUnit(other) &&
    Math.hypot(other.x - x, other.y - y) <
      DEFINITIONS[other.kind].radius + DEFINITIONS[entity.kind].radius;
  const canOccupy = (x: number, y: number): boolean => {
    if (!walkable(state, Math.floor(x / TILE), Math.floor(y / TILE)))
      return false;
    return !state.entities.some((e) => overlaps(e, x, y));
  };
  let chosen: Point | null = null;
  if (canOccupy(entity.x + dx, entity.y + dy))
    chosen = { x: entity.x + dx, y: entity.y + dy };
  else {
    entity.blockedTicks++;
    // Another unit already stands on the destination and an idle unit blocks
    // the way: settle here instead of stepping back and forth forever.
    // Moving blockers and a free destination still get the sidesteps and the
    // re-plan around units, so traffic keeps flowing and free spots are used.
    if (
      entity.blockedTicks >= BLOCKED_TICKS &&
      distance(entity, destination) <= CROWD_ARRIVAL_DISTANCE &&
      state.entities.some((e) => overlaps(e, destination.x, destination.y)) &&
      state.entities.some(
        (e) =>
          e.order.type === "idle" && overlaps(e, entity.x + dx, entity.y + dy),
      )
    ) {
      entity.path = [];
      return true;
    }
    // Deterministic sidesteps and backoff let head-on traffic yield without physics timing.
    const sign = entity.id % 2 === 0 ? 1 : -1;
    const offsets = [
      [-dy * sign, dx * sign],
      [dy * sign, -dx * sign],
      [-dx, -dy],
    ];
    for (const [ox, oy] of offsets) {
      if (canOccupy(entity.x + ox!, entity.y + oy!)) {
        chosen = { x: entity.x + ox!, y: entity.y + oy! };
        break;
      }
    }
  }
  if (chosen) {
    entity.facing = Math.atan2(chosen.y - entity.y, chosen.x - entity.x);
    entity.x = chosen.x;
    entity.y = chosen.y;
  }
  if (distance(entity, target) < ARRIVAL_DISTANCE) entity.path.shift();
  return distance(entity, destination) < ARRIVAL_DISTANCE;
}
