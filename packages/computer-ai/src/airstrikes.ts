import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { AIRSTRIKE_COST, AIRSTRIKE_DAMAGE, DEFINITIONS } from "@bac/content";
import { airstrikeAvailability, occupiesTile, tileOf } from "@bac/simulation";

/** Minimum tactical value a 3-tile strike strip must hit to justify 150 credits. */
const MIN_STRIKE_SCORE = 230;

function targetStrikeValue(entity: Entity): number {
  const effectiveHp = entity.health + entity.shield;
  const lethalBonus = effectiveHp <= AIRSTRIKE_DAMAGE ? 45 : 0;
  const movingPenalty =
    entity.order.type === "move" || entity.order.type === "attack-move"
      ? 0.75
      : 1;

  let base = 85;
  switch (entity.kind) {
    case "artillery":
      base = 220;
      break;
    case "sniper-tower":
      base = 160;
      break;
    case "turret":
      base = 140;
      break;
    case "medic":
      base = 140;
      break;
    case "tank":
      base = 135;
      break;
    case "harvester":
      base = 130;
      break;
    case "shielded-sentinel":
      base = 110;
      break;
    case "soldier":
      base = 95;
      break;
    default:
      base = 80;
  }
  return Math.round((base + lethalBonus) * movingPenalty);
}

/**
 * Picks the highest-value legal 3-tile horizontal airstrike center using only
 * visible entities in `state`. Never targets the enemy HQ alone (HQ is immune)
 * and avoids strips containing friendly units or buildings.
 */
export function chooseAirstrikeTarget(
  state: Readonly<GameState>,
  playerId: PlayerId,
): { tileX: number; tileY: number; score: number } | undefined {
  const enemies = state.entities.filter(
    (e) => e.owner !== playerId && e.health > 0 && e.kind !== "headquarters",
  );
  if (enemies.length === 0) return undefined;

  const friendlies = state.entities.filter(
    (e) => e.owner === playerId && e.health > 0,
  );
  const { width, height } = state.map;

  const checked = new Set<number>();
  let best: { tileX: number; tileY: number; score: number } | undefined;

  for (const anchor of enemies) {
    const { tileX, tileY } = tileOf(anchor);
    if (tileX < 0 || tileX >= width || tileY < 0 || tileY >= height) continue;
    const key = tileY * width + tileX;
    if (checked.has(key)) continue;
    checked.add(key);

    const xs = [tileX - 1, tileX, tileX + 1].filter((x) => x >= 0 && x < width);

    // Avoid friendly fire on our own units or buildings in the 3-tile drop zone.
    const hitsFriendly = friendlies.some((f) =>
      xs.some((x) => occupiesTile(f, x, tileY)),
    );
    if (hitsFriendly) continue;

    let score = 0;
    let hits = 0;
    for (const enemy of enemies) {
      // Quick Y bounding check before tile occupancy check.
      if (Math.abs(enemy.y - (tileY * TILE + TILE / 2)) > 2 * TILE) continue;
      if (xs.some((x) => occupiesTile(enemy, x, tileY))) {
        score += targetStrikeValue(enemy);
        hits++;
      }
    }

    if (hits === 0 || score < MIN_STRIKE_SCORE) continue;
    if (
      !best ||
      score > best.score ||
      (score === best.score &&
        (tileY < best.tileY || (tileY === best.tileY && tileX < best.tileX)))
    ) {
      best = { tileX, tileY, score };
    }
  }

  return best;
}

/**
 * Plans a legal headquarters airstrike from surplus credits when an enemy
 * cluster, defensive tower line, or mining Harvesters offer high value.
 */
export function planAirstrike(
  state: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  creditsAvailable: number,
): { command?: GameCommand; creditsLeft: number } {
  if (creditsAvailable < AIRSTRIKE_COST)
    return { creditsLeft: creditsAvailable };
  if (!airstrikeAvailability(state as GameState, playerId, hq.id).ok)
    return { creditsLeft: creditsAvailable };

  const target = chooseAirstrikeTarget(state, playerId);
  if (!target) return { creditsLeft: creditsAvailable };

  // Keep enough credits for at least one basic Sentinel if HQ isn't full.
  if (
    hq.queue.length === 0 &&
    creditsAvailable < AIRSTRIKE_COST + DEFINITIONS.soldier.cost
  ) {
    return { creditsLeft: creditsAvailable };
  }

  return {
    command: {
      playerId,
      tick: state.tick,
      type: "airstrike",
      headquartersId: hq.id,
      tileX: target.tileX,
      tileY: target.tileY,
    },
    creditsLeft: creditsAvailable - AIRSTRIKE_COST,
  };
}
