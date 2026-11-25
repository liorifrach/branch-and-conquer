import { DEFINITIONS } from "@bac/content";
import type { Entity, GameState } from "@bac/shared";
import { distance } from "../geometry";
import { setOrder } from "../orders";
import { ARRIVAL_DISTANCE, move } from "./movement";

/** Only a Sentinel boards a Troop Transport (#392). */
export function canBoard(entity: Entity): boolean {
  return entity.health > 0 && !entity.tunnel && entity.kind === "soldier";
}

/** How many passengers `transport` can carry; 0 for a kind that carries none. */
export function seatsOf(transport: Entity): number {
  return DEFINITIONS[transport.kind].transport?.capacity ?? 0;
}

export function freeSeats(transport: Entity): number {
  return seatsOf(transport) - (transport.passengers?.length ?? 0);
}

/** The owner's living transport with this id, if it is one. */
export function transportOf(
  state: GameState,
  owner: number,
  id: unknown,
): Entity | undefined {
  return state.entities.find(
    (e) =>
      e.id === id &&
      e.owner === owner &&
      e.health > 0 &&
      !e.tunnel &&
      seatsOf(e) > 0,
  );
}

/**
 * A Sentinel ordered aboard walks to its transport and boards on reaching it:
 * it leaves the field, keeping its id, owner and health, and sits in the
 * transport's passengers. The order is dropped, and the Sentinel stays where
 * it is, when the transport is gone or full by the time it gets there.
 */
export function approachTransport(state: GameState, unit: Entity): void {
  const order = unit.order;
  if (order.type !== "board-transport") return;
  const transport = transportOf(state, unit.owner, order.transportId);
  if (!transport || freeSeats(transport) <= 0 || !canBoard(unit)) {
    setOrder(unit, { type: "idle" });
    return;
  }
  const reach =
    DEFINITIONS[unit.kind].radius +
    DEFINITIONS[transport.kind].radius +
    ARRIVAL_DISTANCE;
  if (distance(unit, transport) <= reach) {
    setOrder(unit, { type: "idle" });
    (transport.passengers ??= []).push(unit);
    state.entities = state.entities.filter((e) => e !== unit);
    return;
  }
  move(state, unit, transport);
}
