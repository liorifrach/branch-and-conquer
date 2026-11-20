import {
  type Entity,
  type GameCommand,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { canTarget, distance, isAirborne, other } from "@bac/simulation";

/**
 * How the computer opponent builds and flies Attack Helicopters (#328 phase
 * 2). Like the rest of the opponent it decides only from what it observes and
 * acts only through ordinary commands.
 */

/** Fighters it needs before it builds a helicopter on its own initiative. */
const FIRST_HELICOPTER_FIGHTERS = 6;
/**
 * No helicopter of its own before this tick (3 minutes), so an early raid
 * cannot wreck an economy that cannot yet afford a Tank. Seeing the player's
 * flyers lifts the wait.
 */
export const FIRST_HELICOPTER_TICK = 3600;
/** Then about one fighter in this many is a helicopter. */
const HELICOPTER_SHARE = 6;
/** Raids are planned this often, so orders are not reissued every check. */
const RAID_INTERVAL = 100;

/** The enemy flyers it has seen. */
export function enemyFlyers(enemies: readonly Entity[]): Entity[] {
  return enemies.filter((enemy) => isAirborne(enemy));
}

/**
 * How many helicopters it wants. Once its army is large enough, about one
 * fighter in six; and as soon as it sees enemy flyers, at least as many
 * helicopters as it sees (up to a third of its fighters), so the player's air
 * power is answered in the air.
 */
export function desiredHelicopterCount(
  fighters: number,
  observedEnemies: readonly Entity[],
  tick: number,
): number {
  const standard =
    fighters >= FIRST_HELICOPTER_FIGHTERS && tick >= FIRST_HELICOPTER_TICK
      ? Math.floor(fighters / HELICOPTER_SHARE)
      : 0;
  const flyers = enemyFlyers(observedEnemies).length;
  if (flyers === 0 || fighters < 3) return standard;
  return Math.max(standard, Math.min(flyers, Math.ceil(fighters / 3)));
}

/**
 * The enemy flyers that can shoot a helicopter (other helicopters): what its
 * helicopters hunt first. A flyer that cannot hit the air, such as the
 * Anti-Tank Drone, is no threat to them and is left to the raid or assault.
 */
export function enemyAirThreats(
  seen: Readonly<GameState>,
  playerId: PlayerId,
): Entity[] {
  return seen.entities.filter(
    (e) =>
      e.owner === other(playerId) &&
      e.health > 0 &&
      isAirborne(e) &&
      canTarget(e, { kind: "aircraft" }),
  );
}

/**
 * Orders for its idle helicopters, and the ones that are busy (attacking
 * something), which the next assault leaves alone so it does not overwrite
 * them. A damaged helicopter keeps fighting like any other unit. Every
 * `RAID_INTERVAL` ticks its idle helicopters are sent, together:
 * - to hunt the enemy helicopter nearest to them that it can see, first;
 * - otherwise, while its base is not threatened, to raid the enemy
 *   Harvester nearest to them that it can see.
 * In a fight a helicopter also turns on any enemy helicopter within its
 * sight by itself (`prioritizesAirThreats`, a simulation rule for both sides).
 */
export function helicopterCommands(
  seen: Readonly<GameState>,
  playerId: PlayerId,
  helicopters: readonly Entity[],
  threatened: boolean,
  tick: number,
): { commands: GameCommand[]; busy: Entity[] } {
  const busy = helicopters.filter((h) => h.order.type === "attack");
  const idle = helicopters.filter((h) => h.order.type === "idle");
  if (tick % RAID_INTERVAL !== 0 || idle.length === 0)
    return { commands: [], busy };
  const lead = idle[0]!;
  const nearest = (targets: Entity[]) =>
    [...targets].sort(
      (a, b) => distance(a, lead) - distance(b, lead) || a.id - b.id,
    )[0];
  const target =
    nearest(enemyAirThreats(seen, playerId)) ??
    (threatened
      ? undefined
      : nearest(
          seen.entities.filter(
            (e) => e.owner === other(playerId) && e.kind === "harvester",
          ),
        ));
  if (!target) return { commands: [], busy };
  return {
    commands: [
      {
        playerId,
        tick,
        type: "attack",
        entityIds: idle.map((h) => h.id),
        targetId: target.id,
      },
    ],
    busy: [...busy, ...idle],
  };
}
