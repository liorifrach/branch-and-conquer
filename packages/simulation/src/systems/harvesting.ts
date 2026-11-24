import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import {
  cargoCapacity,
  DEFINITIONS,
  HARVEST_AMOUNT,
  HARVEST_TICKS,
  isHarvester,
} from "@bac/content";
import { headquarters } from "../entities";
import { event } from "../events";
import { setOrder } from "../orders";
import { distance } from "../geometry";
import { moveIntoArea } from "./movement";
import { deliverCargo } from "./crystal-delivery";

/**
 * Whether a Harvester can mine a deposit: its center within one tile of the
 * deposit's center on both axes, so from any of the eight tiles around it,
 * diagonals included (#288). The deposit's own tile is solid, so a Harvester
 * stands beside it. The old reach, 1000 from the center, covered the four
 * straight neighbors but not the diagonal ones (about 1414 away), which a
 * Harvester sharing a field or arriving round a corner often stands on.
 * A straight approach starts mining at the same distance as before.
 */
export function canMine(entity: Point, deposit: Point): boolean {
  return (
    Math.abs(entity.x - deposit.x) <= TILE &&
    Math.abs(entity.y - deposit.y) <= TILE
  );
}

/**
 * Another Harvester of the same side that this one stands on top of, if one
 * with a lower id does. Harvesters pass through each other, so two sent to
 * the same field would otherwise pick the same nearest side and mine stacked
 * on one point, drawn as one, and with every attacker's choice between them
 * a tie (#288). The lower id keeps the spot; the other moves to a free side.
 */
function stackedOn(state: GameState, entity: Entity): Entity | undefined {
  const reach = 2 * DEFINITIONS[entity.kind].radius;
  return state.entities.find(
    (e) =>
      e.id < entity.id &&
      e.owner === entity.owner &&
      e.health > 0 &&
      isHarvester(e.kind) &&
      distance(e, entity) < reach,
  );
}

/**
 * Whether another Harvester of the same side stands at `point`, measured by
 * distance rather than by tile: a position exactly on a tile edge rounds to
 * one tile for one side and to the other for its half-turn twin (#343).
 */
function takenBy(state: GameState, entity: Entity): (point: Point) => boolean {
  const reach = 2 * DEFINITIONS[entity.kind].radius;
  const others = state.entities.filter(
    (e) =>
      e.id !== entity.id &&
      e.owner === entity.owner &&
      e.health > 0 &&
      isHarvester(e.kind),
  );
  return (point) => others.some((e) => distance(e, point) < reach);
}

export function harvesting(state: GameState, entity: Entity): void {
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
  let deposit = state.map.deposits.find(
    (d) => d.id === order.depositId && d.amount > 0,
  );
  if (!deposit) {
    // Salvage piles are only collected on an explicit order.
    deposit = state.map.deposits
      .filter((d) => d.amount > 0 && !d.salvage)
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
  const field = deposit;
  if (canMine(entity, field) && !stackedOn(state, entity)) {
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
  }
  // A mining goal in #284's movement-goal contract (#288): walk to the
  // nearest tile it can mine from, on whichever side it approaches, that no
  // other Harvester of its side stands on.
  else {
    const taken = takenBy(state, entity);
    moveIntoArea(
      state,
      entity,
      `mine:${field.id}`,
      (point) => canMine(point, field) && !taken(point),
    );
  }
}
