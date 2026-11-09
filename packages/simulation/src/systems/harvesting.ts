import type { Entity, GameState } from "@bac/shared";
import { HARVEST_AMOUNT, HARVEST_CAPACITY, HARVEST_TICKS } from "@bac/content";
import { headquarters } from "../entities";
import { distance } from "../geometry";
import { event } from "../events";
import { move } from "./movement";

export function harvesting(state: GameState, entity: Entity): void {
  if (entity.order.type !== "harvest") return;
  const hq = headquarters(state, entity.owner);
  if (!hq) return;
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
    if (distance(entity, hq) <= 2600) {
      state.players[entity.owner].credits += entity.cargo;
      state.players[entity.owner].gathered += entity.cargo;
      entity.cargo = 0;
      entity.pathGoal = "";
      event(state, "delivered", entity, hq);
    } else move(state, entity, hq);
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
