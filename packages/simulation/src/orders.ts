import type { Entity, Order } from "@bac/shared";

export function setOrder(entity: Entity, order: Order): void {
  entity.order = order;
  entity.path = [];
  entity.pathGoal = "";
  entity.blockedTicks = 0;
  entity.clearProgress = 0;
}
