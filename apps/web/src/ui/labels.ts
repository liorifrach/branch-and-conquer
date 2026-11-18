import type { Entity } from "@bac/shared";
import { DEFINITIONS, HARVEST_CAPACITY } from "@bac/content";
export function describeOrder(
  entity: Entity,
  total = DEFINITIONS[entity.kind].buildTicks,
): string {
  if (entity.tunnel)
    return "Underground · moves at 80% speed · fights en route · exits automatically";
  if (entity.order.type === "enter-tunnel")
    return "Approaching shared tunnel · travels to the opposite exit";
  if (entity.kind === "tunnel-entrance" && entity.construction === 0)
    return "Shared tunnel · right click with Sentinels or Medics to enter · use attack mode to attack";
  if (entity.construction > 0) {
    const done = Math.floor(((total - entity.construction) / total) * 100);
    return `Under construction · ${done}% · ${entity.kind === "tunnel-entrance" ? "protected from enemy attacks until both entrances finish" : "inactive until complete"}`;
  }
  if (entity.repair) return "Repairing · health restores over time";
  if (DEFINITIONS[entity.kind].behavior === "defense")
    return "Guarding · fires at enemies in range";
  if (entity.kind === "headquarters")
    return entity.queue.length
      ? "Production active · Right click ground to set rally"
      : "Awaiting production orders · Right click ground to set rally";
  if (entity.order.type === "harvest")
    return entity.cargo >= HARVEST_CAPACITY
      ? "Returning resources"
      : `Harvesting · ${entity.cargo}/${HARVEST_CAPACITY} carried`;
  if (entity.order.type === "return-cargo")
    return `Returning to headquarters · ${entity.cargo} carried`;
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
