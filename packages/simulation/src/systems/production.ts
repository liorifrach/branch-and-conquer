import type { Entity, GameState, Point, Production } from "@bac/shared";
import { DEFINITIONS, tileCenter } from "@bac/content";
import { distance } from "../geometry";
import { spawnEntity } from "../entities";
import { event } from "../events";
import { setOrder } from "../orders";
import { walkable } from "../pathfinding";
import { productionExitTiles } from "./spawn-perimeter";
import { isGroundUnit, tileOf } from "../buildings/occupancy";
import { isAirborne } from "../targeting";
import { rallyPosition } from "./rally-formation";

export function productionRefund(item: Production): number {
  return Math.floor(
    (DEFINITIONS[item.kind].cost * item.remaining) / item.total,
  );
}

export function production(state: GameState, hq: Entity): void {
  const item = hq.queue[0];
  if (!item) return;
  item.remaining = Math.max(0, item.remaining - 1);
  if (item.remaining > 0) return;
  let position: Point | undefined;
  // A combat flyer takes off from the tile in front of the headquarters
  // whatever stands there, so a crowded exit never holds it back. An
  // interceptor (the Anti-Tank Drone) keeps main's rule and waits for a free
  // ground exit, as its own tests require.
  if (isAirborne(item) && DEFINITIONS[item.kind].behavior !== "intercept") {
    const { tileX, tileY } = tileOf(hq);
    position = tileCenter(tileX + (hq.owner === 0 ? 2 : -2), tileY);
  }
  if (!position)
    for (const { tileX, tileY } of productionExitTiles(hq)) {
      if (!walkable(state, tileX, tileY)) continue;
      const candidate = tileCenter(tileX, tileY);
      const occupied = state.entities.some(
        (entity) =>
          isGroundUnit(entity) &&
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
  if (DEFINITIONS[item.kind].behavior === "combat")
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
