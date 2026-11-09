import type { Entity } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
export function describeOrder(entity: Entity): string {
  if (entity.kind === "headquarters")
    return entity.queue.length
      ? "Production active"
      : "Awaiting production orders";
  if (entity.order.type === "harvest")
    return entity.cargo >= 100
      ? "Returning resources"
      : `Harvesting · ${entity.cargo}/100 carried`;
  if (entity.order.type === "attack") return "Engaging enemy";
  if (entity.order.type === "attack-move")
    return "Advancing · engage on contact";
  if (entity.order.type === "move") return "Moving to destination";
  return entity.kind === "soldier"
    ? "Holding position · weapons ready"
    : "Awaiting orders";
}
export const unitName = (entity: Entity): string =>
  DEFINITIONS[entity.kind].name;
