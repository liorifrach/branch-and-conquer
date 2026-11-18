import type { DamageObserver } from "../entities";
import { TILE, type Entity, type GameState } from "@bac/shared";
import { applyDamage, escortTarget } from "../entities";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { event } from "../events";
import { setOrder } from "../orders";
import { move } from "./movement";
import { canObserve } from "../observation";
import { releaseHealPulse, treatWounded } from "./healing";

export function inRange(
  entity: Entity,
  target: Entity,
  range: number,
): boolean {
  return distance(entity, target) <= range + DEFINITIONS[target.kind].radius;
}

/**
 * Whether `target` is inside the weapon reach of one of `owner`'s armed units
 * or finished defenses, other than units that themselves need spotters. A
 * weapon with `needsSpotter` fires only at such targets.
 */
export function spotted(
  state: GameState,
  owner: Entity["owner"],
  target: Entity,
): boolean {
  return state.entities.some((e) => {
    const def = DEFINITIONS[e.kind];
    return (
      e.owner === owner &&
      e.health > 0 &&
      e.construction === 0 &&
      def.damage > 0 &&
      !def.needsSpotter &&
      inRange(e, target, def.range)
    );
  });
}

/**
 * The nearest living enemy within `range` that `entity`'s owner can observe
 * (and, for a weapon that needs spotters, that is spotted).
 * Units and defenses never acquire an enemy on unexplored ground, so automatic
 * targeting cannot reveal or follow what the shroud hides.
 */
export function nearestEnemy(
  state: GameState,
  entity: Entity,
  range: number,
): Entity | undefined {
  return state.entities
    .filter(
      (e) =>
        e.owner !== entity.owner &&
        e.health > 0 &&
        inRange(entity, e, range) &&
        canObserve(state, entity.owner, e) &&
        (!DEFINITIONS[entity.kind].needsSpotter ||
          spotted(state, entity.owner, e)),
    )
    .sort(
      (a, b) => distance(a, entity) - distance(b, entity) || a.id - b.id,
    )[0];
}

export function updateCombatUnit(
  state: GameState,
  entity: Entity,
  observer?: DamageObserver,
): void {
  const def = DEFINITIONS[entity.kind];
  let target: Entity | undefined;
  if (entity.order.type === "escort") {
    const harvester = escortTarget(state, entity.owner, entity.order.targetId);
    if (!harvester) {
      setOrder(entity, { type: "idle" });
      return;
    }
    // Leave room to turn at the deposit and headquarters. Regroup before firing.
    if (distance(entity, harvester) > 2 * TILE) {
      move(state, entity, harvester);
      return;
    }
    target = nearestEnemy(state, entity, def.range);
  } else if (entity.order.type === "attack") {
    target = state.entities.find(
      (e) =>
        entity.order.type === "attack" &&
        e.id === entity.order.targetId &&
        e.owner !== entity.owner &&
        e.health > 0 &&
        // A target that moves onto unexplored ground is lost, so an order by
        // id cannot follow an enemy the owner can no longer see.
        canObserve(state, entity.owner, e),
    );
    if (!target) setOrder(entity, { type: "idle" });
  } else if (entity.order.type !== "move")
    target = nearestEnemy(
      state,
      entity,
      def.range + (entity.order.type === "attack-move" ? 2000 : 0),
    );
  if (target) {
    if (inRange(entity, target, def.range)) {
      entity.facing = Math.atan2(target.y - entity.y, target.x - entity.x);
      // A spotter-dependent weapon keeps its order but holds fire until one
      // of its owner's other units has the target in reach.
      const clear = !def.needsSpotter || spotted(state, entity.owner, target);
      if (clear && entity.nextAttack <= state.tick) {
        applyDamage(target, def.damage, observer);
        entity.nextAttack = state.tick + def.cooldown;
        event(state, "shot", entity, target);
        releaseHealPulse(state, entity);
      }
    } else move(state, entity, target);
  } else {
    treatWounded(state, entity);
    if (entity.order.type === "move" || entity.order.type === "attack-move") {
      if (move(state, entity, entity.order.destination))
        setOrder(entity, { type: "idle" });
    }
  }
}
