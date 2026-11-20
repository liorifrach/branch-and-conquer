import type { Entity, GameState } from "@bac/shared";
import { DAMAGE_PERCENT, DEFINITIONS } from "@bac/content";
import { weaponDamage } from "./research";
import { isAirborne } from "./targeting";

/**
 * Damage one shot from `attacker` deals to `target`: the attacker's weapon
 * damage including research, scaled by the weapon/armor percentage, rounded
 * half up once and never below 1. Shields absorb the result like any damage.
 * Unarmed attackers deal 0. Mines and airstrikes do not use this rule.
 */
export function shotDamage(
  state: Readonly<GameState>,
  attacker: Entity,
  target: Entity,
): number {
  const def = DEFINITIONS[attacker.kind];
  const full = weaponDamage(state, attacker);
  // A secondary gun against flyers (the Attack Helicopter's chin gun).
  const raw =
    def.airDamagePercent !== undefined && isAirborne(target)
      ? Math.floor((full * def.airDamagePercent + 50) / 100)
      : full;
  const weapon = def.weapon;
  if (raw <= 0 || weapon === null) return 0;
  const percent = DAMAGE_PERCENT[weapon][DEFINITIONS[target.kind].armor];
  return Math.max(1, Math.floor((raw * percent + 50) / 100));
}
