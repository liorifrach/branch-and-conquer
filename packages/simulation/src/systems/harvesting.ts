import type { Entity, GameState } from "@bac/shared";
import { HARVEST_AMOUNT, HARVEST_CAPACITY, HARVEST_TICKS } from "@bac/content";
import { distance } from "../geometry";
import { move } from "./movement";
import { deliverCargo } from "./crystal-delivery";

export function harvesting(state: GameState, entity: Entity): void {
  if (entity.order.type !== "harvest") return;
  let deposit = state.map.deposits.find(
    (d) =>
      d.id ===
        (entity.order.type === "harvest" ? entity.order.depositId : null) &&
      d.amount > 0,
  );
  if (!deposit) {
    deposit = state.map.deposits
      .filter((d) => d.amount > 0)
      .sort(
        (a, b) => distance(a, entity) - distance(b, entity) || a.id - b.id,
      )[0];
    entity.order.depositId = deposit?.id ?? null;
  }
  if (entity.cargo >= HARVEST_CAPACITY || (!deposit && entity.cargo > 0)) {
    deliverCargo(state, entity, entity.order);
    return;
  }
  if (!deposit) return;
  if (distance(entity, deposit) <= 1000) {
    entity.path = [];
    entity.harvestProgress++;
    if (entity.harvestProgress >= HARVEST_TICKS) {
      const amount = Math.min(
        HARVEST_AMOUNT,
        deposit.amount,
        HARVEST_CAPACITY - entity.cargo,
      );
      entity.cargo += amount;
      deposit.amount -= amount;
      entity.harvestProgress = 0;
    }
  } else move(state, entity, deposit);
}
