import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { findRoute, findRouteTo, lineIsClear, walkable } from "../pathfinding";
import { isGroundUnit, isUnit } from "../buildings/occupancy";
import { isAirborne } from "../targeting";
import { fly } from "./flight";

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
 * - its own other units (Sentinels, Tanks, Medics, Artillery...) only while
 *   its `blockedTicks` is at HARVESTER_UNSTICK_TICKS or more, so ordinarily
 *   it walks around them like any unit, but it can't be pinned idle between
 *   them (at a rally point, say). The permission ends as soon as it steps
 *   forward clear of every unit it was passing.
 * Buildings, enemy units and every other mover never pass. Callers still
 * check terrain and building tiles separately (`walkable`).
 *
 * `blockedTicks` counts the ticks on which `move` refused the unit's forward
 * step, including ticks on which it then sidestepped or backed off instead.
 * A forward step that succeeds leaves it unchanged, except that a Harvester
 * holding the permission resets it to 0 once that step takes it from
 * overlapping one of its own other units to overlapping none. It also resets to 0 on a new order and
 * whenever the unit replans its path (a new destination tile, an empty path,
 * or 20 blocked ticks).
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

/**
 * How far a straightened route keeps from blocked tiles (#288): the unit's
 * radius, so its body never brushes a rock, building or deposit corner.
 * Capped just under half a tile so any unit can still walk straight down a
 * one-tile corridor.
 */
export function routeClearance(entity: Entity): number {
  return Math.min(DEFINITIONS[entity.kind].radius, TILE / 2 - 1);
}

export function occupiedTiles(state: GameState, entity: Entity): Set<number> {
  return new Set(
    state.entities
      .filter(
        (e) =>
          e.id !== entity.id && isGroundUnit(e) && !passesThrough(entity, e),
      )
      .map(
        (e) =>
          Math.floor(e.y / TILE) * state.map.width + Math.floor(e.x / TILE),
      ),
  );
}

export type MovementResult = "arrived" | "moving" | "blocked" | "unreachable";

type MovementGoal =
  | { kind: "point"; destination: Point }
  | {
      kind: "area";
      key: string;
      accepts: (point: Point) => boolean;
      preferredApproach?: Point;
    };

const REPLAN_TICKS = 20;

export function move(
  state: GameState,
  entity: Entity,
  destination: Point,
): MovementResult {
  return navigate(state, entity, { kind: "point", destination });
}

export function moveIntoArea(
  state: GameState,
  entity: Entity,
  key: string,
  accepts: (point: Point) => boolean,
  preferredApproach?: Point,
): MovementResult {
  return navigate(state, entity, {
    kind: "area",
    key,
    accepts,
    preferredApproach,
  });
}

