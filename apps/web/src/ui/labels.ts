import type { Entity } from "@bac/shared";
import { DEFINITIONS, HARVEST_CAPACITY } from "@bac/content";
export function describeOrder(entity: Entity): string {
  if (entity.kind === "headquarters")
    return entity.queue.length
      ? "Production active · Right click ground to set rally"
      : "Awaiting production orders · Right click ground to set rally";
  if (entity.order.type === "harvest")
    return entity.cargo >= HARVEST_CAPACITY
      ? "Returning resources"
      : `Harvesting · ${entity.cargo}/${HARVEST_CAPACITY} carried`;
  if (entity.order.type === "escort")
    return `Escorting Harvester #${entity.order.targetId}`;
  if (entity.order.type === "attack") return "Engaging enemy";
  if (entity.order.type === "attack-move")
    return "Advancing · engage on contact";
  if (entity.order.type === "move") return "Moving to destination";
  return DEFINITIONS[entity.kind].damage > 0
    ? "Holding position · weapons ready"
    : "Awaiting orders";
}
export const unitName = (entity: Entity): string =>
  DEFINITIONS[entity.kind].name;
