import {
  DEFAULT_DIFFICULTY,
  TILE,
  type GameCommand,
  type GameState,
  type OpponentStrategy,
  type PlayerId,
  type Point,
} from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import {
  distance,
  headquarters,
  isExplored,
  observe,
  other,
  walkable,
} from "@bac/simulation";
import { DEFENSE_RADIUS, DIFFICULTY_PROFILES } from "./profiles";
import { planHeadquartersProduction } from "./production";
import { findHomeThreat, planHardCombatOrders } from "./raids";
import { assessEnemyTurtle } from "./siege";
import { planBuildingRepairs, planTurretBuild } from "./turrets";

export { DIFFICULTIES, type Difficulty } from "@bac/shared";
export {
  DEFENSE_RADIUS,
  DIFFICULTY_PROFILES,
  FIELD_RAIDER_DISTANCE,
  FIGHTERS_PER_TANK,
  HARVESTER_GUARD_RADIUS,
  MAX_AI_ARTILLERY,
  MAX_AI_TURRETS,
  RAID_SQUAD_SIZE,
  type DifficultyProfile,
} from "./profiles";
export { chooseNextUnit, planHeadquartersProduction } from "./production";
export { chooseRaidTarget, findHomeThreat, isHomeReady } from "./raids";
export {
  assessEnemyTurtle,
  planArtilleryOrders,
  type TurtleAssessment,
} from "./siege";
export {
  chooseTurretSite,
  planBuildingRepairs,
  planTurretBuild,
} from "./turrets";

/**
 * The opposing start: the map is point-symmetric, so it mirrors this
 * player's headquarters. Like a human player, the opponent knows the map's
 * layout but not what stands on unexplored ground.
 */
function mirroredStart(state: Readonly<GameState>, hq: Point): Point {
  return {
    x: state.map.width * TILE - hq.x,
    y: state.map.height * TILE - hq.y,
  };
}

const STEPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/**
 * The unexplored tile the scout can reach in the fewest steps, if any:
 * a breadth-first search over walkable ground in a fixed direction order.
 * Ground the scout cannot walk to (an enclosed pocket) is never chosen, so
 * scouting ends once everything reachable has been seen.
 */
function nearestUnexplored(
  state: Readonly<GameState>,
  playerId: PlayerId,
  from: Point,
): Point | undefined {
  const { width, height } = state.map;
  const start = Math.floor(from.y / TILE) * width + Math.floor(from.x / TILE);
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let read = 0,
    write = 1;
  queue[0] = start;
  seen[start] = 1;
  while (read < write) {
    const current = queue[read++]!;
    const x = current % width,
      y = Math.floor(current / width);
    if (!isExplored(state, playerId, x, y))
      return { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 };
    for (const [dx, dy] of STEPS) {
      const nx = x + dx,
        ny = y + dy,
        next = ny * width + nx;
      if (!walkable(state, nx, ny) || seen[next]) continue;
      seen[next] = 1;
      queue[write++] = next;
    }
  }
  return undefined;
}

/**
 * Economy first, local defense, scouting, then increasingly frequent
 * attacks. No hidden income, and every difficulty decides solely from what
 * its own units have explored (`observe`), the same information the player has.
 */
