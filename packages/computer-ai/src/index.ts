import {
  DEFAULT_DIFFICULTY,
  type GameCommand,
  type GameState,
  type OpponentStrategy,
  type PlayerId,
} from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance, headquarters } from "@bac/simulation";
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

/** Economy first, local defense, then increasingly frequent attacks. No hidden income. */
export class SkirmishOpponent implements OpponentStrategy {
  commands(state: Readonly<GameState>, playerId: PlayerId = 1): GameCommand[] {
    const profile = DIFFICULTY_PROFILES[state.difficulty ?? DEFAULT_DIFFICULTY];
    if (
      state.outcome !== "playing" ||
      state.tick % profile.decisionInterval !== 0
    )
      return [];
    const hq = headquarters(state, playerId),
      enemy = headquarters(state, playerId === 0 ? 1 : 0);
    if (!hq || !enemy) return [];

    const result: GameCommand[] = [];
    const base = { playerId, tick: state.tick };
    const units = state.entities.filter((e) => e.owner === playerId);
    const harvesters = units.filter((e) => e.kind === "harvester");
    const fighters = units.filter(
      (e) => DEFINITIONS[e.kind].behavior === "combat",
    );
    const towers = units.filter(
      (e) => e.kind === "turret" || e.kind === "sniper-tower",
    );

    const threat = profile.defendHarvesters
      ? findHomeThreat(state, playerId, hq, harvesters)
      : state.entities.find(
          (e) => e.owner !== playerId && distance(e, hq) < DEFENSE_RADIUS,
        );
    const turtle = profile.useAntiTurtleSiege
      ? assessEnemyTurtle(state, playerId, enemy)
      : undefined;

    const productionPlan = planHeadquartersProduction(
      state,
      playerId,
      hq,
      harvesters,
      fighters,
      towers,
      state.players[playerId].credits,
      profile,
      turtle,
      Boolean(threat),
    );
    result.push(...productionPlan.commands);
    let surplus = productionPlan.creditsLeft;

    if (profile.useRepairs) {
      const repairPlan = planBuildingRepairs(state, playerId, towers, surplus);
      result.push(...repairPlan.commands);
      surplus = repairPlan.creditsLeft;
    }

    const turretPlan = planTurretBuild(
      state,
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
      state.tick >= profile.firstAttackTick &&
      (state.tick - profile.firstAttackTick) % profile.attackIntervalTicks ===
        0;

    if (profile.raidSquadSize > 0) {
      result.push(
        ...planHardCombatOrders(
          state,
          base,
          hq,
          enemy,
          fighters,
          threat,
          attackTick,
          profile,
          turtle,
        ),
      );
    } else {
      const idle = fighters.filter((e) => e.order.type === "idle");
      if (threat && idle.length) {
        result.push({
          ...base,
          type: "attack",
          entityIds: idle.map((e) => e.id),
          targetId: threat.id,
        });
      } else if (attackTick && fighters.length >= profile.minAttackForce) {
        result.push({
          ...base,
          type: "attack-move",
          entityIds: fighters.map((e) => e.id),
          destination: { x: enemy.x, y: enemy.y },
        });
      }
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
      const available = state.map.deposits.filter((d) => d.amount > 0);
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
