import type {
  GameCommand,
  GameState,
  OpponentStrategy,
  PlayerId,
} from "@bac/shared";
import { canTarget, headquarters, distance } from "@bac/simulation";

/** Economy first, local defense, then increasingly frequent attacks. No hidden income. */
export class SkirmishOpponent implements OpponentStrategy {
  commands(state: Readonly<GameState>, playerId: PlayerId = 1): GameCommand[] {
    if (state.outcome !== "playing" || state.tick % 20 !== 0) return [];
    const hq = headquarters(state, playerId),
      enemy = headquarters(state, playerId === 0 ? 1 : 0);
    if (!hq || !enemy) return [];
    const result: GameCommand[] = [];
    const base = { playerId, tick: state.tick };
    const units = state.entities.filter((e) => e.owner === playerId);
    const harvesters = units.filter((e) => e.kind === "harvester");
    const soldiers = units.filter(
      (e) => e.kind === "soldier" || e.kind === "shielded-sentinel",
    );
    const queuedHarvesters = hq.queue.filter(
      (p) => p.kind === "harvester",
    ).length;
    const kind =
      harvesters.length + queuedHarvesters < 2 ? "harvester" : "soldier";
    if (hq.queue.length < 2)
      result.push({ ...base, type: "produce", headquartersId: hq.id, kind });
    const threat = state.entities.find(
      (e) => e.owner !== playerId && distance(e, hq) < 6500,
    );
    const attack =
      state.tick >= 1800 && state.tick % 600 === 0 && soldiers.length >= 4;
    const idle = soldiers.filter((e) => e.order.type === "idle");
    // Only units whose weapon can hit the threat are sent against it.
    const responders = threat ? idle.filter((e) => canTarget(e, threat)) : [];
    if (threat && responders.length)
      result.push({
        ...base,
        type: "attack",
        entityIds: responders.map((e) => e.id),
        targetId: threat.id,
      });
    else if (attack)
      result.push({
        ...base,
        type: "attack-move",
        entityIds: soldiers.map((e) => e.id),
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
