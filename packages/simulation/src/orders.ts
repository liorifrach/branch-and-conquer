import type { Entity, Order } from "@bac/shared";

export function setOrder(entity: Entity, order: Order): void {
  entity.order = order;
  if (entity.movement) {
    entity.movement.path = [];
    entity.movement.pathGoal = "";
    entity.movement.blockedTicks = 0;
  }
}
