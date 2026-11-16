import {
  TILE,
  type Difficulty,
  type Entity,
  type GameCommand,
  type GameState,
  type OpponentStrategy,
  type PlayerId,
} from "@bac/shared";
import { BUILD_RADIUS_TILES, DEFINITIONS } from "@bac/content";
import {
  buildCooldownRemaining,
  buildReadiness,
  closestDeposit,
  distance,
  headquarters,
  siteCheck,
  tileOf,
} from "@bac/simulation";

export type { Difficulty } from "@bac/shared";

export const DIFFICULTIES: readonly Difficulty[] = ["normal", "hard"];
export const RAID_SQUAD_SIZE = 6;
export const MAX_AI_TURRETS = 2;

/** Picks a legal turret tile covering the headquarters front and nearby crystal lane. */
function chooseTurretSite(
  state: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  enemy: Entity,
  turrets: readonly Entity[],
): { tileX: number; tileY: number } | undefined {
  const home = tileOf(hq);
  const dirX = Math.sign(enemy.x - hq.x) || -1;
  const deposit = closestDeposit(state as GameState, hq);
  const dirY = deposit ? Math.sign(deposit.y - hq.y) || 1 : 1;
  const depositSideCovered = turrets.some((t) => (t.y - hq.y) * dirY > 0);
  const anchor = {
    x: home.tileX + 3 * dirX,
    y: home.tileY + (depositSideCovered ? -2 : 2) * dirY,
  };
  const candidates: { x: number; y: number; spaced: boolean }[] = [];
  for (
    let y = home.tileY - BUILD_RADIUS_TILES;
    y <= home.tileY + BUILD_RADIUS_TILES;
    y++
  ) {
    for (
      let x = home.tileX - BUILD_RADIUS_TILES;
      x <= home.tileX + BUILD_RADIUS_TILES;
      x++
    ) {
      if (Math.hypot(x - home.tileX, y - home.tileY) > BUILD_RADIUS_TILES)
        continue;
      const spaced = turrets.every(
        (t) =>
          Math.hypot(Math.floor(t.x / TILE) - x, Math.floor(t.y / TILE) - y) >=
          2,
      );
      candidates.push({ x, y, spaced });
    }
  }
  candidates.sort(
    (a, b) =>
      Number(b.spaced) - Number(a.spaced) ||
      Math.hypot(a.x - anchor.x, a.y - anchor.y) -
        Math.hypot(b.x - anchor.x, b.y - anchor.y) ||
      a.y - b.y ||
      a.x - b.x,
  );
  for (const candidate of candidates) {
    if (siteCheck(state, playerId, "turret", candidate.x, candidate.y).ok)
      return { tileX: candidate.x, tileY: candidate.y };
  }
  return undefined;
}

/** Whether a sentinel is waiting near its home headquarters (idle or rallying). */
function isHomeReady(entity: Entity, hq: Entity): boolean {
  if (distance(entity, hq) >= 6500) return false;
  if (entity.order.type === "idle") return true;
  return (
    entity.order.type === "attack-move" &&
    distance(entity.order.destination, hq) < 6500
  );
}

/** Economy first, local defense, then increasingly frequent attacks. No hidden income. */
export class SkirmishOpponent implements OpponentStrategy {
  difficulty: Difficulty;

  constructor(difficulty: Difficulty = "normal") {
    this.difficulty = difficulty;
  }

