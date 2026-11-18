import {
  TICKS_PER_SECOND,
  TILE,
  type Entity,
  type GameState,
  type Point,
} from "@bac/shared";
import { DEFINITIONS, FOOTPRINT } from "@bac/content";
import type { DamageObserver } from "../entities";
import { applyDamage, escortTarget } from "../entities";
import { distance } from "../geometry";
import { event } from "../events";
import { setOrder } from "../orders";
import {
  footprintCovers,
  isBuilding,
  occupiesTile,
  tileOf,
} from "../buildings/occupancy";
import { canObserve } from "../observation";
import { inRange } from "./combat";
import { move } from "./movement";
import { seesTile } from "./vision";

/**
 * How long a siege weapon keeps shelling a target's last spotted position
 * after losing sight of it.
 */
export const SHELLING_TICKS = 5 * TICKS_PER_SECOND;

/**
 * Whether one of `owner`'s living units or buildings currently sees
 * `target`: the tile it stands on (a building: any tile of its footprint)
 * is within that entity's sight, measured as exploration measures it. Each
 * spotter uses its sight, never its weapon range, so siege weapons cannot
 * spot for each other across the map.
 */
export function spotted(
  state: Readonly<GameState>,
  owner: Entity["owner"],
  target: Entity,
): boolean {
  const tiles: [number, number][] = [];
  const { tileX, tileY } = tileOf(target);
  if (!isBuilding(target)) tiles.push([tileX, tileY]);
  else {
    const half = FOOTPRINT[target.kind];
    for (let y = tileY - half; y <= tileY + half; y++)
      for (let x = tileX - half; x <= tileX + half; x++)
        if (footprintCovers(target, x, y)) tiles.push([x, y]);
  }
  return state.entities.some(
    (e) =>
      e.owner === owner &&
      e.health > 0 &&
      tiles.some(([x, y]) => seesTile(e, x, y)),
  );
}

/** Whether `target` is inside a siege weapon's minimum range. */
export function tooClose(entity: Entity, target: Entity): boolean {
  const minRange = DEFINITIONS[entity.kind].minRange ?? 0;
  return minRange > 0 && inRange(entity, target, minRange);
}

/** What a siege weapon is doing, for its selection label. */
export type SiegeStatus =
  "firing" | "shelling" | "needs-spotter" | "too-close" | "out-of-range";

/**
 * A siege weapon's state with its current attack order, or undefined when it
 * has none. The owner can see all of this: it only uses the target's
 * position when the owner observes it.
 */
export function siegeStatus(
  state: Readonly<GameState>,
  entity: Entity,
): SiegeStatus | undefined {
  const def = DEFINITIONS[entity.kind];
  if (!def.needsSpotter || entity.order.type !== "attack") return undefined;
  const targetId = entity.order.targetId;
  const target = state.entities.find(
    (e) =>
      e.id === targetId && e.health > 0 && canObserve(state, entity.owner, e),
  );
  if (!target) return undefined;
  if (spotted(state, entity.owner, target)) {
    if (tooClose(entity, target)) return "too-close";
    if (!inRange(entity, target, def.range)) return "out-of-range";
    return "firing";
  }
  return shelling(state, entity) ? "shelling" : "needs-spotter";
}

/** The fire mission still in effect this tick, if any. */
function shelling(state: Readonly<GameState>, entity: Entity) {
  const mission = entity.fireMission;
  return mission && state.tick < mission.until ? mission : undefined;
}

/** Whether `entity` can fire on `target` now: spotted, in range, not close. */
function canHit(state: GameState, entity: Entity, target: Entity): boolean {
  return (
    inRange(entity, target, DEFINITIONS[entity.kind].range) &&
    !tooClose(entity, target) &&
    spotted(state, entity.owner, target)
  );
}

/** Fires one shell at `target` and remembers where it was spotted. */
function fireAt(
  state: GameState,
  entity: Entity,
  target: Entity,
  observer?: DamageObserver,
): void {
  const def = DEFINITIONS[entity.kind];
  entity.facing = Math.atan2(target.y - entity.y, target.x - entity.x);
  entity.fireMission = {
    x: target.x,
    y: target.y,
    targetId: target.id,
    until: state.tick + SHELLING_TICKS,
  };
  if (entity.nextAttack > state.tick) return;
  applyDamage(target, def.damage, observer);
  entity.nextAttack = state.tick + def.cooldown;
  event(state, "shot", entity, target);
  // Seeing its own shell destroy the target ends the mission.
  if (target.health <= 0) entity.fireMission = null;
}

/**
 * Shells a remembered position: every enemy unit or building on that tile
 * takes the hit, like an airstrike missile without friendly fire.
 */
function shellPoint(
  state: GameState,
  entity: Entity,
  point: Point,
  observer?: DamageObserver,
): void {
  const def = DEFINITIONS[entity.kind];
  const minRange = def.minRange ?? 0;
  const reach = distance(entity, point);
  if (reach > def.range || reach <= minRange) return;
  entity.facing = Math.atan2(point.y - entity.y, point.x - entity.x);
  if (entity.nextAttack > state.tick) return;
  const tileX = Math.floor(point.x / TILE),
    tileY = Math.floor(point.y / TILE);
  for (const target of state.entities)
    if (
      target.owner !== entity.owner &&
      target.health > 0 &&
      occupiesTile(target, tileX, tileY)
    )
      applyDamage(target, def.damage, observer);
  entity.nextAttack = state.tick + def.cooldown;
  event(state, "shot", entity, point);
}

/**
 * A siege weapon (`needsSpotter`): it fires only at spotted enemies outside
 * its minimum range, never moves to chase a target, and after losing sight
 * of its target shells the last spotted position for SHELLING_TICKS.
 */
export function updateSiegeUnit(
  state: GameState,
  entity: Entity,
  observer?: DamageObserver,
): void {
  const order = entity.order;
  if (order.type === "move") {
    entity.fireMission = null;
    if (move(state, entity, order.destination))
      setOrder(entity, { type: "idle" });
    return;
  }
  if (order.type === "escort") {
    const harvester = escortTarget(state, entity.owner, order.targetId);
    if (!harvester) {
      setOrder(entity, { type: "idle" });
      return;
    }
    if (distance(entity, harvester) > 2 * TILE) {
      move(state, entity, harvester);
      return;
    }
  }
  let target: Entity | undefined;
  if (order.type === "attack") {
    const ordered = state.entities.find(
      (e) =>
        e.id === order.targetId &&
        e.owner !== entity.owner &&
        e.health > 0 &&
        // As for every unit, the order ends once the target stands on
        // unexplored ground.
        canObserve(state, entity.owner, e),
    );
    if (!ordered) {
      setOrder(entity, { type: "idle" });
      entity.fireMission = null;
      return;
    }
    if (canHit(state, entity, ordered)) target = ordered;
  } else
    target = state.entities
      .filter(
        (e) =>
          e.owner !== entity.owner && e.health > 0 && canHit(state, entity, e),
      )
      .sort(
        (a, b) => distance(a, entity) - distance(b, entity) || a.id - b.id,
      )[0];
  if (target) {
    fireAt(state, entity, target, observer);
    return;
  }
  const mission = shelling(state, entity);
  if (mission) {
    shellPoint(state, entity, mission, observer);
    return;
  }
  entity.fireMission = null;
  // It never chases: an attack order waits for a spotter or for the target
  // to come within reach, while an attack-move keeps advancing.
  if (order.type === "attack-move" && move(state, entity, order.destination))
    setOrder(entity, { type: "idle" });
}
