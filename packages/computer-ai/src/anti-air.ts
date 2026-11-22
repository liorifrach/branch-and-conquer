import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { canTarget, distance, isAirborne } from "@bac/simulation";
import { DEFENSE_RADIUS, HARVESTER_GUARD_RADIUS } from "./profiles";

const AIR_INTERCEPT_RADIUS = 12 * TILE;

/** Observed living enemy airborne units in `seen` (strictly fog-of-war legal). */
export function observedAirThreats(
  seen: Readonly<GameState>,
  playerId: PlayerId,
): Entity[] {
  return seen.entities
    .filter(
      (entity) =>
        entity.owner !== playerId && entity.health > 0 && isAirborne(entity),
    )
    .sort((a, b) => a.id - b.id);
}

/**
 * Target number of Flak Trucks to maintain when enemy air units have been
 * observed. Zero when no enemy flyers are observed so ground-only matches
 * keep their standard army composition.
 */
export function desiredFlakCount(
  fightersCount: number,
  observedAirCount: number,
): number {
  if (observedAirCount <= 0) return 0;
  const maxShare = Math.max(2, Math.floor((fightersCount + 2) / 2));
  return Math.min(4, Math.max(2, observedAirCount * 2), maxShare);
}

/** Nearest observed enemy air unit threatening HQ or any friendly Harvester. */
export function homeAirThreat(
  hq: Entity,
  harvesters: readonly Entity[],
  airThreats: readonly Entity[],
): Entity | undefined {
  const hqAir = airThreats
    .filter((enemy) => distance(enemy, hq) <= DEFENSE_RADIUS)
    .sort((a, b) => distance(a, hq) - distance(b, hq) || a.id - b.id)[0];
  if (hqAir) return hqAir;

  for (const harvester of harvesters) {
    const raider = airThreats
      .filter((enemy) => distance(enemy, harvester) <= HARVESTER_GUARD_RADIUS)
      .sort(
        (a, b) =>
          distance(a, harvester) - distance(b, harvester) || a.id - b.id,
      )[0];
    if (raider) return raider;
  }
  return undefined;
}

/**
 * Scrambles nearby air-capable fighters (e.g. Flak Trucks) to legally engage
 * an observed enemy air threat near the base or Harvesters. Never orders
 * ground-only units to chase a flyer they cannot shoot.
 */
export function planAirDefense(
  airThreat: Entity,
  fighters: readonly Entity[],
  playerId: PlayerId,
  tick: number,
): { guards: Entity[]; commands: GameCommand[] } {
  const guards = fighters
    .filter(
      (unit) =>
        canTarget(unit, airThreat) &&
        distance(unit, airThreat) <= AIR_INTERCEPT_RADIUS,
    )
    .sort(
      (a, b) => distance(a, airThreat) - distance(b, airThreat) || a.id - b.id,
    )
    .slice(0, 3);
  const needsOrder = guards.filter(
    (unit) =>
      unit.order.type !== "attack" || unit.order.targetId !== airThreat.id,
  );
  const commands: GameCommand[] = needsOrder.length
    ? [
        {
          type: "attack",
          playerId,
          tick,
          entityIds: needsOrder.map((unit) => unit.id),
          targetId: airThreat.id,
        },
      ]
    : [];
  return { guards, commands };
}
