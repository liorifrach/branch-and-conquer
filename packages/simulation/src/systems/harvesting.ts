import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import {
  FOOTPRINT,
  HARVEST_AMOUNT,
  HARVEST_CAPACITY,
  HARVEST_TICKS,
} from "@bac/content";
import { headquarters } from "../entities";
import { setOrder } from "../orders";
import { distance } from "../geometry";
import { event } from "../events";
import { moveIntoArea } from "./movement";
import { isBuilding } from "../buildings/occupancy";

/** Harvesters within this distance of the headquarters' center unload. */
const DELIVERY_RANGE = 2600;

/**
 * Whether a Harvester can unload: within DELIVERY_RANGE, or standing on a
 * tile beside the headquarters footprint, corners included. Pathing toward
 * the headquarters can end on a diagonal corner tile (about 2828 from the
 * center), which the range alone misses, so Harvesters arriving there used
 * to wait forever (#88).
 *
 * "Beside" is measured from the Harvester's center to the footprint's edge,
 * at most one tile. A Harvester pressed against a unit on the next tile
 * stays outside that reach, so cargo never jumps across an occupied gap.
 */
function canDeliver(entity: Point, hq: Entity): boolean {
  if (distance(entity, hq) <= DELIVERY_RANGE) return true;
  if (!isBuilding(hq)) return false;
  const halfWidth = (FOOTPRINT[hq.kind] + 0.5) * TILE;
  const gapX = Math.max(0, Math.abs(entity.x - hq.x) - halfWidth);
  const gapY = Math.max(0, Math.abs(entity.y - hq.y) - halfWidth);
  return Math.hypot(gapX, gapY) <= TILE;
}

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

function deliver(state: GameState, entity: Entity, hq: Entity): boolean {
  if (!canDeliver(entity, hq)) {
    moveIntoArea(state, entity, `unload:${hq.id}`, (point) =>
      canDeliver(point, hq),
    );
    return false;
  }
  const amount = entity.cargo;
  state.players[entity.owner].credits += amount;
  state.players[entity.owner].gathered += amount;
  entity.cargo = 0;
  entity.pathGoal = "";
  event(
    state,
    { type: "delivered", amount, receiverKind: hq.kind },
    entity,
    hq,
  );
  return true;
}

export function harvesting(state: GameState, entity: Entity): void {
  const order = entity.order;
  if (order.type !== "harvest" && order.type !== "return-cargo") return;
  const hq = headquarters(state, entity.owner);
  if (!hq) return;
  if (order.type === "return-cargo") {
    if (hq.health > 0 && entity.cargo > 0 && !deliver(state, entity, hq))
      return;
    setOrder(entity, { type: "harvest", depositId: order.depositId });
    return;
  }
  let deposit = state.map.deposits.find(
    (d) => d.id === order.depositId && d.amount > 0,
  );
  if (!deposit) {
    deposit = state.map.deposits
      .filter((d) => d.amount > 0)
      .sort(
        (a, b) => distance(a, entity) - distance(b, entity) || a.id - b.id,
      )[0];
    order.depositId = deposit?.id ?? null;
  }
  if (entity.cargo >= HARVEST_CAPACITY || (!deposit && entity.cargo > 0)) {
    deliver(state, entity, hq);
    return;
  }
  if (!deposit) return;
  const field = deposit;
  if (canMine(entity, field)) {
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
      event(state, "crystal-pickup", entity, deposit);
    }
  }
  // A mining goal in #284's movement-goal contract (#288): walk to the
  // nearest tile it can mine from, on whichever side it approaches, like
  // unloading does for the headquarters.
  else
    moveIntoArea(state, entity, `mine:${field.id}`, (point) =>
      canMine(point, field),
    );
}
