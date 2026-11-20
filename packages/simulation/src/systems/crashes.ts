import type { DamageObserver } from "../entities";
import { TILE, type Entity, type GameState } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { applyDamage } from "../entities";
import { distance } from "../geometry";
import { layerOf } from "../targeting";

/**
 * A destroyed unit with a `crash` rule (the Attack Helicopter) does not vanish:
 * it becomes a falling wreck at the spot where it was shot down. Called once,
 * on the tick it is removed.
 */
export function startCrash(state: GameState, entity: Entity): void {
  const crash = DEFINITIONS[entity.kind].crash;
  if (!crash) return;
  state.wrecks.push({
    owner: entity.owner,
    kind: entity.kind,
    x: entity.x,
    y: entity.y,
    facing: entity.facing,
    startTick: state.tick,
    landTick: state.tick + crash.ticks,
  });
}

/**
 * Wrecks that land this tick damage every ground entity of either side within
 * their radius, by a flat amount like an airstrike missile (no armor scaling),
 * and are then gone. Runs before the outcome, so what they destroy is removed
 * on the same tick. Entities are visited in state order, so the result does
 * not depend on anything but the state.
 */
export function resolveWrecks(
  state: GameState,
  observer?: DamageObserver,
): void {
  const landed = state.wrecks.filter((w) => w.landTick <= state.tick);
  if (landed.length === 0) return;
  state.wrecks = state.wrecks.filter((w) => w.landTick > state.tick);
  for (const wreck of landed) {
    const crash = DEFINITIONS[wreck.kind].crash;
    if (!crash) continue;
    for (const entity of state.entities)
      if (
        entity.health > 0 &&
        layerOf(entity.kind) === "ground" &&
        distance(entity, wreck) <= crash.tileRadius * TILE
      )
        applyDamage(entity, crash.damage, observer);
    state.events.push({
      tick: state.tick,
      type: "wreck-impact",
      entityId: 0,
      from: { x: wreck.x, y: wreck.y },
      to: { x: wreck.x, y: wreck.y },
      owner: wreck.owner,
    });
  }
}
