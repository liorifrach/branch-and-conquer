import { DEFINITIONS, isInfantry } from "@bac/content";
import type { Entity, GameState } from "@bac/shared";
import { isAirborne } from "../targeting";

/**
 * Pinning (#423): a hit from a weapon with a `pin` (the Attack Dog's bite)
 * holds enemy infantry in place for a short, fixed time. A pinned unit keeps
 * its orders and keeps firing, but does not move until the pin ends. Then no
 * pinning weapon can pin it again until its immunity ends, so dogs cannot
 * chain a soldier in place.
 */

/** Whether `entity` is held in place this tick. */
export function isPinned(state: Readonly<GameState>, entity: Entity): boolean {
  return (entity.pinnedUntil ?? 0) > state.tick;
}

/** Whether a pinning hit would pin `target` now. */
export function canBePinned(
  state: Readonly<GameState>,
  target: Entity,
): boolean {
  return (
    target.health > 0 &&
    isInfantry(target.kind) &&
    !target.tunnel &&
    !isAirborne(target) &&
    (target.pinImmuneUntil ?? 0) <= state.tick
  );
}

/**
 * Applies `attacker`'s pin to `target` after its hit landed. The first
 * pinning hit in a tick wins: units act in id order, so when two dogs bite
 * the same soldier on one tick, the lower id pins it and the other's bite
 * only does its damage.
 */
export function pinOnHit(
  state: GameState,
  attacker: Entity,
  target: Entity,
): void {
  const pin = DEFINITIONS[attacker.kind].pin;
  if (!pin || attacker.owner === target.owner || !canBePinned(state, target))
    return;
  target.pinnedUntil = state.tick + pin.ticks;
  target.pinImmuneUntil = state.tick + pin.ticks + pin.immunityTicks;
}
