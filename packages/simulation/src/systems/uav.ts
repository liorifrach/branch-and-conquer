import type { Entity, GameState, Point } from "@bac/shared";
import { TILE } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import type { DamageObserver } from "../entities";
import { headquarters } from "../entities";
import { setOrder } from "../orders";
import { updateCombatUnit } from "./combat";
import { fly } from "./flight";

/**
 * The UAV (#589). It flies straight, like every flyer. A move order takes it
 * to a point, which it then circles. It fires only at a target its player
 * orders, through the ordinary combat rules (range, facing, camouflage
 * reveal, damage), one munition per shot. With none left, or when sent home,
 * it flies to its headquarters, rearms there and returns to its circle.
 */

/**
 * Its circle around the loiter point, 3 tiles across each way: twelve
 * points as whole world units, so the path is the same on every machine.
 */
export const LOITER_POINTS: readonly Point[] = [
  { x: 3000, y: 0 },
  { x: 2598, y: 1500 },
  { x: 1500, y: 2598 },
  { x: 0, y: 3000 },
  { x: -1500, y: 2598 },
  { x: -2598, y: 1500 },
  { x: -3000, y: 0 },
  { x: -2598, y: -1500 },
  { x: -1500, y: -2598 },
  { x: 0, y: -3000 },
  { x: 1500, y: -2598 },
  { x: 2598, y: -1500 },
];

/** A point of the loiter circle, kept on the battlefield. */
function circlePoint(state: GameState, center: Point, step: number): Point {
  const offset = LOITER_POINTS[step % LOITER_POINTS.length]!;
  return {
    x: Math.max(0, Math.min(state.map.width * TILE - 1, center.x + offset.x)),
    y: Math.max(0, Math.min(state.map.height * TILE - 1, center.y + offset.y)),
  };
}

/** Sends a UAV home to rearm; it drops its current order. */
export function startRearm(entity: Entity): void {
  if (!entity.uav) return;
  entity.uav.returning = true;
  entity.uav.rearmUntil = null;
  setOrder(entity, { type: "idle" });
}

function flyHome(state: GameState, entity: Entity): void {
  const uav = entity.uav!;
  const load = DEFINITIONS[entity.kind].munitions!;
  const home = headquarters(state, entity.owner);
  // Without a headquarters it cannot rearm: it keeps flying its circle with
  // what it has left.
  if (!home) {
    uav.returning = false;
    uav.rearmUntil = null;
    return;
  }
  if (uav.rearmUntil === null) {
    if (fly(state, entity, home)) uav.rearmUntil = state.tick + load.rearmTicks;
    return;
  }
  if (state.tick < uav.rearmUntil) return;
  uav.munitions = load.load;
  uav.rearmUntil = null;
  uav.returning = false;
}

export function updateUav(
  state: GameState,
  entity: Entity,
  observer?: DamageObserver,
): void {
  const uav = entity.uav!;
  // A new order before the rearm begins calls a UAV that still has
  // munitions back: the player changed their mind.
  if (
    uav.returning &&
    uav.rearmUntil === null &&
    uav.munitions > 0 &&
    entity.order.type !== "idle"
  )
    uav.returning = false;
  if (uav.returning) {
    flyHome(state, entity);
    return;
  }
  const order = entity.order;
  if (order.type === "attack") {
    if (uav.munitions <= 0) {
      setOrder(entity, { type: "idle" });
      return;
    }
    const before = entity.nextAttack;
    // The ordinary combat rules close in on the target and fire at it.
    updateCombatUnit(state, entity, observer);
    if (entity.nextAttack !== before) {
      uav.munitions--;
      if (uav.munitions === 0) startRearm(entity);
    }
    return;
  }
  if (
    order.type === "move" ||
    order.type === "attack-move" ||
    order.type === "patrol"
  ) {
    // It never fires on the way: every target is the player's choice.
    if (fly(state, entity, order.destination)) {
      uav.loiter = { x: order.destination.x, y: order.destination.y };
      uav.loiterStep = 0;
      setOrder(entity, { type: "idle" });
    }
    return;
  }
  if (!uav.loiter) return;
  if (fly(state, entity, circlePoint(state, uav.loiter, uav.loiterStep)))
    uav.loiterStep = (uav.loiterStep + 1) % LOITER_POINTS.length;
}
