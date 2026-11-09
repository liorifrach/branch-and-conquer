import type { Entity, GameState } from "@bac/shared";
import { setOrder } from "../orders";
import { harvesting } from "./harvesting";
import { move } from "./movement";
import { updateCombatUnit } from "./combat";
export function updateUnit(state: GameState, entity: Entity): void {
  if (entity.kind !== "harvester") {
    updateCombatUnit(state, entity);
    return;
  }
  if (entity.order.type === "harvest") harvesting(state, entity);
  else if (
    entity.order.type === "move" ||
    entity.order.type === "attack-move"
  ) {
    if (move(state, entity, entity.order.destination))
      setOrder(entity, { type: "idle" });
  }
}
