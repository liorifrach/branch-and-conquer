import type { Entity, GameState, Order, Point } from "@bac/shared";
import { tileOf } from "../buildings/occupancy";
import { setOrder } from "../orders";
import { walkable } from "../pathfinding";
import { move } from "./movement";

type PatrolOrder = Extract<Order, { type: "patrol" }>;

function isWalkable(state: GameState, point: Point): boolean {
  const { tileX, tileY } = tileOf(point);
  return walkable(state, tileX, tileY);
}

export function advancePatrol(
  state: GameState,
  entity: Entity,
  order: PatrolOrder,
): void {
  if (
    !isWalkable(state, order.origin) ||
    !isWalkable(state, order.destination)
  ) {
    setOrder(entity, { type: "idle" });
    return;
  }
  const endpoint = order.returning ? order.origin : order.destination;
  const arrived = move(state, entity, endpoint);
  const current = tileOf(entity);
  const goal = tileOf(endpoint);
  // Treat entering the endpoint tile as arrival so a squad can turn without
  // queueing for the same exact point.
  if (
    arrived ||
    (current.tileX === goal.tileX && current.tileY === goal.tileY)
  ) {
    setOrder(entity, { ...order, returning: !order.returning });
  } else if (!entity.path.length && entity.blockedTicks === 0) {
    setOrder(entity, { type: "idle" });
  }
}
