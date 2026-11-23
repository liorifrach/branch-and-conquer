import {
  DEPOSIT_TIERS,
  TERRAIN_BRIDGE,
  TERRAIN_SPARSE_FOREST,
  TERRAIN_MUD,
  TERRAIN_OPEN,
  type DepositTier,
  type ResourceDeposit,
} from "@bac/shared";

export const HARVEST_CAPACITY = 100;

export const HARVEST_AMOUNT = 10;

export const HARVEST_TICKS = 8;

/**
 * Credit yield percentage per crystal for each explicit deposit tier (#300).
 * Standard pays 1 credit/crystal (100/150/300 loads); Rich pays 1.5 credits/crystal
 * (15 credits per 10-crystal pickup, 150 per Harvester load, 450 per Heavy Harvester load).
 */
export const DEPOSIT_YIELD_PERCENT: Readonly<Record<DepositTier, number>> = {
  standard: 100,
  rich: 150,
};

export function isDepositTier(value: unknown): value is DepositTier {
  return (
    typeof value === "string" &&
    (DEPOSIT_TIERS as readonly string[]).includes(value)
  );
}

/** Explicit tier of a deposit, defaulting omitted legacy values to `"standard"`. */
export function depositTierOf(
  deposit: Pick<ResourceDeposit, "tier">,
): DepositTier {
  return deposit.tier ?? "standard";
}

/** Exact integer credit value earned for mining `amount` crystals from `tier`. */
export function crystalCreditValue(
  amount: number,
  tier: DepositTier = "standard",
): number {
  if (amount <= 0) return 0;
  return Math.floor((amount * DEPOSIT_YIELD_PERCENT[tier] + 50) / 100);
}

export const POPULATION_LIMIT = 60;

export const QUEUE_LIMIT = 5;

export const MINE_COST = 50;
export const MINE_DAMAGE = 45;
export const MINE_LIMIT = 4;

export const TRENCH_COST = 60;
export const TRENCH_LIMIT = 8;
/** Maximum tile distance from the digging Sentinel to the trench tile. */
export const TRENCH_RANGE_TILES = 2;
/** Percentage of incoming shot damage taken by infantry inside a friendly trench (35% reduction). */
export const TRENCH_COVER_PERCENT = 65;

/** Share of an entity's base (definition) price returned when it is sold at full health and shield. */
export const SELL_REFUND_RATIO = 0.5;

/** Harvest units (alive plus queued) an owner may hold before the price rises. */
export const BASE_PRICE_HARVESTERS = 2;

/** Credits added to a harvest unit's price for each one beyond the base count. */
export const HARVESTER_PRICE_STEP = 100;

/** Movement speed percentage for ground units moving through forest tiles. */
export const FOREST_SPEED_PERCENT = 70;
/** Movement speed percentage for ground units moving through mud tiles. */
export const MUD_SPEED_PERCENT = 55;

/** True for terrain tiles ground units can walk across (open, forest, mud). */
export function terrainPassable(tile: number): boolean {
  return (
    tile === TERRAIN_OPEN ||
    tile === TERRAIN_BRIDGE ||
    tile === TERRAIN_SPARSE_FOREST ||
    tile === TERRAIN_MUD
  );
}

/** Deterministic movement speed multiplier (percentage) for a terrain tile. */
export function terrainSpeedPercent(tile: number): number {
  if (tile === TERRAIN_SPARSE_FOREST) return FOREST_SPEED_PERCENT;
  if (tile === TERRAIN_MUD) return MUD_SPEED_PERCENT;
  return 100;
}

/** Short HUD label for slowing terrain, or null on open ground. */
export function terrainLabel(tile: number): string | null {
  if (tile === TERRAIN_SPARSE_FOREST) return "In sparse forest (−30% speed)";
  if (tile === TERRAIN_MUD) return "In mud (−45% speed)";
  return null;
}

/** Ticks a Bulldozer spends working beside a clearable obstacle to remove it. */
export const OBSTACLE_CLEAR_TICKS = 60;

/** Terrain types that a Bulldozer can clear into open ground (rocks = 1). */
export function isClearableTerrain(tile: number): boolean {
  return tile === 1;
}
