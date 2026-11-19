import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "@bac/simulation";
import {
  DEFENSE_RADIUS,
  FIELD_RAIDER_DISTANCE,
  HARVESTER_GUARD_RADIUS,
  type DifficultyProfile,
} from "./profiles";
import { planArtilleryOrders, type TurtleAssessment } from "./siege";

/** How far ahead of advancing Tanks faster Sentinels/Medics may range before regrouping. */
const TANK_PACE_LEAD = 4.5 * TILE;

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

/**
 * Keeps faster Sentinels and Medics synchronized with slower advancing Tanks
 * during a cross-map push so Tanks reach the enemy frontline first to soak
 * fire while Medics heal them and Sentinels fire from behind.
 */
function planTankPaceOrders(
  state: Readonly<GameState>,
  base: { playerId: PlayerId; tick: number },
  hq: Entity,
  enemy: Entity,
  fighters: readonly Entity[],
  skipIds: ReadonlySet<number>,
): GameCommand[] {
  const advancingTanks = fighters.filter(
    (e) =>
      e.kind === "tank" &&
      e.order.type === "attack-move" &&
      distance(e, hq) >= DEFENSE_RADIUS &&
      distance(e.order.destination, enemy) < 4 * TILE,
  );
  if (advancingTanks.length === 0) return [];

  const leadTank = advancingTanks.sort(
    (a, b) => distance(a, enemy) - distance(b, enemy) || a.id - b.id,
  )[0]!;
  const tankDistToEnemy = distance(leadTank, enemy);
  if (tankDistToEnemy < 6 * TILE) return [];

  const enemies = state.entities.filter(
    (e) => e.owner !== base.playerId && e.health > 0,
  );
  const tooFarAhead: number[] = [];
  const resumed: number[] = [];

  for (const unit of fighters) {
    if (skipIds.has(unit.id) || unit.kind === "tank") continue;
    if (unit.order.type !== "attack-move") continue;
    const nearEnemy = enemies.some(
      (e) =>
        distance(unit, e) <=
        DEFINITIONS[unit.kind].range + 2 * TILE + DEFINITIONS[e.kind].radius,
    );
    if (nearEnemy) continue;

    const unitDistToEnemy = distance(unit, enemy);
    const headingToEnemy = distance(unit.order.destination, enemy) < 4 * TILE;
    if (headingToEnemy && unitDistToEnemy + TANK_PACE_LEAD < tankDistToEnemy) {
      tooFarAhead.push(unit.id);
    } else if (
      !headingToEnemy &&
      distance(unit, hq) >= DEFENSE_RADIUS &&
      distance(unit, leadTank) <= 3 * TILE
    ) {
      resumed.push(unit.id);
    }
  }

  const commands: GameCommand[] = [];
  if (tooFarAhead.length) {
    commands.push({
      ...base,
      type: "attack-move",
      entityIds: tooFarAhead,
      destination: { x: leadTank.x, y: leadTank.y },
    });
  }
  if (resumed.length) {
    commands.push({
      ...base,
      type: "attack-move",
      entityIds: resumed,
      destination: { x: enemy.x, y: enemy.y },
    });
  }
  return commands;
}

/**
 * Plans Hard-mode home/Harvester defense, surgical raids, Artillery bombardment,
 * and anti-turtle siege pushes (holding forces rather than feeding small waves
 * into enemy Turrets + Medics).
 */
export function planHardCombatOrders(
  state: Readonly<GameState>,
  base: { playerId: PlayerId; tick: number },
  hq: Entity,
  enemy: Entity,
  fighters: readonly Entity[],
  threat: Entity | undefined,
  attackTick: boolean,
  profile: DifficultyProfile,
  turtle?: TurtleAssessment,
): GameCommand[] {
  const result: GameCommand[] = [];
  const artilleryUnits = fighters.filter((e) => e.kind === "artillery");
  const mobileFighters = fighters.filter((e) => e.kind !== "artillery");

  // Keep Artillery safely at home bombarding enemy towers, Medics, Tanks, and HQ.
  if (artilleryUnits.length > 0) {
    result.push(...planArtilleryOrders(state, base, hq, artilleryUnits));
  }

  const skipSyncIds = new Set<number>();
  const choice = chooseRaidTarget(state, base.playerId, hq, enemy);
  const { raidingHarvesters, enemyHarvesters } = choice;

  const idleHome = mobileFighters.filter((e) => isHomeReady(e, hq));
  const idleField = mobileFighters.filter(
    (e) => e.order.type === "idle" && distance(e, hq) >= FIELD_RAIDER_DISTANCE,
  );
  const retargetedRaiders = mobileFighters.filter((e) => {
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
    for (const unit of idleHome) skipSyncIds.add(unit.id);
    const fieldRaiders = [...idleField, ...retargetedRaiders];
    if (fieldRaiders.length) {
      result.push(
        raidCommand(
          base,
          fieldRaiders.map((e) => e.id),
          choice,
        ),
      );
      for (const unit of fieldRaiders) skipSyncIds.add(unit.id);
    }
  } else {
    const antiTurtle = Boolean(
      profile.useAntiTurtleSiege && turtle?.enemyTurtling,
    );
    // Surgical 6-unit raids fire on unguarded Harvesters, or on a 1-Harvester
    // opponent that is NOT fortified behind defensive towers.
    const shouldLaunchRaid =
      (raidingHarvesters && choice.guardCount === 0) ||
      (!raidingHarvesters && !antiTurtle);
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
      for (const unit of raiders) skipSyncIds.add(unit.id);
    }

    if (attackTick) {
      const baseAttackers = mobileFighters.filter((e) => {
        if (skipSyncIds.has(e.id)) return false;
        const order = e.order;
        if (
          raidingHarvesters &&
          order.type === "attack" &&
          enemyHarvesters.some((h) => h.id === order.targetId)
        ) {
          skipSyncIds.add(e.id);
          return false;
        }
        return true;
      });

      // Against a turtling opponent behind defensive towers, do not feed small
      // waves into their Turrets + Medics: hold forces to guard Artillery and
      // only commit when Red has a decisive Tank-heavy siege advantage.
      let requiredForce = profile.minAttackForce;
      if (antiTurtle && turtle) {
        const breachNeed = Math.max(
          14,
          turtle.enemyHomeDefenders + turtle.enemyTowers * 3,
        );
        requiredForce = artilleryUnits.length > 0 ? breachNeed + 4 : breachNeed;
      }

      if (baseAttackers.length >= requiredForce) {
        result.push({
          ...base,
          type: "attack-move",
          entityIds: baseAttackers.map((e) => e.id),
          destination: { x: enemy.x, y: enemy.y },
        });
        for (const unit of baseAttackers) skipSyncIds.add(unit.id);
      }
    }
  }

  if (profile.syncTankAdvance) {
    result.push(
      ...planTankPaceOrders(
        state,
        base,
        hq,
        enemy,
        mobileFighters,
        skipSyncIds,
      ),
    );
  }

  return result;
}
