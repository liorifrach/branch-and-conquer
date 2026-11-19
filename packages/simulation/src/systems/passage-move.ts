import { DEFINITIONS, tileCenter } from "@bac/content";
import {
  TILE,
  TICKS_PER_SECOND,
  type Entity,
  type GameState,
  type Point,
} from "@bac/shared";
import { isGroundUnit, tileOf } from "../buildings/occupancy";
import { distance } from "../geometry";
import { advanceMoveOrder, setOrder } from "../orders";
import { findPath, walkable } from "../pathfinding";
import { move } from "./movement";

const tileKey = (state: GameState, point: Point): number => {
  const { tileX, tileY } = tileOf(point);
  return tileY * state.map.width + tileX;
};
const STALL_TICKS = 4 * TICKS_PER_SECOND;
const FINAL_SETTLE_DISTANCE = 2.5 * TILE;

const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;
const open = (state: GameState, point: Point): boolean => {
  const { tileX, tileY } = tileOf(point);
  return walkable(state, tileX, tileY);
};

interface Passage {
  entry: Point;
  exit: Point;
  direction: Point;
}

function narrow(state: GameState, point: Point, direction: Point): boolean {
  return [1, -1].every(
    (side) =>
      !open(state, {
        x: point.x - side * direction.y,
        y: point.y + side * direction.x,
      }),
  );
}

