import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
  type OpponentStrategy,
  type PlayerId,
  type Point,
} from "@bac/shared";
import {
  headquarters,
  distance,
  isExplored,
  observe,
  other,
  walkable,
} from "@bac/simulation";

/** Ticks between scouting orders. */
const SCOUT_INTERVAL = 200;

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

/** The walkable unexplored tile nearest to `from`, if any remain. */
function nearestUnexplored(
  state: Readonly<GameState>,
  playerId: PlayerId,
  from: Point,
): Point | undefined {
  const { width, height } = state.map;
  let best: Point | undefined,
    bestDistance = Infinity;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (isExplored(state, playerId, x, y) || !walkable(state, x, y)) continue;
      const centre = { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 };
      const d = distance(centre, from);
      if (d < bestDistance) {
        best = centre;
        bestDistance = d;
      }
    }
  return best;
}

/**
 * Economy first, local defense, scouting, then increasingly frequent
 * attacks. No hidden income, and it decides only from what its own units
 * have explored (`observe`), the same information the player has.
 */
export class SkirmishOpponent implements OpponentStrategy {
  commands(state: Readonly<GameState>, playerId: PlayerId = 1): GameCommand[] {
    if (state.outcome !== "playing" || state.tick % 20 !== 0) return [];
    const seen = observe(state, playerId);
    const hq = headquarters(seen, playerId);
    if (!hq) return [];
    const enemy: Point =
      headquarters(seen, other(playerId)) ?? mirroredStart(seen, hq);
    const result: GameCommand[] = [];
    const base = { playerId, tick: state.tick };
    const units = seen.entities.filter((e) => e.owner === playerId);
    const harvesters = units.filter((e) => e.kind === "harvester");
    const soldiers = units.filter((e) => e.kind === "soldier");
    // The longest-serving Sentinel scouts while unexplored ground remains,
    // so the rest of the army stays home until it attacks.
    const target =
      soldiers.length >= 2
        ? nearestUnexplored(seen, playerId, soldiers[0]!)
        : undefined;
    const scout: Entity | undefined = target ? soldiers[0] : undefined;
    const army = soldiers.filter((e) => e !== scout);
    const queuedHarvesters = hq.queue.filter(
      (p) => p.kind === "harvester",
    ).length;
    const kind =
      harvesters.length + queuedHarvesters < 2 ? "harvester" : "soldier";
    if (hq.queue.length < 2)
      result.push({ ...base, type: "produce", headquartersId: hq.id, kind });
    const threat = seen.entities.find(
      (e) => e.owner !== playerId && distance(e, hq) < 6500,
    );
    const attack =
      state.tick >= 1800 && state.tick % 600 === 0 && army.length >= 4;
    const idle = army.filter((e) => e.order.type === "idle");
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
        entityIds: army.map((e) => e.id),
        destination: { x: enemy.x, y: enemy.y },
      });
    if (scout && target && state.tick % SCOUT_INTERVAL === 0)
      result.push({
        ...base,
        type: "attack-move",
        entityIds: [scout.id],
        destination: target,
      });
    for (const harvester of harvesters.filter((e) => e.order.type === "idle")) {
      const deposit = seen.map.deposits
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
