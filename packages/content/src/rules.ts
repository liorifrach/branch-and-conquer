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

/**
 * Camouflage (#321). A Sentinel standing idle next to a forest tile gathers
 * one camouflage for its side every CAMOUFLAGE_GATHER_TICKS, up to
 * CAMOUFLAGE_STOCK_LIMIT. Spending one hides up to CAMOUFLAGE_UNITS_PER_USE
 * selected Sentinels from the enemy for CAMOUFLAGE_TICKS, unless firing,
 * taking damage or an enemy unit within CAMOUFLAGE_REVEAL_DISTANCE reveals
 * them first. Starting values, to be tuned by playtesting.
 */
export const CAMOUFLAGE_GATHER_TICKS = 200;
export const CAMOUFLAGE_STOCK_LIMIT = 5;
export const CAMOUFLAGE_TICKS = 100;
export const CAMOUFLAGE_UNITS_PER_USE = 3;
export const CAMOUFLAGE_REVEAL_DISTANCE = 1000;
