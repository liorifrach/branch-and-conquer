import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { BUILD_RADIUS_TILES, DEFINITIONS } from "@bac/content";
import {
  buildCooldownRemaining,
  buildReadiness,
  closestDeposit,
  siteCheck,
  tileOf,
} from "@bac/simulation";
import type { DifficultyProfile } from "./profiles";

export interface TurretPlan {
  command?: GameCommand;
  /** Credits remaining for unit production on this tick after build or reserve. */
  creditsLeft: number;
}

/** Picks a legal turret tile covering the headquarters front and nearby crystal lane. */
export function chooseTurretSite(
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

/**
 * Decides whether to place or save for a defensive Turret using legal build rules.
 * Never reserves credits when no legal site exists, never builds while under
 * active home siege, builds from surplus when HQ is busy so unit production does
 * not stall, and subtracts turret cost only once on the tick ordered.
 */
export function planTurretBuild(
  state: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  enemy: Entity,
  harvesters: readonly Entity[],
  fighters: readonly Entity[],
  turrets: readonly Entity[],
  profile: DifficultyProfile,
  creditsAvailable = state.players[playerId].credits,
  underSiege = false,
): TurretPlan {
  // Require a larger standing army before investing in a second static Turret
  // so early defense does not starve Red's mobile force.
  const minFighters = profile.minFightersForTurret + turrets.length * 4;
  const wantTurret =
    !underSiege &&
    profile.maxTurrets > 0 &&
    harvesters.length >= profile.targetHarvesters &&
    fighters.length >= minFighters &&
    turrets.length < profile.maxTurrets &&
    buildCooldownRemaining(state, playerId) === 0;
  if (!wantTurret) return { creditsLeft: creditsAvailable };

  const site = chooseTurretSite(state, playerId, hq, enemy, turrets);
  if (!site) return { creditsLeft: creditsAvailable };

  const cost = DEFINITIONS.turret.cost;
  // Require enough surplus after HQ production/research (plus a small buffer
  // when HQ is idle) so static defenses never stall Tanks or Medics.
  const buffer = hq.queue.length > 0 ? 0 : DEFINITIONS.soldier.cost;
  if (
    creditsAvailable >= cost + buffer &&
    buildReadiness(state, playerId, "turret").ok
  ) {
    return {
      command: {
        playerId,
        tick: state.tick,
        type: "build",
        buildingKind: "turret",
        tileX: site.tileX,
        tileY: site.tileY,
      },
      creditsLeft: creditsAvailable - cost,
    };
  }
  return { creditsLeft: creditsAvailable };
}
