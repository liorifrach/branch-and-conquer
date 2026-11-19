import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { findPath, walkable } from "../pathfinding";
import { isUnit } from "../buildings/occupancy";

export const ARRIVAL_DISTANCE = 160;

/**
 * Blocked ticks after which a Harvester may slip through its own side's other
 * units (half a second). See `passesThrough` for what counts as blocked.
 */
export const HARVESTER_UNSTICK_TICKS = 10;

/**
 * Whether `mover` may pass through `other`. Only a Harvester passes anything,
 * and only its own side's units:
 * - its own Harvesters, always, so they never queue for one spot at a shared
 *   field (#222);
 * - its own other units (Sentinels, Tanks, Medics, Artillery...) once its
 *   `blockedTicks` reaches HARVESTER_UNSTICK_TICKS, so ordinarily it walks
 *   around them like any unit, but it can't be pinned idle between them (at
 *   a rally point, say).
 * Buildings, enemy units and every other mover never pass. Callers still
 * check terrain and building tiles separately (`walkable`).
 *
 * `blockedTicks` counts the ticks on which `move` refused the unit's forward
 * step, including ticks on which it then sidestepped or backed off instead.
 * A forward step that succeeds leaves it unchanged; it resets to 0 on a new
 * order and whenever the unit replans its path (a new destination tile, an
 * empty path, or 20 blocked ticks).
 */
export function passesThrough(mover: Entity, other: Entity): boolean {
  if (
    mover.kind !== "harvester" ||
    other.owner !== mover.owner ||
    other.id === mover.id ||
    !isUnit(other)
  )
    return false;
  return (
    other.kind === "harvester" || mover.blockedTicks >= HARVESTER_UNSTICK_TICKS
  );
}

export function occupiedTiles(state: GameState, entity: Entity): Set<number> {
  return new Set(
    state.entities
      .filter(
        (e) => e.id !== entity.id && isUnit(e) && !passesThrough(entity, e),
      )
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
    entity.blockedTicks >= 20
  ) {
    entity.path = findPath(
      state,
      entity,
      destination,
      entity.blockedTicks >= 20 ? occupiedTiles(state, entity) : undefined,
    );
    entity.pathGoal = goal;
    if (entity.blockedTicks >= 20 && entity.path.length === 0)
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
  const canOccupy = (x: number, y: number): boolean => {
    if (!walkable(state, Math.floor(x / TILE), Math.floor(y / TILE)))
      return false;
    return !state.entities.some(
      (e) =>
        e.id !== entity.id &&
        isUnit(e) &&
        !passesThrough(entity, e) &&
        Math.hypot(e.x - x, e.y - y) <
          DEFINITIONS[e.kind].radius + DEFINITIONS[entity.kind].radius,
    );
  };
  let chosen: Point | null = null;
  if (canOccupy(entity.x + dx, entity.y + dy))
    chosen = { x: entity.x + dx, y: entity.y + dy };
  else {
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
    entity.blockedTicks++;
  }
  if (chosen) {
    entity.facing = Math.atan2(chosen.y - entity.y, chosen.x - entity.x);
    entity.x = chosen.x;
    entity.y = chosen.y;
  }
  if (distance(entity, target) < ARRIVAL_DISTANCE) entity.path.shift();
  return distance(entity, destination) < ARRIVAL_DISTANCE;
}
