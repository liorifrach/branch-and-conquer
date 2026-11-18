import type {
  GameCommand,
  GameState,
  OpponentStrategy,
  PlayerId,
} from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { headquarters, distance } from "@bac/simulation";
import {
  baseBlastRetreat,
  FIRST_WAVE_TICK,
  regroupAfterBlast,
  siegeBlast,
  WAVE_EVERY,
} from "./base-blast-tactics";

export {
  baseBlastRetreat,
  REACTION_TICKS,
  regroupAfterBlast,
  siegeBlast,
} from "./base-blast-tactics";

/** The opponent keeps at most one tank per this many fighters. */
const FIGHTERS_PER_TANK = 4;

/** Economy first, local defense, then increasingly frequent attacks. No hidden income. */
export class SkirmishOpponent implements OpponentStrategy {
  commands(state: Readonly<GameState>, playerId: PlayerId = 1): GameCommand[] {
    if (state.outcome !== "playing") return [];
    // A Base Blast it has noticed is charging (an enemy one, or its own):
    // only get out of its zone, checked every tick, until it has gone off.
    const retreat = baseBlastRetreat(state, playerId);
    if (retreat) return retreat;
    if (state.tick % 20 !== 0) return [];
    const hq = headquarters(state, playerId),
      enemy = headquarters(state, playerId === 0 ? 1 : 0);
    if (!hq || !enemy) return [];
    const result: GameCommand[] = [];
    const base = { playerId, tick: state.tick };
    // Its own Base Blast when its base is under siege.
    const blast = siegeBlast(state, playerId);
    if (blast) result.push(blast);
    // After an enemy blast, fighters go home until the next attack wave.
    result.push(...regroupAfterBlast(state, playerId));
    const units = state.entities.filter((e) => e.owner === playerId);
    const harvesters = units.filter((e) => e.kind === "harvester");
    const fighters = units.filter(
      (e) => DEFINITIONS[e.kind].behavior === "combat",
    );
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
      harvesters.length + queued("harvester") < 2
        ? "harvester"
        : tanks < Math.floor(fighters.length / FIGHTERS_PER_TANK)
          ? "tank"
          : "soldier";
    if (
      hq.queue.length < 2 &&
      state.players[playerId].credits >= DEFINITIONS[kind].cost
    )
      result.push({ ...base, type: "produce", headquartersId: hq.id, kind });
    const threat = state.entities.find(
      (e) => e.owner !== playerId && distance(e, hq) < 6500,
    );
    const attack =
      state.tick >= FIRST_WAVE_TICK &&
      state.tick % WAVE_EVERY === 0 &&
      fighters.length >= 4;
    const idle = fighters.filter((e) => e.order.type === "idle");
    if (threat && idle.length)
      result.push({
        ...base,
        type: "attack",
        entityIds: idle.map((e) => e.id),
        targetId: threat.id,
      });
    else if (attack)
      result.push({
        ...base,
        type: "attack-move",
        entityIds: fighters.map((e) => e.id),
        destination: { x: enemy.x, y: enemy.y },
      });
    for (const harvester of harvesters.filter((e) => e.order.type === "idle")) {
      const deposit = state.map.deposits
        .filter((d) => d.amount > 0)
        .sort((a, b) => distance(a, harvester) - distance(b, harvester))[0];
      if (deposit)
        result.push({
          ...base,
          type: "harvest",
          entityIds: [harvester.id],
          depositId: deposit.id,
        });
    }
    return result;
  }
}
