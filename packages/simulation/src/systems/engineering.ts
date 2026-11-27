import type { Entity, GameState } from "@bac/shared";
import { advanceMoveOrder } from "../orders";
import { move } from "./movement";

/**
 * An Engineer (#142) is unarmed: it walks where it is sent and never picks
 * a target, so a move and an attack-move are the same to it.
 */
export function updateEngineer(state: GameState, entity: Entity): void {
  if (entity.order.type !== "move" && entity.order.type !== "attack-move")
    return;
  const result = move(state, entity, entity.order.destination, {
    settleInCrowd: true,
  });
  if (result === "arrived" || result === "unreachable")
    advanceMoveOrder(entity);
}
