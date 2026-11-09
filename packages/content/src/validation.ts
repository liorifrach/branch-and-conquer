import type { EntityKind, UnitDefinition } from "@bac/shared";

export function validateDefinitions(
  definitions: Record<EntityKind, UnitDefinition>,
): void {
  for (const [kind, definition] of Object.entries(definitions)) {
    for (const [key, value] of Object.entries(definition)) {
      if (key === "name") continue;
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
    if (!definition.name || definition.health <= 0 || definition.radius <= 0)
      throw new Error(`Invalid ${kind} definition`);
    if (
      kind !== "headquarters" &&
      (definition.speed <= 0 || definition.buildTicks <= 0)
    )
      throw new Error(`Invalid ${kind} movement/production`);
    if (
      definition.damage > 0 &&
      (definition.cooldown < 1 || definition.range < 1)
    )
      throw new Error(`Invalid ${kind} weapon`);
  }
}
