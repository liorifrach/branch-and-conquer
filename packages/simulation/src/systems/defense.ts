import type { DamageObserver } from "../entities";
import type { Entity, GameState } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { applyDamage } from "../entities";
import { shotDamage } from "../damage";
import { event } from "../events";
import { inRange, nearestEnemy } from "./combat";

/**
 * Stationary defenses: inactive while under construction, then fire at the
 * nearest enemy in range. They never move or pursue.
 */
export function updateDefense(
  state: GameState,
  building: Entity,
  observer?: DamageObserver,
): void {
  if (building.construction > 0) {
    building.construction--;
    return;
  }
  const weapon = DEFINITIONS[building.kind].weapon;
  const weaponState = building.weapon;
  if (!weapon || !weaponState) return;
  const target = nearestEnemy(state, building, weapon.range);
  if (!target || !inRange(building, target, weapon.range)) return;
  building.facing = Math.atan2(target.y - building.y, target.x - building.x);
  if (weaponState.nextAttack <= state.tick) {
    applyDamage(target, shotDamage(state, building, target), observer);
    weaponState.nextAttack = state.tick + weapon.cooldown;
    event(state, "shot", building, target);
  }
}
