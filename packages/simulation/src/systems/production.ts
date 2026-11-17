import {
  TILE,
  type Entity,
  type GameState,
  type Point,
  type Production,
} from "@bac/shared";
import { DEFINITIONS, tileCenter } from "@bac/content";
import { distance } from "../geometry";
import { spawnEntity } from "../entities";
import { event } from "../events";
import { setOrder } from "../orders";
import { walkable } from "../pathfinding";
import { isGroundUnit } from "../buildings/occupancy";
import { isAirborne } from "../targeting";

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
  const sign = hq.owner === 0 ? 1 : -1;
  let position: Point | undefined;
  // An aircraft takes off from the first exit tile whatever stands there.
  if (isAirborne(item))
    position = tileCenter(
      Math.floor(hq.x / TILE) + sign * 2,
      Math.floor(hq.y / TILE),
    );
  for (let ring = 2; ring <= 4 && !position; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      const candidate = tileCenter(
        Math.floor(hq.x / TILE) + sign * ring,
        Math.floor(hq.y / TILE) + dy,
      );
      if (
        walkable(
          state,
          Math.floor(candidate.x / TILE),
          Math.floor(candidate.y / TILE),
        ) &&
        !state.entities.some(
          (e) =>
            isGroundUnit(e) &&
            distance(e, candidate) <
              DEFINITIONS[e.kind].radius + DEFINITIONS[item.kind].radius,
        )
      ) {
        position = candidate;
        break;
      }
    }
  }
  if (!position) return; // Ready units wait for a free exit; payment is never lost.
  const unit = spawnEntity(state, item.kind, hq.owner, position);
  if (DEFINITIONS[item.kind].behavior === "combat")
    setOrder(unit, { type: "attack-move", destination: { ...hq.rally } });
  hq.queue.shift();
  state.players[hq.owner].produced++;
  event(state, "produced", unit, unit);
}
