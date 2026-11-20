import type { Entity, GameState, Point, Production } from "@bac/shared";
import { DEFINITIONS, domainOf, tileCenter } from "@bac/content";
import { distance } from "../geometry";
import { spawnEntity } from "../entities";
import { event } from "../events";
import { setOrder } from "../orders";
import { canStand } from "../pathfinding";
import { portExitTiles, productionExitTiles } from "./spawn-perimeter";
import { isGroundUnit } from "../buildings/occupancy";
import { rallyPosition } from "./rally-formation";

export function productionRefund(item: Production): number {
  return Math.floor(
    (DEFINITIONS[item.kind].cost * item.remaining) / item.total,
  );
}

/**
 * Trains the first unit in the queue of a headquarters or a port. A unit
 * appears on a free tile next to its producer that it can stand on: a ship
 * on a water tile beside a port, anything else on the ground around the
 * headquarters.
 */
export function production(state: GameState, hq: Entity): void {
  const item = hq.queue[0];
  if (!item) return;
  item.remaining = Math.max(0, item.remaining - 1);
  if (item.remaining > 0) return;
  let position: Point | undefined;
  const domain = domainOf(item.kind);
  const exits =
    hq.kind === "port" ? portExitTiles(hq) : productionExitTiles(hq);
  for (const { tileX, tileY } of exits) {
    if (!canStand(state, domain, tileX, tileY)) continue;
    const candidate = tileCenter(tileX, tileY);
    const occupied = state.entities.some(
      (entity) =>
        isGroundUnit(entity) &&
        domainOf(entity.kind) === domain &&
        distance(entity, candidate) <
          DEFINITIONS[entity.kind].radius + DEFINITIONS[item.kind].radius,
    );
    if (!occupied) {
      position = candidate;
      break;
    }
  }
  if (!position) return; // Ready units wait for a free exit; payment is never lost.
  const unit = spawnEntity(state, item.kind, hq.owner, position);
  // Ships have no rally point yet: they stay where they are built.
  if (
    hq.kind === "headquarters" &&
    DEFINITIONS[item.kind].behavior === "combat"
  )
    setOrder(unit, {
      type: "attack-move",
      destination: rallyPosition(state, hq, unit),
    });
  if (DEFINITIONS[unit.kind].behavior === "intercept")
    setOrder(unit, {
      type: "move",
      destination: rallyPosition(state, hq, unit),
    });
  hq.queue.shift();
  state.players[hq.owner].produced++;
  event(state, "produced", unit, unit);
}