export class SkirmishOpponent implements OpponentStrategy {
  commands(state: Readonly<GameState>, playerId: PlayerId = 1): GameCommand[] {
    const profile = DIFFICULTY_PROFILES[state.difficulty ?? DEFAULT_DIFFICULTY];
    if (
      state.outcome !== "playing" ||
      state.tick % profile.decisionInterval !== 0
    )
      return [];
    const seen = observe(state, playerId);
    const hq = headquarters(seen, playerId);
    if (!hq) return [];
    const enemyHq = headquarters(seen, other(playerId));
    const enemy: Point = enemyHq ?? mirroredStart(seen, hq);

    const result: GameCommand[] = [];
    const base = { playerId, tick: seen.tick };
    const units = seen.entities.filter((e) => e.owner === playerId);
    const harvesters = units.filter((e) => e.kind === "harvester");
    const fighters = units.filter(
      (e) => DEFINITIONS[e.kind].behavior === "combat",
    );
    const towers = units.filter(
      (e) => e.kind === "turret" || e.kind === "sniper-tower",
    );

    const threat = profile.defendHarvesters
      ? findHomeThreat(seen, playerId, hq, harvesters)
      : seen.entities.find(
          (e) => e.owner !== playerId && distance(e, hq) < DEFENSE_RADIUS,
        );
    const turtle = profile.useAntiTurtleSiege
      ? assessEnemyTurtle(seen, playerId, enemy)
      : undefined;

    const productionPlan = planHeadquartersProduction(
      seen,
      playerId,
      hq,
      harvesters,
      fighters,
      towers,
      seen.players[playerId].credits,
      profile,
      turtle,
      Boolean(threat),
    );
    result.push(...productionPlan.commands);
    let surplus = productionPlan.creditsLeft;

    if (profile.useRepairs) {
      const repairPlan = planBuildingRepairs(seen, playerId, towers, surplus);
      result.push(...repairPlan.commands);
      surplus = repairPlan.creditsLeft;
    }

    const turretPlan = planTurretBuild(
      seen,
      playerId,
      hq,
      enemy,
      harvesters,
      fighters,
      towers,
      profile,
      surplus,
      Boolean(threat),
    );
    if (turretPlan.command) result.push(turretPlan.command);

    const attackTick =
      seen.tick >= profile.firstAttackTick &&
      (seen.tick - profile.firstAttackTick) % profile.attackIntervalTicks === 0;

    let scoutBusy = false;
    if (profile.raidSquadSize > 0) {
      const combatPlan = planHardCombatOrders(
        seen,
        base,
        hq,
        enemy,
        enemyHq,
        fighters,
        threat,
        attackTick,
        profile,
        turtle,
      );
      result.push(...combatPlan.commands);
      const scout = fighters.find((e) => e.kind === "soldier");
      scoutBusy = Boolean(scout && combatPlan.orderedIds.has(scout.id));
    } else {
      const attack = attackTick && fighters.length >= profile.minAttackForce;
      const idle = fighters.filter((e) => e.order.type === "idle");
      if (threat && idle.length) {
        result.push({
          ...base,
          type: "attack",
          entityIds: idle.map((e) => e.id),
          targetId: threat.id,
        });
      } else if (attack) {
        result.push({
          ...base,
          type: "attack-move",
          entityIds: fighters.map((e) => e.id),
          destination: { x: enemy.x, y: enemy.y },
        });
      }
      scoutBusy = Boolean(attack);
    }

    // The longest-serving Sentinel scouts while reachable unexplored ground
    // remains, taking a new destination whenever it is idle. It counts
    // toward the attack like any fighter and joins an assault, which keeps
    // it busy until the assault ends.
    const scout = fighters.find((e) => e.kind === "soldier");
    const scoutTarget =
      !threat &&
      !scoutBusy &&
      fighters.length >= 2 &&
      scout?.order.type === "idle"
        ? nearestUnexplored(seen, playerId, scout)
        : undefined;
    if (scout && scoutTarget) {
      result.push({
        ...base,
        type: "attack-move",
        entityIds: [scout.id],
        destination: scoutTarget,
      });
    }

    const spreadHarvesters =
      profile.targetHarvesters > 2 || profile.antiTurtleHarvesters > 2;
    const assignedPerDeposit = new Map<number, number>();
    if (spreadHarvesters) {
      for (const harvester of harvesters) {
        if (
          harvester.order.type === "harvest" &&
          harvester.order.depositId !== null
        ) {
          const id = harvester.order.depositId;
          assignedPerDeposit.set(id, (assignedPerDeposit.get(id) ?? 0) + 1);
        }
      }
    }
    for (const harvester of harvesters.filter((e) => e.order.type === "idle")) {
      const available = seen.map.deposits.filter((d) => d.amount > 0);
      const deposit = spreadHarvesters
        ? available.sort(
            (a, b) =>
              Number((assignedPerDeposit.get(a.id) ?? 0) >= 2) -
                Number((assignedPerDeposit.get(b.id) ?? 0) >= 2) ||
              distance(a, harvester) - distance(b, harvester),
          )[0]
        : available.sort(
            (a, b) => distance(a, harvester) - distance(b, harvester),
          )[0];
      if (deposit) {
        assignedPerDeposit.set(
          deposit.id,
          (assignedPerDeposit.get(deposit.id) ?? 0) + 1,
        );
        result.push({
          ...base,
          type: "harvest",
          entityIds: [harvester.id],
          depositId: deposit.id,
        });
      }
    }
    return result;
  }
}
