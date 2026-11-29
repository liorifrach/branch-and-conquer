import { TICKS_PER_SECOND, type Entity, type GameState } from "@bac/shared";
import { distance } from "../geometry";
import { findPath } from "../pathfinding";

type Deposit = GameState["map"]["deposits"][number];
const NO_REACHABLE_FIELD = "harvest:none";

/**
 * Keep the existing distance/ID preference, but skip disconnected fields.
 * Ignore moving units here: traffic is not a permanently unreachable field.
 * An empty search retries once a second, using saved route state rather than
 * an unsaved cache, so new routes/fields can become available after a wait.
 */
export function nextHarvestDeposit(
  state: GameState,
  entity: Entity,
  candidates: readonly Deposit[],
): Deposit | undefined {
  const route = entity.movement;
  if (!route) return undefined;
  if (
    route.pathGoal === NO_REACHABLE_FIELD &&
    (state.tick + entity.id) % TICKS_PER_SECOND !== 0
  )
    return undefined;
  for (const deposit of [...candidates].sort(
    (a, b) => distance(a, entity) - distance(b, entity) || a.id - b.id,
  )) {
    const inReach = distance(entity, deposit) <= 1000;
    const end = inReach
      ? undefined
      : findPath(state, entity, deposit, undefined, entity).at(-1);
    if (inReach || (end && distance(end, deposit) <= 1000)) {
      route.path = [];
      route.pathGoal = "";
      route.blockedTicks = 0;
      return deposit;
    }
  }
  route.path = [];
  route.pathGoal = NO_REACHABLE_FIELD;
  route.blockedTicks = 0;
  return undefined;
}
