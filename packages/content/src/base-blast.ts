import { TICKS_PER_SECOND, TILE } from "@bac/shared";

/**
 * Base Blast: a once-per-match emergency blast around a player's
 * headquarters. First balance guess, to be tuned by playtesting (#219).
 */
/**
 * Radius of the danger zone around the headquarters, in world units. A unit
 * fires on the headquarters from its range plus the headquarters' radius
 * (1350) from its center: 4350 for a Sentinel, 4850 for a Tank and 5350 for
 * a Medic, so every besieger except Artillery is inside nine tiles. It was
 * 6.5 tiles (8 of 15 Sentinels destroyed in a staged siege, the rest got
 * away) and was raised after a playtest to nine: from 7 tiles up every
 * Sentinel of that siege is destroyed, so this is an army wipe on purpose,
 * and a Tank has to start more than 7 tiles out to leave the zone in time.
 * Own units inside the zone are hit too.
 */
export const BASE_BLAST_RADIUS = 9 * TILE;
/**
 * The charge is visible to both players before it detonates, long enough
 * for a Tank (55 per tick) next to the headquarters to leave the zone.
 */
export const BASE_BLAST_CHARGE_TICKS = 4 * TICKS_PER_SECOND;
/** Damage to every unit inside the zone, of both players. */
export const BASE_BLAST_DAMAGE = 200;
/** The headquarters loses this share of its current health to start it. */
export const BASE_BLAST_HEALTH_SHARE = 0.25;
