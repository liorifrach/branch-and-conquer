import { TILE, type Entity, type GameState } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { spawnEntity } from "../entities";
import { event } from "../events";
import { setOrder } from "../orders";
import { walkable } from "../pathfinding";
import { isUnit } from "../buildings/occupancy";
import { rallyPosition } from "./rally-formation";
import { productionExits } from "./production-exits";

export function production(state: GameState, hq: Entity): void {
  const item = hq.queue[0];
  if (!item) return;
  item.remaining = Math.max(0, item.remaining - 1);
  if (item.remaining > 0) return;
  const position = productionExits(hq).find(
    (candidate) =>
      walkable(
        state,
        Math.floor(candidate.x / TILE),
        Math.floor(candidate.y / TILE),
      ) &&
      !state.entities.some(
        (e) =>
          isUnit(e) &&
          distance(e, candidate) <
            DEFINITIONS[e.kind].radius + DEFINITIONS[item.kind].radius,
      ),
  );
  if (!position) return; // Ready units wait for a free exit; payment is never lost.
  const unit = spawnEntity(state, item.kind, hq.owner, position);
  if (DEFINITIONS[item.kind].behavior === "combat")
    setOrder(unit, {
      type: "attack-move",
      destination: rallyPosition(state, hq, unit),
    });
  hq.queue.shift();
  state.players[hq.owner].produced++;
  event(state, "produced", unit, unit);
}
