import type { DamageObserver } from "../entities";
import { TILE, type Entity, type GameState } from "@bac/shared";
import { applyDamage, escortTarget } from "../entities";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { event } from "../events";
import { setOrder } from "../orders";
import { canTarget, isAirborne } from "../targeting";
import { move } from "./movement";
import { releaseHealPulse, treatWounded } from "./healing";

export function inRange(
  entity: Entity,
  target: Entity,
  range: number,
): boolean {
  return distance(entity, target) <= range + DEFINITIONS[target.kind].radius;
}

export function nearestEnemy(
  state: GameState,
  entity: Entity,
  range: number,
): Entity | undefined {
  const weapon = DEFINITIONS[entity.kind].range;
  return state.entities
    .filter(
      (e) =>
        e.owner !== entity.owner &&
        e.health > 0 &&
        canTarget(entity, e) &&
        inRange(entity, e, range) &&
        // A ground unit shoots a flyer that comes into weapon range but never
        // picks one it cannot already hit: it would have to leave its post or
        // route to chase something faster that ignores the terrain. Leaving the
        // flyer out here, before the nearest is chosen, keeps it from hiding a
        // ground target that is in range. An explicit attack order still chases.
        (!isAirborne(e) || isAirborne(entity) || inRange(entity, e, weapon)),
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
        canTarget(entity, e),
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
      if (entity.nextAttack <= state.tick) {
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
