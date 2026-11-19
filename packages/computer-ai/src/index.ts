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
import { planHardCombatOrders } from "./raids";
import { planTurretBuild } from "./turrets";

export { DIFFICULTIES, type Difficulty } from "@bac/shared";
export {
  DEFENSE_RADIUS,
  DIFFICULTY_PROFILES,
  FIGHTERS_PER_TANK,
  HARVESTER_GUARD_RADIUS,
  MAX_AI_TURRETS,
  RAID_SQUAD_SIZE,
  type DifficultyProfile,
} from "./profiles";
export { chooseRaidTarget, isHomeReady } from "./raids";
export { chooseTurretSite, planTurretBuild } from "./turrets";

/** Economy first, local defense, then increasingly frequent attacks. No hidden income. */
export class SkirmishOpponent implements OpponentStrategy {
  commands(state: Readonly<GameState>, playerId: PlayerId = 1): GameCommand[] {
    if (state.outcome !== "playing" || state.tick % 20 !== 0) return [];
    const hq = headquarters(state, playerId),
      enemy = headquarters(state, playerId === 0 ? 1 : 0);
    if (!hq || !enemy) return [];

    const profile = DIFFICULTY_PROFILES[state.difficulty ?? DEFAULT_DIFFICULTY];
    const result: GameCommand[] = [];
    const base = { playerId, tick: state.tick };
    const units = state.entities.filter((e) => e.owner === playerId);
    const harvesters = units.filter((e) => e.kind === "harvester");
    const fighters = units.filter(
      (e) => DEFINITIONS[e.kind].behavior === "combat",
    );
    const turrets = units.filter((e) => e.kind === "turret");
    const queued = (kind: string) =>
      hq.queue.filter((p) => p.kind === kind).length;
    const tanks =
      fighters.filter((e) => e.kind === "tank").length + queued("tank");
    // Once the economy runs, every fourth fighter is a tank; the opponent
    // saves credits for it instead of buying Sentinels in the meantime. Two
    // harvesters' income barely covers nonstop Sentinel production, so
    // buying Sentinels while saving would never reach a tank's cost; the
    // pause in reinforcements is the price of the tank (see tank.test.ts).
    const kind =
      harvesters.length + queued("harvester") < profile.targetHarvesters
        ? "harvester"
        : tanks < Math.floor(fighters.length / profile.fightersPerTank)
          ? "tank"
          : "soldier";

    const turretPlan = planTurretBuild(
      state,
      playerId,
      hq,
      enemy,
      harvesters,
      fighters,
      turrets,
      profile,
    );
    if (turretPlan.command) result.push(turretPlan.command);

    if (
      hq.queue.length < 2 &&
      turretPlan.creditsLeft >= DEFINITIONS[kind].cost
    ) {
      result.push({ ...base, type: "produce", headquartersId: hq.id, kind });
    }

    const threat = state.entities.find(
      (e) => e.owner !== playerId && distance(e, hq) < DEFENSE_RADIUS,
    );
    const attack =
      state.tick >= profile.firstAttackTick &&
      (state.tick - profile.firstAttackTick) % profile.attackIntervalTicks ===
        0 &&
      fighters.length >= profile.minAttackForce;

    if (profile.raidSquadSize > 0) {
      result.push(
        ...planHardCombatOrders(
          state,
          base,
          hq,
          enemy,
          fighters,
          threat,
          attack,
          profile,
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
      } else if (attack) {
        result.push({
          ...base,
          type: "attack-move",
          entityIds: fighters.map((e) => e.id),
          destination: { x: enemy.x, y: enemy.y },
        });
      }
    }

    const assignedPerDeposit = new Map<number, number>();
    if (profile.targetHarvesters > 2) {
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
      const deposit =
        profile.targetHarvesters > 2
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
