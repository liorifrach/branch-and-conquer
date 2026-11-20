import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { distance, isAirborne, other } from "@bac/simulation";

/**
 * How the computer opponent builds and flies Attack Helicopters (#328 phase
 * 2). Like the rest of the opponent it decides only from what it observes and
 * acts only through ordinary commands.
 */

/** Below this share of its health a helicopter breaks off and flies home. */
export const RETREAT_PERCENT = 40;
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

export function isDamaged(helicopter: Entity): boolean {
  return helicopter.health * 100 < helicopter.maxHealth * RETREAT_PERCENT;
}

/**
 * Orders for its helicopters, and the ones they keep busy (they are left out
 * of the next assault so it does not overwrite them):
 * - a damaged helicopter flies back to the rally point and stays there as a
 *   defender (it is not sent on raids or assaults again);
 * - while its base is not threatened, idle healthy helicopters raid the
 *   enemy Harvester nearest to them that it can see.
 * Helicopters already attacking something keep their order.
 */
export function helicopterCommands(
  seen: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  helicopters: readonly Entity[],
  threatened: boolean,
  tick: number,
): { commands: GameCommand[]; busy: Entity[] } {
  const commands: GameCommand[] = [];
  const base = { playerId, tick };
  const damaged = helicopters.filter(isDamaged);
  const returning = damaged.filter(
    (h) =>
      distance(h, hq.rally) > 2 * TILE &&
      !(
        h.order.type === "move" &&
        distance(h.order.destination, hq.rally) <= TILE
      ),
  );
  if (returning.length)
    commands.push({
      ...base,
      type: "move",
      entityIds: returning.map((h) => h.id),
      destination: { x: hq.rally.x, y: hq.rally.y },
    });
  const healthy = helicopters.filter((h) => !isDamaged(h));
  const raiding = healthy.filter((h) => h.order.type === "attack");
  const targets = seen.entities.filter(
    (e) => e.owner === other(playerId) && e.kind === "harvester",
  );
  const idle = healthy.filter((h) => h.order.type === "idle");
  if (
    !threatened &&
    tick % RAID_INTERVAL === 0 &&
    idle.length &&
    targets.length
  ) {
    const lead = idle[0]!;
    const target = [...targets].sort(
      (a, b) => distance(a, lead) - distance(b, lead) || a.id - b.id,
    )[0]!;
    commands.push({
      ...base,
      type: "attack",
      entityIds: idle.map((h) => h.id),
      targetId: target.id,
    });
    raiding.push(...idle);
  }
  return { commands, busy: [...damaged, ...raiding] };
}