function navigate(
  state: GameState,
  entity: Entity,
  goal: MovementGoal,
): MovementResult {
  const accepts =
    goal.kind === "area"
      ? goal.accepts
      : (point: Point) => distance(point, goal.destination) < ARRIVAL_DISTANCE;
  // A flyer keeps no path: it goes straight to the goal over anything, to the
  // exact point or, for an area goal, toward its approach point until it is
  // inside the area.
  if (isAirborne(entity)) {
    const destination =
      goal.kind === "point" ? goal.destination : goal.preferredApproach;
    if (accepts(entity) || (destination && fly(state, entity, destination))) {
      entity.path = [];
      entity.pathGoal = "";
      return "arrived";
    }
    return destination ? "moving" : "unreachable";
  }
  if (accepts(entity)) {
    entity.path = [];
    entity.pathGoal = "";
    return "arrived";
  }
  const key =
    goal.kind === "area"
      ? goal.key
      : `${Math.floor(goal.destination.x / TILE)},${Math.floor(goal.destination.y / TILE)}`;
  const last = entity.path.at(-1);
  // Keep pursuing moving goals, but stagger retries for disconnected areas.
  if (
    goal.kind === "area" &&
    !last &&
    entity.pathGoal === key &&
    (state.tick + entity.id) % REPLAN_TICKS !== 0
  )
    return "unreachable";

  if (
    entity.pathGoal !== key ||
    !last ||
    (goal.kind === "area" && !accepts(last)) ||
    entity.blockedTicks >= REPLAN_TICKS
  ) {
    const crowded = entity.blockedTicks >= REPLAN_TICKS;
    const clearance = routeClearance(entity);
    const point =
      goal.kind === "point" ? goal.destination : goal.preferredApproach;
    const occupied =
      crowded || (goal.kind === "area" && !point)
        ? occupiedTiles(state, entity)
        : undefined;
    // Straightened routes (#288) for both kinds of goal.
    let path = point
      ? findRoute(state, entity, point, clearance, occupied)
      : [];
    if (point && occupied && !path.length)
      path = findRoute(state, entity, point, clearance);
    if (goal.kind === "area") {
      const end = path.at(-1);
      if (!end || !goal.accepts(end)) {
        const traffic = occupied ?? occupiedTiles(state, entity);
        path = findRouteTo(state, entity, goal.accepts, clearance, traffic);
        if (!path.length)
          path = findRouteTo(state, entity, goal.accepts, clearance);
      }
    }
    entity.path = path;
    entity.pathGoal = key;
    entity.blockedTicks = 0;
  }
  let target = entity.path[0];
  if (!target) return "unreachable";
  if (
    goal.kind === "point" &&
    entity.path.length === 1 &&
    walkable(
      state,
      Math.floor(goal.destination.x / TILE),
      Math.floor(goal.destination.y / TILE),
    )
  )
    target = goal.destination;
  const length = distance(entity, target);
  const speed = Math.min(DEFINITIONS[entity.kind].speed, length);
  const dx = Math.round(((target.x - entity.x) / Math.max(length, 1)) * speed);
  const dy = Math.round(((target.y - entity.y) / Math.max(length, 1)) * speed);
  // Airborne units fly over: only ground units collide.
  const overlaps = (x: number, y: number, e: Entity): boolean =>
    e.id !== entity.id &&
    isGroundUnit(e) &&
    Math.hypot(e.x - x, e.y - y) <
      DEFINITIONS[e.kind].radius + DEFINITIONS[entity.kind].radius;
  // A unit standing on a blocked tile (a Harvester on a deposit in a snapshot
  // from before deposits were solid, #288) may move until it is off it.
  const stuckOnBlocked = !walkable(
    state,
    Math.floor(entity.x / TILE),
    Math.floor(entity.y / TILE),
  );
  const canOccupy = (x: number, y: number): boolean => {
    if (
      !stuckOnBlocked &&
      !walkable(state, Math.floor(x / TILE), Math.floor(y / TILE))
    )
      return false;
    return !state.entities.some(
      (e) =>
        overlaps(x, y, e) && !passesThrough(entity, e) && !movesApart(x, y, e),
    );
  };
  // A unit already overlapping another (a Harvester that stopped while
  // passing its own Sentinel, say) may always step away from it, never
  // deeper; otherwise neither could ever move again.
  const movesApart = (x: number, y: number, e: Entity): boolean =>
    overlaps(entity.x, entity.y, e) &&
    Math.hypot(e.x - x, e.y - y) > Math.hypot(e.x - entity.x, e.y - entity.y);
  let chosen: Point | null = null;
  const direct = canOccupy(entity.x + dx, entity.y + dy);
  if (direct) {
    chosen = { x: entity.x + dx, y: entity.y + dy };
    // Clear of the units it slipped through: walk around them again. Only
    // once it has actually been inside one: a Harvester that earned the
    // permission while rocking between a backoff and an ordinary forward step
    // beside a wall would otherwise lose it on that ordinary step, every
    // time, and never get through (#288).
    if (
      entity.kind === "harvester" &&
      entity.blockedTicks >= HARVESTER_UNSTICK_TICKS &&
      state.entities.some(
        (e) =>
          e.kind !== "harvester" &&
          e.owner === entity.owner &&
          overlaps(entity.x, entity.y, e),
      ) &&
      !state.entities.some(
        (e) => e.kind !== "harvester" && overlaps(chosen!.x, chosen!.y, e),
      )
    )
      entity.blockedTicks = 0;
  } else {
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
  if (accepts(entity)) {
    entity.path = [];
    entity.pathGoal = "";
    return "arrived";
  }
  // An area route must enter the actual action range at its final waypoint.
  // Within ARRIVAL_DISTANCE of a waypoint, a unit turns toward the next one,
  // but only if that shortcut is clear of blocked tiles too (#288): turning
  // early cuts the inside of a bend, and the route was checked from the
  // waypoint, not from here. Otherwise it walks on until it stands on the
  // waypoint (its last step is capped to land exactly there).
  if (
    (goal.kind === "point" || entity.path.length > 1) &&
    distance(entity, target) < ARRIVAL_DISTANCE &&
    (entity.path.length <= 1 ||
      (entity.x === target.x && entity.y === target.y) ||
      lineIsClear(state, entity, entity.path[1]!, routeClearance(entity)))
  )
    entity.path.shift();
  return direct ? "moving" : "blocked";
}
