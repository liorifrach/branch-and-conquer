import { TICKS_PER_SECOND, TILE } from "@bac/shared";

/**
 * Base Blast: a once-per-match emergency blast around a player's
 * headquarters. First balance guess, to be tuned by playtesting (#219).
 */
/** Radius of the danger zone around the headquarters, in world units. */
export const BASE_BLAST_RADIUS = 4 * TILE;
/** The charge is visible to both players before it detonates. */
export const BASE_BLAST_CHARGE_TICKS = 3 * TICKS_PER_SECOND;
/** Damage to every unit inside the zone, of both players. */
export const BASE_BLAST_DAMAGE = 200;
/** The headquarters loses this share of its current health to start it. */
export const BASE_BLAST_HEALTH_SHARE = 0.25;
