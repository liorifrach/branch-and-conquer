import type { DamageObserver } from "../entities";
import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { applyDamage, escortTarget } from "../entities";
import { DEFINITIONS, RETALIATION_TICKS } from "@bac/content";
import { distance } from "../geometry";
import { event } from "../events";
import { advanceMoveOrder, setOrder } from "../orders";
import { canTarget, isAirborne } from "../targeting";
import { move, moveIntoArea } from "./movement";
import { advancePatrol } from "./patrol";
import { canObserve } from "../observation";
import { releaseHealPulse, treatWounded } from "./healing";
import { spotted } from "./siege";
import { shotDamage } from "../damage";

export function inRange(entity: Point, target: Entity, range: number): boolean {
  return distance(entity, target) <= range + DEFINITIONS[target.kind].radius;
}

/**
 * The nearest living enemy within `range` that `entity`'s owner can observe
 * (for a weapon that needs a spotter, that its side currently sees).
 * Units and defenses never acquire an enemy on unexplored ground, so automatic
 * targeting cannot reveal or follow what the shroud hides.
 */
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
        canObserve(state, entity.owner, e) &&
        (!DEFINITIONS[entity.kind].needsSpotter ||
          spotted(state, entity.owner, e)) &&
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

/** Apply the shot and record the shield response before another attacker can fire. */
export function fireShot(
  state: GameState,
  attacker: Entity,
  target: Entity,
  observer?: DamageObserver,
): void {
  const def = DEFINITIONS[attacker.kind];
  const shield = target.shield;
  applyDamage(target, shotDamage(state, attacker, target), observer);
  target.lastAttackerId = attacker.id;
  target.lastAttackedTick = state.tick;
  attacker.nextAttack = state.tick + def.cooldown;
  event(state, "shot", attacker, target, {
    shooterKind: attacker.kind,
    targetId: target.id,
    targetKind: target.kind,
    shield:
      shield === target.shield
        ? "none"
        : target.shield > 0
          ? "absorbed"
          : "broken",
  });
}

/**
 * The living enemy that shot `entity` within the last `RETALIATION_TICKS`
 * and that its owner can observe, if any. Only consulted when no enemy is inside the unit's own search
 * range, so it lets units answer longer-ranged attackers without changing
 * which target they pick in an ordinary fight.
 */
export function retaliationTarget(
  state: GameState,
  entity: Entity,
): Entity | undefined {
  if (
    entity.lastAttackerId === null ||
    state.tick - entity.lastAttackedTick > RETALIATION_TICKS
  )
    return undefined;
  return state.entities.find(
    (e) =>
      e.id === entity.lastAttackerId &&
      e.owner !== entity.owner &&
      e.health > 0 &&
      // Same rule as an attack order: never chase onto unexplored ground.
      canObserve(state, entity.owner, e),
  );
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
        canTarget(entity, e) &&
        // A target that moves onto unexplored ground is lost, so an order by
        // id cannot follow an enemy the owner can no longer see.
        canObserve(state, entity.owner, e),
    );
    if (!target) setOrder(entity, { type: "idle" });
  } else if (entity.order.type !== "move")
    // Idle and attack-moving units answer a longer-ranged attacker once
    // nothing is within their own reach. Move and escort orders keep the
    // player's intent; an explicit attack order already names its target.
    target =
      nearestEnemy(
        state,
        entity,
        def.range + (entity.order.type === "attack-move" ? 2000 : 0),
      ) ?? retaliationTarget(state, entity);
  if (target) {
    if (inRange(entity, target, def.range)) {
      entity.facing = Math.atan2(target.y - entity.y, target.x - entity.x);
      // No spotter, no fire: a weapon that needs a spotter keeps its order
      // but holds fire until its side currently sees the target.
      const clear = !def.needsSpotter || spotted(state, entity.owner, target);
      if (clear && entity.nextAttack <= state.tick) {
        fireShot(state, entity, target, observer);
        releaseHealPulse(state, entity);
      }
    } else {
      const key = `fire:${target.id}:${Math.floor(target.x / TILE)},${Math.floor(target.y / TILE)}`;
      moveIntoArea(
        state,
        entity,
        key,
        (point) => inRange(point, target, def.range),
        target,
      );
    }
  } else {
    treatWounded(state, entity);
    if (entity.order.type === "patrol")
      advancePatrol(state, entity, entity.order);
    else if (
      entity.order.type === "move" ||
      entity.order.type === "attack-move"
    ) {
      const result = move(state, entity, entity.order.destination);
      if (result === "arrived" || result === "unreachable")
        advanceMoveOrder(entity);
    }
  }
}
