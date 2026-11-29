import {
  TICKS_PER_SECOND,
  TILE,
  type Entity,
  type GameState,
  type Point,
} from "@bac/shared";
import { distance } from "../geometry";
import { findPath } from "../pathfinding";

type Deposit = GameState["map"]["deposits"][number];
const NO_REACHABLE_FIELD = "harvest:none";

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
    // Within mining reach (`canMine`): the deposit's own tile is solid
    // (#288), so a path ends beside it, on a diagonal tile as often as not.
    const inReach = canMine(entity, deposit);
    const end = inReach
      ? undefined
      : findPath(state, entity, deposit, undefined, entity).at(-1);
    if (inReach || (end && canMine(end, deposit))) {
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
