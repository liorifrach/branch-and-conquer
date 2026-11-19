import type { BuildingKind, ConstructibleKind, EntityKind } from "@bac/shared";
import { DEFINITIONS } from "./units";

/** Buildings may be placed within this many tiles of their owner's headquarters. */
export const BUILD_RADIUS_TILES = 8;
/** Ticks a player must wait between building placements (20 s). */
export const BUILD_COOLDOWN_TICKS = 400;
/** Ticks over which a repair restores health (10 s). */
export const REPAIR_TICKS = 200;
/** Ticks before the same building can be repaired again (30 s). */
export const REPAIR_COOLDOWN_TICKS = 600;
/** A full repair from zero costs this fraction of the building's price. */
export const REPAIR_COST_RATIO = 0.5;

/** Credits to restore `missing` health to a building of `kind`. */
export function repairCost(kind: EntityKind, missing: number): number {
  const def = DEFINITIONS[kind];
  return Math.ceil((def.cost * REPAIR_COST_RATIO * missing) / def.health);
}

/** Placements may not touch the headquarters footprint or its exit ring. */
export const HEADQUARTERS_CLEARANCE_TILES = 2;

/**
 * Half-size of each building's square footprint in tiles: 1 blocks 3×3
 * tiles around the building's tile, 0 blocks only its own tile.
 */
export const FOOTPRINT: Record<BuildingKind, number> = {
  headquarters: 1,
  turret: 0,
  "sniper-tower": 0,
  "storm-beacon": 1,
};

/** Most of a building kind one player may own at once, including sites. */
export const BUILD_LIMIT: Partial<Record<BuildingKind, number>> = {
  "storm-beacon": 1,
};

export function isBuildingKind(kind: EntityKind): kind is BuildingKind {
  return DEFINITIONS[kind].category === "building";
}

export const CONSTRUCTIBLE_KINDS = (
  Object.keys(DEFINITIONS) as EntityKind[]
).filter(
  (kind): kind is ConstructibleKind =>
    isBuildingKind(kind) && kind !== "headquarters",
);

export function isConstructibleKind(
  value: unknown,
): value is ConstructibleKind {
  return (
    typeof value === "string" &&
    CONSTRUCTIBLE_KINDS.includes(value as ConstructibleKind)
  );
}
