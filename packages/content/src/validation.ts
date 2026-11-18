import { TILE, type EntityKind, type UnitDefinition } from "@bac/shared";

/** The farthest a point can be from the centre of the tile it stands on. */
const HALF_TILE_DIAGONAL = Math.ceil((TILE * Math.SQRT2) / 2);

export function validateDefinitions(
  definitions: Record<EntityKind, UnitDefinition>,
): void {
  // A target is observed when the tile it stands on is explored, and a
  // weapon reaches a target's edge. A unit can stand anywhere on its tile, up
  // to half a tile's diagonal from the tile's centre, so sight of at least
  // range + the largest unit radius + that half diagonal always covers it.
  const largestUnit = Math.max(
    0,
    ...Object.values(definitions)
      .filter((d) => d.category === "unit")
      .map((d) => d.radius),
  );
  for (const [kind, definition] of Object.entries(definitions)) {
    for (const key of [
      "health",
      "cost",
      "buildTicks",
      "speed",
      "radius",
      "damage",
      "range",
      "cooldown",
      "vision",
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
    if (
      definition.category === "unit" &&
      (definition.speed <= 0 || definition.buildTicks <= 0)
    )
      throw new Error(`Invalid ${kind} movement/production`);
    if (
      definition.behavior === "defense" &&
      (definition.category !== "building" ||
        definition.damage <= 0 ||
        definition.buildTicks <= 0)
    )
      throw new Error(`Invalid ${kind} defense`);
    if (
      definition.damage > 0 &&
      (definition.cooldown < 1 || definition.range < 1)
    )
      throw new Error(`Invalid ${kind} weapon`);
    if (definition.vision < 1)
      throw new Error(`Invalid ${kind}.vision: expected a positive sight`);
    const sight = definition.range + largestUnit + HALF_TILE_DIAGONAL;
    if (
      definition.needsSpotter !== undefined &&
      (typeof definition.needsSpotter !== "boolean" || definition.damage <= 0)
    )
      throw new Error(`Invalid ${kind}.needsSpotter`);
    if (
      definition.minRange !== undefined &&
      (!Number.isSafeInteger(definition.minRange) ||
        definition.minRange < 0 ||
        definition.minRange >= definition.range)
    )
      throw new Error(`Invalid ${kind}.minRange`);
    if (
      definition.damage > 0 &&
      !definition.needsSpotter &&
      definition.vision < sight
    )
      throw new Error(
        `Invalid ${kind}.vision: must see any unit its weapon can reach`,
      );
  }
}
