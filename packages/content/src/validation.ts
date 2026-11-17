import { TILE, type EntityKind, type UnitDefinition } from "@bac/shared";

/** The farthest a point can be from the centre of the tile it stands on. */
const HALF_TILE_DIAGONAL = Math.ceil((TILE * Math.SQRT2) / 2);

export function validateDefinitions(
  definitions: Record<EntityKind, UnitDefinition>,
): void {
  // A target is observed when a tile it stands on is explored, and a weapon
  // reaches a target's edge. Every weapon must reach the edge of the largest
  // unit. A unit can stand anywhere on a tile, up to half a tile's diagonal
  // from its centre, so a unit's sight covers that too; buildings stand on
  // tile centres (measured in fog-of-war.test.ts).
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
    const sight =
      definition.range +
      largestUnit +
      (definition.category === "unit" ? HALF_TILE_DIAGONAL : 0);
    if (definition.damage > 0 && definition.vision < sight)
      throw new Error(
        `Invalid ${kind}.vision: must see any unit its weapon can reach`,
      );
  }
}
