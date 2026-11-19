import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { findPath, findPathTo, walkable } from "../pathfinding";
import { isGroundUnit } from "../buildings/occupancy";

export const ARRIVAL_DISTANCE = 160;

export function occupiedTiles(state: GameState, entity: Entity): Set<number> {
  return new Set(
    state.entities
      .filter((e) => e.id !== entity.id && isGroundUnit(e))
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
    const point =
      goal.kind === "point" ? goal.destination : goal.preferredApproach;
    const occupied =
      crowded || (goal.kind === "area" && !point)
        ? occupiedTiles(state, entity)
        : undefined;
    let path = point ? findPath(state, entity, point, occupied) : [];
    if (point && occupied && !path.length)
      path = findPath(state, entity, point);
    if (goal.kind === "area") {
      const end = path.at(-1);
      if (!end || !goal.accepts(end)) {
        const traffic = occupied ?? occupiedTiles(state, entity);
        path = findPathTo(state, entity, goal.accepts, traffic);
        if (!path.length) path = findPathTo(state, entity, goal.accepts);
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
  const canOccupy = (x: number, y: number): boolean => {
    if (!walkable(state, Math.floor(x / TILE), Math.floor(y / TILE)))
      return false;
    return !state.entities.some(
      (e) =>
        e.id !== entity.id &&
        isGroundUnit(e) &&
        Math.hypot(e.x - x, e.y - y) <
          DEFINITIONS[e.kind].radius + DEFINITIONS[entity.kind].radius,
    );
  };
  let chosen: Point | null = null;
  const direct = canOccupy(entity.x + dx, entity.y + dy);
  if (direct) chosen = { x: entity.x + dx, y: entity.y + dy };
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
  if (accepts(entity)) {
    entity.path = [];
    entity.pathGoal = "";
    return "arrived";
  }
  // An area route must enter the actual action range at its final waypoint.
  if (
    (goal.kind === "point" || entity.path.length > 1) &&
    distance(entity, target) < ARRIVAL_DISTANCE
  )
    entity.path.shift();
  return direct ? "moving" : "blocked";
}
