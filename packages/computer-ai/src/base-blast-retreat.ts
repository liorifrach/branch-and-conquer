import type {
  Entity,
  GameCommand,
  GameState,
  PlayerId,
  Point,
} from "@bac/shared";
import { TILE } from "@bac/shared";
import { BASE_BLAST_RADIUS } from "@bac/content";
import { chargingBaseBlasts, distance, isUnit } from "@bac/simulation";

/** Units stay this far beyond the zone, so its edge is never close. */
const MARGIN = 2 * TILE;
const SAFE = BASE_BLAST_RADIUS + MARGIN;

/** Where an order would take a unit: a destination or a target's position. */
function heading(state: GameState, unit: Entity): Point | undefined {
  const order = unit.order;
  if (order.type === "move" || order.type === "attack-move")
    return order.destination;
  if (order.type === "attack" || order.type === "escort") {
    const targetId = order.targetId;
    return state.entities.find((e) => e.id === targetId);
  }
  return undefined;
}

/** A point beyond the zone, straight away from its center through the unit. */
function escape(
  state: GameState,
  center: Point,
  unit: Entity,
  home: Point,
): Point {
  let dx = unit.x - center.x,
    dy = unit.y - center.y;
  // A unit at the very center runs towards its own base.
  if (Math.hypot(dx, dy) < 1) {
    dx = home.x - center.x;
    dy = home.y - center.y;
  }
  const length = Math.hypot(dx, dy) || 1,
    reach = SAFE + TILE,
    clamp = (value: number, size: number) =>
      Math.round(Math.min(size * TILE - TILE / 2, Math.max(TILE / 2, value)));
  return {
    x: clamp(center.x + (dx / length) * reach, state.map.width),
    y: clamp(center.y + (dy / length) * reach, state.map.height),
  };
}

/**
 * While an enemy Base Blast charges, moves this player's units that are in
 * or near its zone, or ordered into it, out of the zone; units already
 * moving to a safe point are left alone. Returns undefined when no enemy
 * blast is charging, and the (possibly empty) retreat orders otherwise, so
 * the opponent gives no other orders that could send units back in until
 * the blast has gone off.
 */
export function baseBlastRetreat(
  state: GameState,
  playerId: PlayerId,
): GameCommand[] | undefined {
  const centers = chargingBaseBlasts(state)
    .filter((blast) => blast.owner !== playerId)
    .map((blast) => state.entities.find((e) => e.id === blast.headquartersId)!)
    .filter(Boolean);
  if (!centers.length) return undefined;
  const home =
    state.entities.find(
      (e) => e.owner === playerId && e.kind === "headquarters",
    ) ?? centers[0]!;
  const commands: GameCommand[] = [];
  for (const unit of state.entities) {
    if (unit.owner !== playerId || unit.health <= 0 || !isUnit(unit)) continue;
    const order = heading(state, unit);
    for (const center of centers) {
      const inDanger =
        distance(unit, center) < SAFE ||
        (order !== undefined && distance(order, center) < SAFE);
      if (!inDanger) continue;
      // Already leaving: a move whose destination is safely outside.
      if (
        unit.order.type === "move" &&
        distance(unit.order.destination, center) >= SAFE
      )
        break;
      commands.push({
        type: "move",
        playerId,
        tick: state.tick,
        entityIds: [unit.id],
        destination: escape(state, center, unit, home),
      });
      break;
    }
  }
  return commands;
}
