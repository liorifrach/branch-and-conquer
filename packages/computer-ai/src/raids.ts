import type { Entity, GameCommand, GameState, PlayerId } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "@bac/simulation";
import {
  DEFENSE_RADIUS,
  FIELD_RAIDER_DISTANCE,
  HARVESTER_GUARD_RADIUS,
  type DifficultyProfile,
} from "./profiles";

export interface RaidTargetChoice {
  target: Entity;
  raidingHarvesters: boolean;
  /** Number of enemy combat units or defensive towers near `target`. */
  guardCount: number;
  enemyHarvesters: Entity[];
}

/** Whether a combat unit is waiting near its home headquarters (idle or rallying). */
export function isHomeReady(entity: Entity, hq: Entity): boolean {
  if (distance(entity, hq) >= DEFENSE_RADIUS) return false;
  if (entity.order.type === "idle") return true;
  return (
    entity.order.type === "attack-move" &&
    distance(entity.order.destination, hq) < DEFENSE_RADIUS
  );
}

/** Finds an enemy threatening the AI's headquarters or any of its Harvesters. */
export function findHomeThreat(
  state: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  harvesters: readonly Entity[],
): Entity | undefined {
  const enemies = state.entities.filter(
    (e) => e.owner !== playerId && e.health > 0,
  );
  const hqThreat = enemies
    .filter((e) => distance(e, hq) < DEFENSE_RADIUS)
    .sort((a, b) => distance(a, hq) - distance(b, hq) || a.id - b.id)[0];
  if (hqThreat) return hqThreat;

  for (const harvester of harvesters) {
    const raider = enemies
      .filter(
        (e) =>
          DEFINITIONS[e.kind].damage > 0 &&
          distance(e, harvester) < HARVESTER_GUARD_RADIUS,
      )
      .sort(
        (a, b) =>
          distance(a, harvester) - distance(b, harvester) || a.id - b.id,
      )[0];
    if (raider) return raider;
  }
  return undefined;
}

/**
 * Picks the raid target from visible entities in `state`:
 * - When the enemy has more than one visible Harvester, prefers the least guarded
 *   Harvester (fewest nearby combat units or defensive towers), then closest to HQ.
 * - When the enemy has one or zero visible Harvesters, targets the enemy HQ.
 */
export function chooseRaidTarget(
  state: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  enemy: Entity,
): RaidTargetChoice {
  const enemyHarvesters = state.entities.filter(
    (e) => e.owner !== playerId && e.kind === "harvester" && e.health > 0,
  );
  if (enemyHarvesters.length <= 1) {
    return {
      target: enemy,
      raidingHarvesters: false,
      guardCount: 0,
      enemyHarvesters,
    };
  }
  const enemyDefenders = state.entities.filter(
    (e) =>
      e.owner !== playerId &&
      e.health > 0 &&
      (DEFINITIONS[e.kind].behavior === "combat" ||
        e.kind === "turret" ||
        e.kind === "sniper-tower"),
  );
  const guardsNear = (harvester: Entity): number =>
    enemyDefenders.filter(
      (d) => distance(d, harvester) <= HARVESTER_GUARD_RADIUS,
    ).length;

  enemyHarvesters.sort(
    (a, b) =>
      guardsNear(a) - guardsNear(b) ||
      distance(a, hq) - distance(b, hq) ||
      a.id - b.id,
  );
  const target = enemyHarvesters[0]!;
  return {
    target,
    raidingHarvesters: true,
    guardCount: guardsNear(target),
    enemyHarvesters,
  };
}

function raidCommand(
  base: { playerId: PlayerId; tick: number },
  entityIds: number[],
  choice: RaidTargetChoice,
): GameCommand {
  // Surgically focus-fire an exposed Harvester; use attack-move against guarded
  // Harvesters or the enemy HQ so raiders fight back against defenders en route.
  if (choice.raidingHarvesters && choice.guardCount === 0) {
    return {
      ...base,
      type: "attack",
      entityIds,
      targetId: choice.target.id,
    };
  }
  return {
    ...base,
    type: "attack-move",
    entityIds,
    destination: { x: choice.target.x, y: choice.target.y },
  };
}

/** Plans Hard-mode home/Harvester defense, surgical raids, and cohesive combined-arms pushes. */
export function planHardCombatOrders(
  state: Readonly<GameState>,
  base: { playerId: PlayerId; tick: number },
  hq: Entity,
  enemy: Entity,
  fighters: readonly Entity[],
  threat: Entity | undefined,
  attack: boolean,
  profile: DifficultyProfile,
): GameCommand[] {
  const result: GameCommand[] = [];
  const choice = chooseRaidTarget(state, base.playerId, hq, enemy);
  const { raidingHarvesters, enemyHarvesters } = choice;

  const idleHome = fighters.filter((e) => isHomeReady(e, hq));
  const idleField = fighters.filter(
    (e) => e.order.type === "idle" && distance(e, hq) >= FIELD_RAIDER_DISTANCE,
  );
  const retargetedRaiders = fighters.filter((e) => {
    if (e.order.type !== "attack") return false;
    const targetId = e.order.targetId;
    return raidingHarvesters
      ? targetId === enemy.id
      : enemyHarvesters.some((h) => h.id === targetId);
  });

  if (threat && idleHome.length) {
    const defenders = idleHome.filter(
      (u) =>
        u.order.type === "idle" ||
        (u.order.type === "attack-move" &&
          distance(u.order.destination, threat) > 1500),
    );
    if (defenders.length) {
      result.push({
        ...base,
        type: "attack-move",
        entityIds: defenders.map((e) => e.id),
        destination: { x: threat.x, y: threat.y },
      });
    }
    const fieldRaiders = [...idleField, ...retargetedRaiders];
    if (fieldRaiders.length) {
      result.push(
        raidCommand(
          base,
          fieldRaiders.map((e) => e.id),
          choice,
        ),
      );
    }
    return result;
  }

  // Launch a dedicated 6-unit raid when the enemy leaves a Harvester unguarded
  // or stays on a single Harvester. Against a guarded crystal line, hold forces
  // together for the full combined-arms push instead of feeding small squads.
  const shouldLaunchRaid = !raidingHarvesters || choice.guardCount === 0;
  const newSquad =
    !threat && shouldLaunchRaid && idleHome.length >= profile.raidSquadSize
      ? idleHome.slice(0, profile.raidSquadSize)
      : [];
  const raiders = [...newSquad, ...idleField, ...retargetedRaiders];
  if (raiders.length) {
    result.push(
      raidCommand(
        base,
        raiders.map((e) => e.id),
        choice,
      ),
    );
  }

  if (attack) {
    const raiderIds = new Set(raiders.map((e) => e.id));
    const baseAttackers = fighters.filter((e) => {
      if (raiderIds.has(e.id)) return false;
      const order = e.order;
      if (
        raidingHarvesters &&
        order.type === "attack" &&
        enemyHarvesters.some((h) => h.id === order.targetId)
      )
        return false;
      return true;
    });
    if (baseAttackers.length >= profile.minAttackForce) {
      result.push({
        ...base,
        type: "attack-move",
        entityIds: baseAttackers.map((e) => e.id),
        destination: { x: enemy.x, y: enemy.y },
      });
    }
  }

  return result;
}