/** Find a straight one-tile-wide section with walkable land on each end. */
function findPassage(state: GameState, route: Point[]): Passage | undefined {
  for (let i = 1; i < route.length - 1; i++) {
    const entry = route[i]!;
    const before = route[i - 1]!;
    const direction = { x: entry.x - before.x, y: entry.y - before.y };
    if (!narrow(state, entry, direction)) continue;
    let j = i;
    while (j + 1 < route.length && narrow(state, route[j]!, direction)) j++;
    const exit = route[j]!;
    const length = j - i;
    if (
      length > 0 &&
      exit.x === entry.x + length * direction.x &&
      exit.y === entry.y + length * direction.y &&
      !narrow(state, exit, direction)
    )
      return { entry, exit, direction };
  }
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Take the nearest connected free slots, excluding the throat and its mouth. */
function slots(
  state: GameState,
  center: Point,
  passage: Passage,
  occupied: Set<number>,
  count: number,
): Point[] {
  const key = (point: Point) => tileKey(state, point);
  const seen = new Set([key(center)]);
  const queue = [center];
  const found: Point[] = [];
  const { exit, direction } = passage;
  const room = (p: Point) =>
    (p.x - exit.x) * direction.x + (p.y - exit.y) * direction.y >= 0;
  for (let i = 0; i < queue.length && found.length < count; i++) {
    const point = queue[i]!;
    if (!samePoint(point, exit) && !occupied.has(key(point))) found.push(point);
    for (const [dx, dy] of STEPS) {
      const next = { x: point.x + dx * TILE, y: point.y + dy * TILE };
      const index = key(next);
      if (
        room(next) &&
        !seen.has(index) &&
        !occupied.has(index) &&
        open(state, next)
      ) {
        seen.add(index);
        queue.push(next);
      }
    }
  }
  return found;
}

export function planPassageMove(
  state: GameState,
  ordered: Entity[],
  destination: Point,
): boolean {
  const units = ordered.filter((unit) => unit.health > 0);
  if (
    !units.some((unit) => unit.kind === "soldier") ||
    !units.some((unit) => unit.kind === "tank") ||
    units.some((unit) => unit.kind !== "soldier" && unit.kind !== "tank") ||
    !open(state, destination)
  )
    return false;

  const { tileX, tileY } = tileOf(destination);
  const goal = tileCenter(tileX, tileY);
  const first = units.reduce((a, b) => (a.id < b.id ? a : b));
  const firstRoute = findPath(state, first, goal);
  const start = tileOf(first);
  const passage = findPassage(state, [
    tileCenter(start.tileX, start.tileY),
    ...firstRoute,
  ]);
  if (!passage) return false;
  const { entry, exit, direction } = passage;
  const queue = units.map((unit) => {
    const route = unit === first ? firstRoute : findPath(state, unit, goal);
    return {
      unit,
      entryIndex: route.findIndex((point) => samePoint(point, entry)),
      exitIndex: route.findIndex((point) => samePoint(point, exit)),
    };
  });
  if (
    queue.some(
      ({ entryIndex, exitIndex }) => entryIndex < 0 || exitIndex <= entryIndex,
    )
  )
    return false;
  queue.sort(
    (a, b) =>
      a.entryIndex - b.entryIndex ||
      distance(a.unit, entry) - distance(b.unit, entry) ||
      a.unit.id - b.unit.id,
  );

  const memberIds = new Set(units.map(({ id }) => id));
  const occupied = new Set(
    state.entities
      .filter(
        (unit) =>
          unit.health > 0 && isGroundUnit(unit) && !memberIds.has(unit.id),
      )
      .map((unit) => tileKey(state, unit)),
  );
  const regroup = slots(state, exit, passage, occupied, units.length).reverse();
  const final = slots(state, goal, passage, occupied, units.length);
  if (regroup.length < units.length || final.length < units.length)
    return false;
  // Keep relative positions on the two axes when spreading out after the gap.
  const cross = (a: Point, b: Point) =>
    (a.x - b.x) * direction.y - (a.y - b.y) * direction.x;
  const forward = (a: Point, b: Point) =>
    (a.x - b.x) * direction.x + (a.y - b.y) * direction.y;
  const compare = (a: Point, b: Point) => cross(a, b) || forward(a, b);
  const layout = regroup
    .map((point, rank) => ({ point, rank }))
    .sort((a, b) => compare(a.point, b.point));
  final.sort(compare);
  const targets = new Map(layout.map(({ rank }, i) => [rank, final[i]!]));
  const group = `${state.tick}:${[...memberIds].sort((a, b) => a - b).join(",")}`;
  queue.forEach(({ unit }, rank) => {
    setOrder(unit, { type: "move", destination: targets.get(rank)! });
    unit.passageMove = {
      group,
      rank,
      entry,
      exit,
      rally: regroup[rank]!,
      goal,
      phase: "entry",
      bestDistance: null,
      progressTick: state.tick,
    };
  });
  return true;
}

function stalled(state: GameState, unit: Entity, remaining: number): boolean {
  const plan = unit.passageMove!;
  if (plan.bestDistance === null || remaining < plan.bestDistance) {
    plan.bestDistance = remaining;
    plan.progressTick = state.tick;
  }
  return state.tick - plan.progressTick >= STALL_TICKS;
}

type PassageAction =
  | { type: "wait" }
  | { type: "cross"; point: Point }
  | { type: "advance"; pace: number };

/** Queue at the entrance while the previous member crosses the narrow section. */
export function passageActions(
  state: GameState,
): Map<number, PassageAction> | undefined {
  const groups = new Map<string, Entity[]>();
  for (const unit of state.entities) {
    const plan = unit.passageMove;
    if (!plan || unit.health <= 0 || unit.order.type !== "move") continue;
    const existing = groups.get(plan.group);
    if (existing) existing.push(unit);
    else groups.set(plan.group, [unit]);
  }
  if (!groups.size) return;

  const actions = new Map<number, PassageAction>();
  for (const units of groups.values()) {
    units.sort((a, b) => a.passageMove!.rank - b.passageMove!.rank);
    if (
      units.every((unit) => {
        const phase = unit.passageMove!.phase;
        return phase === "ready" || phase === "advance";
      })
    ) {
      const pace = Math.min(
        ...units.map((unit) => DEFINITIONS[unit.kind].speed),
      );
      for (const unit of units) actions.set(unit.id, { type: "advance", pace });
      continue;
    }

    let ahead: Entity | undefined;
    for (const unit of units) {
      const plan = unit.passageMove!;
      if (plan.phase === "ready" || plan.phase === "advance") {
        actions.set(unit.id, { type: "wait" });
        continue;
      }
      const lead = ahead;
      if (plan.phase === "entry" || plan.phase === "exit") ahead = unit;
      const point = plan[plan.phase];
      const remaining = distance(unit, point);
      if (
        plan.phase === "entry" &&
        lead &&
        remaining <
          1.5 * TILE +
            (lead.passageMove!.phase === "entry" ? distance(lead, point) : 0)
      ) {
        plan.bestDistance = null;
        actions.set(unit.id, { type: "wait" });
        continue;
      }

      // A new obstacle or unrelated unit can block the plan. Resume normal moves.
      if (!open(state, point) || stalled(state, unit, remaining)) {
        for (const member of units) {
          delete member.passageMove;
          actions.delete(member.id);
        }
        break;
      }
      actions.set(unit.id, { type: "cross", point });
    }
  }
  return actions;
}

/** Called in the usual unit update order, preserving combat/tick ordering. */
export function updatePassageMove(
  state: GameState,
  unit: Entity,
  action: PassageAction,
): void {
  const plan = unit.passageMove!;
  if (action.type === "cross" && move(state, unit, action.point)) {
    plan.phase =
      plan.phase === "entry"
        ? "exit"
        : plan.phase === "exit"
          ? "rally"
          : "ready";
    plan.bestDistance = null;
  } else if (action.type === "advance" && unit.order.type === "move") {
    plan.phase = "advance";
    const { destination } = unit.order;
    const remaining = distance(unit, destination);
    if (move(state, unit, destination, action.pace)) {
      advanceMoveOrder(unit);
    } else if (stalled(state, unit, remaining)) {
      // Park nearby when settled allies block access to the exact slot.
      const beyondPassage =
        (unit.x - plan.exit.x) * (plan.exit.x - plan.entry.x) +
          (unit.y - plan.exit.y) * (plan.exit.y - plan.entry.y) >=
        0;
      if (beyondPassage && distance(unit, plan.goal) <= FINAL_SETTLE_DISTANCE)
        advanceMoveOrder(unit);
      else delete unit.passageMove;
    }
  }
}
