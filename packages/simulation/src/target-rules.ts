import type { CommandResult, Entity, EntityKind } from "@bac/shared";
import { DEFINITIONS, TARGET_RULES, targetClass } from "@bac/content";

/**
 * The single legal-target rule for weapons restricted by `TARGET_RULES`.
 * Command validation, combat and the browser's order feedback all ask these
 * functions, so they always agree. Kinds without a rule may target anything.
 */

/** Whether `attacker` picks `target` by itself (idle, attack-move, escort). */
export function autoTargetable(
  attacker: EntityKind,
  target: EntityKind,
): boolean {
  const rule = TARGET_RULES[attacker];
  return !rule || rule.automatic.includes(targetClass(target));
}

/** Whether an explicit attack order may send `attacker` at `target`, with a reason if not. */
export function orderTargetCheck(
  attacker: EntityKind,
  target: EntityKind,
): CommandResult {
  const rule = TARGET_RULES[attacker];
  if (!rule || rule.ordered.includes(targetClass(target))) return { ok: true };
  return { ok: false, reason: rule.reason };
}

/**
 * Damage of one shot from `attacker`. Every combat shot goes through this one
 * place, so later rules such as armor types (#146) or researched weapon
 * upgrades (#227, #143) can be added here, taking the target into account.
 */
export function shotDamage(attacker: Entity): number {
  return DEFINITIONS[attacker.kind].damage;
}
