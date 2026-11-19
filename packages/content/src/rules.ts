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
 * How long a combat unit remembers the enemy that last shot it. While the
 * memory lasts, an idle or attack-moving unit with no enemy in its own range
 * closes in on that attacker. Longer than the slowest weapon's reload
 * (Artillery, 160 ticks), so a unit keeps answering a repeating attacker
 * but stops chasing one that has stopped firing at it.
 */
export const RETALIATION_TICKS = 200;
