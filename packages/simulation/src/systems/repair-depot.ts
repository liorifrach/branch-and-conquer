import type { Entity, GameState } from "@bac/shared";
import { TILE } from "@bac/shared";
import { DEFINITIONS, REPAIR_DEPOT, domainOf, targetClass } from "@bac/content";
import { isUnit } from "../buildings/occupancy";
import { setOrder } from "../orders";
import { moveIntoArea } from "./movement";
import { pointFree, unloadSlots } from "./passengers";
import { releasePin } from "./pin";

/**
 * A ground vehicle that may drive into a Repair Depot (#747): a living
 * Tank, Attack Jeep, Artillery, Flak Truck, Harvester, Bulldozer or Troop
 * Transport on the surface. Ships have the Port; a Troop Transport must be
 * empty, so nobody rides along unseen.
 */
export function canEnterRepairDepot(unit: Entity): boolean {
  return (
    unit.health > 0 &&
    isUnit(unit) &&
    !unit.tunnel &&
    !unit.uav &&
    !unit.passengers?.length &&
    targetClass(unit.kind) === "vehicle" &&
    domainOf(unit.kind) === "ground"
  );
}

/** The owner's finished, living Repair Depot with this id, if it is one. */
export function repairDepotOf(
  state: Readonly<GameState>,
  owner: number,
  id: unknown,
): Entity | undefined {
  return state.entities.find(
    (e) =>
      e.id === id &&
      e.owner === owner &&
      e.kind === "repair-depot" &&
      e.health > 0 &&
      e.construction === 0,
  );
}

/** Health one repair pulse restores to a vehicle of `maxHealth`. */
export function repairDepotAmount(maxHealth: number): number {
  return Math.ceil((maxHealth * REPAIR_DEPOT.percent) / 100);
}

/**
 * A vehicle ordered into a Repair Depot (#747), in its own update and so in
 * stable entity order. It drives to the depot's edge; there it enters if the
 * bay is free, or waits beside it keeping its order, so vehicles take turns
 * in entity order. The order ends when the depot is gone, the vehicle can no
 * longer enter, it is already whole, or the depot cannot be reached.
 * Entering leaves the field: the vehicle keeps its id, owner and health.
 */
export function approachRepairDepot(state: GameState, unit: Entity): void {
  const order = unit.order;
  if (order.type !== "enter-repair-depot") return;
  const depot = repairDepotOf(state, unit.owner, order.depotId);
  if (!depot || !canEnterRepairDepot(unit) || unit.health >= unit.maxHealth) {
    setOrder(unit, { type: "idle" });
    return;
  }
  const reach = DEFINITIONS[depot.kind].radius + TILE;
  const beside = (p: { x: number; y: number }) =>
    Math.hypot(p.x - depot.x, p.y - depot.y) <= reach;
  if (!beside(unit)) {
    if (
      moveIntoArea(state, unit, `repair-depot:${depot.id}`, beside) ===
      "unreachable"
    )
      setOrder(unit, { type: "idle" });
    return;
  }
  // Another vehicle is inside: wait here and take the next turn.
  if (depot.repairBay) return;
  setOrder(unit, { type: "idle" });
  // Going inside leaves the field, as boarding does (#392, #423).
  releasePin(state, unit);
  delete unit.burn;
  unit.camouflagedUntil = 0;
  unit.camouflageProgress = 0;
  unit.lastAttackerId = null;
  unit.lastAttackedTick = -1;
  unit.x = depot.x;
  unit.y = depot.y;
  depot.repairBay = unit;
  state.entities = state.entities.filter((e) => e !== unit);
}

/**
 * Puts the vehicle inside `depot` back on the field, on the first free tile
 * around it, idle. Returns false, leaving it inside, when no tile is free.
 */
export function releaseRepairBay(state: GameState, depot: Entity): boolean {
  const unit = depot.repairBay;
  if (!unit) return false;
  const slot = unloadSlots(state, depot).find((point) =>
    pointFree(state, point, unit),
  );
  if (!slot) return false;
  unit.x = slot.x;
  unit.y = slot.y;
  setOrder(unit, { type: "idle" });
  if (DEFINITIONS[unit.kind].setupTicks) unit.movedAt = state.tick;
  state.entities.push(unit);
  delete depot.repairBay;
  return true;
}

/**
 * Repairs the vehicle in every living Repair Depot (#747): on ticks
 * divisible by `REPAIR_DEPOT.intervalTicks` it regains `REPAIR_DEPOT.percent`
 * of its maximum health, rounded up and never past full, for free. A whole
 * vehicle drives out to a free tile, or waits inside until one clears. The
 * rhythm comes from the tick count, so snapshots need no extra state.
 */
export function resolveRepairDepots(state: GameState): void {
  const pulse = state.tick % REPAIR_DEPOT.intervalTicks === 0;
  for (const depot of [...state.entities]) {
    const unit = depot.repairBay;
    if (!unit || depot.health <= 0) continue;
    if (pulse && unit.health < unit.maxHealth)
      unit.health = Math.min(
        unit.maxHealth,
        unit.health + repairDepotAmount(unit.maxHealth),
      );
    if (unit.health >= unit.maxHealth) releaseRepairBay(state, depot);
  }
}

/** Vehicles inside the player's Repair Depots; they still count against the unit limit. */
export function countRepairDepotOccupants(
  state: Readonly<GameState>,
  owner: number,
): number {
  return state.entities.reduce(
    (sum, e) => (e.owner === owner && e.repairBay ? sum + 1 : sum),
    0,
  );
}
