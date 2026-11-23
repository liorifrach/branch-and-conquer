import type { Entity, GameState } from "@bac/shared";
import {
  TERRITORY,
  type TerritoryRules,
  cargoCapacity,
  HARVEST_AMOUNT,
  HARVEST_TICKS,
} from "@bac/content";
import { headquarters } from "../entities";
import { event } from "../events";
import { setOrder } from "../orders";
import { distance } from "../geometry";
import { move } from "./movement";
import { deliverCargo } from "./crystal-delivery";
import { depositOpenTo } from "./territory";

export function harvesting(
  state: GameState,
  entity: Entity,
  territory: TerritoryRules = TERRITORY,
): void {
  const order = entity.order;
  if (order.type !== "harvest" && order.type !== "return-cargo") return;
  if (order.type === "return-cargo") {
    const hq = headquarters(state, entity.owner);
    if (
      hq &&
      hq.health > 0 &&
      entity.cargo > 0 &&
      !deliverCargo(state, entity, order)
    )
      return;
    setOrder(entity, { type: "harvest", depositId: order.depositId });
    return;
  }
  // A deposit on enemy territory is closed (#365): drop it and find another.
  const open = (d: (typeof state.map.deposits)[number]) =>
    d.amount > 0 && depositOpenTo(state, entity.owner, d, territory);
  let deposit = state.map.deposits.find(
    (d) => d.id === order.depositId && open(d),
  );
  if (!deposit) {
    deposit = state.map.deposits
      .filter(open)
      .sort(
        (a, b) => distance(a, entity) - distance(b, entity) || a.id - b.id,
      )[0];
    order.depositId = deposit?.id ?? null;
  }
  const capacity = cargoCapacity(entity.kind);
  if (entity.cargo >= capacity || (!deposit && entity.cargo > 0)) {
    deliverCargo(state, entity, order);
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
        capacity - entity.cargo,
      );
      entity.cargo += amount;
      deposit.amount -= amount;
      entity.harvestProgress = 0;
      event(state, "crystal-pickup", entity, deposit);
    }
  } else move(state, entity, deposit);
}
