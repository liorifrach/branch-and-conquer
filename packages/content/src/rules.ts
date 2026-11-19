export const HARVEST_CAPACITY = 100;

export const HARVEST_AMOUNT = 10;

export const HARVEST_TICKS = 8;

export const POPULATION_LIMIT = 60;

export const QUEUE_LIMIT = 5;

export const MINE_COST = 50;
export const MINE_DAMAGE = 45;
export const MINE_LIMIT = 4;

/** Share of an entity's price returned when it is sold at full health and shield. */
export const SELL_REFUND_RATIO = 0.5;

/** Ticks a Bulldozer spends working beside a clearable obstacle to remove it. */
export const OBSTACLE_CLEAR_TICKS = 60;

/** Terrain types that a Bulldozer can clear into open ground (rocks = 1). */
export function isClearableTerrain(tile: number): boolean {
  return tile === 1;
}
