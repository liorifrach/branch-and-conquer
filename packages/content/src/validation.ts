import type { EntityKind, UnitDefinition } from "@bac/shared";
import { ARMOR_CLASSES, DAMAGE_PERCENT, WEAPON_CLASSES } from "./damage";

export function validateDefinitions(
  definitions: Record<EntityKind, UnitDefinition>,
  table: typeof DAMAGE_PERCENT = DAMAGE_PERCENT,
): void {
  validateDamageTable(table);
  for (const [kind, definition] of Object.entries(definitions)) {
    for (const key of [
      "health",
      "cost",
      "buildTicks",
      "radius",
      "shield",
    ] as const) {
      const value = definition[key];
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        !Number.isInteger(value)
      ) {
        throw new Error(
          `Invalid ${kind}.${key}: expected a nonnegative integer`,
        );
      }
    }
    if (
      !definition.name ||
      !definition.description ||
      definition.health <= 0 ||
      definition.radius <= 0 ||
      !["unit", "building"].includes(definition.category) ||
      !["combat", "harvest", "stationary", "defense"].includes(
        definition.behavior,
      )
    )
      throw new Error(`Invalid ${kind} definition`);
    const { movement, weapon } = definition;
    if (
      (definition.category === "unit" &&
        (!movement ||
          !positiveInteger(movement.speed) ||
          definition.buildTicks <= 0)) ||
      (definition.category === "building" && movement !== undefined)
    )
      throw new Error(`Invalid ${kind} movement/production`);
    if (
      definition.behavior === "defense" &&
      (definition.category !== "building" ||
        !weapon ||
        definition.buildTicks <= 0)
    )
      throw new Error(`Invalid ${kind} defense`);
    if (
      (definition.behavior === "combat" && !weapon) ||
      (weapon !== undefined &&
        (!weapon ||
          !(WEAPON_CLASSES as readonly unknown[]).includes(weapon.class) ||
          !positiveInteger(weapon.damage) ||
          !positiveInteger(weapon.cooldown) ||
          !positiveInteger(weapon.range)))
    )
      throw new Error(`Invalid ${kind} weapon`);
    if (!(ARMOR_CLASSES as readonly unknown[]).includes(definition.armor))
      throw new Error(`Invalid ${kind}.armor: expected a known armor class`);
  }
}

/** Every weapon and armor pair needs a positive integer percentage. */
function validateDamageTable(table: typeof DAMAGE_PERCENT): void {
  for (const weapon of WEAPON_CLASSES)
    for (const armor of ARMOR_CLASSES) {
      const percent: unknown = table[weapon]?.[armor];
      if (
        typeof percent !== "number" ||
        !Number.isSafeInteger(percent) ||
        percent <= 0
      )
        throw new Error(
          `Invalid damage percent for ${weapon} against ${armor}: expected a positive integer`,
        );
    }
}

function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}