  commands(
    state: Readonly<GameState>,
    playerId: PlayerId = 1,
    difficulty: Difficulty = this.difficulty,
  ): GameCommand[] {
    if (state.outcome !== "playing" || state.tick % 20 !== 0) return [];
    const hq = headquarters(state, playerId),
      enemy = headquarters(state, playerId === 0 ? 1 : 0);
    if (!hq || !enemy) return [];
    const result: GameCommand[] = [];
    const base = { playerId, tick: state.tick };
    const units = state.entities.filter((e) => e.owner === playerId);
    const harvesters = units.filter((e) => e.kind === "harvester");
    const soldiers = units.filter((e) => e.kind === "soldier");
    const queuedHarvesters = hq.queue.filter(
      (p) => p.kind === "harvester",
    ).length;
    const kind =
      harvesters.length + queuedHarvesters < 2 ? "harvester" : "soldier";

    if (difficulty === "hard") {
      const turrets = units.filter((e) => e.kind === "turret");
      const wantTurret =
        harvesters.length >= 2 &&
        soldiers.length >= 4 &&
        turrets.length < MAX_AI_TURRETS &&
        buildCooldownRemaining(state, playerId) === 0;
      let creditsLeft = state.players[playerId].credits;
      if (wantTurret && buildReadiness(state, playerId, "turret").ok) {
        const site = chooseTurretSite(state, playerId, hq, enemy, turrets);
        if (site) {
          result.push({
            ...base,
            type: "build",
            buildingKind: "turret",
            tileX: site.tileX,
            tileY: site.tileY,
          });
          creditsLeft -= DEFINITIONS.turret.cost;
        }
      }
      const reserveForTurret = wantTurret ? DEFINITIONS.turret.cost : 0;
      if (
        hq.queue.length < 2 &&
        creditsLeft - reserveForTurret >= DEFINITIONS[kind].cost
      )
        result.push({ ...base, type: "produce", headquartersId: hq.id, kind });
    } else if (hq.queue.length < 2) {
      result.push({ ...base, type: "produce", headquartersId: hq.id, kind });
    }

    const threat = state.entities.find(
      (e) => e.owner !== playerId && distance(e, hq) < 6500,
    );
    const attack =
      state.tick >= 1800 && state.tick % 600 === 0 && soldiers.length >= 4;
    const idle = soldiers.filter((e) => e.order.type === "idle");

    if (difficulty === "hard") {
      const enemyHarvesters = state.entities
        .filter(
          (e) => e.owner !== playerId && e.kind === "harvester" && e.health > 0,
        )
        .sort((a, b) => distance(a, hq) - distance(b, hq) || a.id - b.id);
      const raidHarvesters = enemyHarvesters.length > 1;
      const raidTarget = raidHarvesters ? enemyHarvesters[0]! : enemy;
      const idleHome = soldiers.filter((e) => isHomeReady(e, hq));
      const idleField = idle.filter((e) => distance(e, hq) >= 6500);
      const retargetedRaiders = soldiers.filter((e) => {
        if (e.order.type !== "attack") return false;
        const targetId = e.order.targetId;
        return raidHarvesters
          ? targetId === enemy.id
          : enemyHarvesters.some((h) => h.id === targetId);
      });

      if (threat && idleHome.length) {
        result.push({
          ...base,
          type: "attack",
          entityIds: idleHome.map((e) => e.id),
          targetId: threat.id,
        });
        const fieldRaiders = [...idleField, ...retargetedRaiders];
        if (fieldRaiders.length)
          result.push({
            ...base,
            type: "attack",
            entityIds: fieldRaiders.map((e) => e.id),
            targetId: raidTarget.id,
          });
      } else {
        const newSquad =
          !threat && idleHome.length >= RAID_SQUAD_SIZE
            ? idleHome.slice(0, RAID_SQUAD_SIZE)
            : [];
        const raiders = [...newSquad, ...idleField, ...retargetedRaiders];
        if (raiders.length)
          result.push({
            ...base,
            type: "attack",
            entityIds: raiders.map((e) => e.id),
            targetId: raidTarget.id,
          });
        if (attack) {
          const raiderIds = new Set(raiders.map((e) => e.id));
          const baseAttackers = soldiers.filter((e) => {
            if (raiderIds.has(e.id)) return false;
            const order = e.order;
            if (
              raidHarvesters &&
              order.type === "attack" &&
              enemyHarvesters.some((h) => h.id === order.targetId)
            )
              return false;
            return true;
          });
          if (baseAttackers.length >= 4)
            result.push({
              ...base,
              type: "attack-move",
              entityIds: baseAttackers.map((e) => e.id),
              destination: { x: enemy.x, y: enemy.y },
            });
        }
      }
    } else if (threat && idle.length) {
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
        entityIds: soldiers.map((e) => e.id),
        destination: { x: enemy.x, y: enemy.y },
      });
    }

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
