import {
  TILE,
  type CommandResult,
  type Entity,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import {
  CAMOUFLAGE_GATHER_TICKS,
  CAMOUFLAGE_REVEAL_DISTANCE,
  CAMOUFLAGE_STOCK_LIMIT,
  CAMOUFLAGE_TICKS,
  CAMOUFLAGE_UNITS_PER_USE,
  TERRAIN_FOREST,
} from "@bac/content";
import { distance } from "../geometry";
import { isUnit } from "../buildings/occupancy";

/**
 * Camouflage (#321): Sentinels gather it at the forest's edge, and spending
 * one hides up to three of them from the enemy for a few seconds.
 *
 * Hidden means left out of what the enemy can observe (`canObserve`), so
 * the existing fog-of-war rules do the rest: enemy units and towers never
 * acquire it, attack orders on it are refused, and an attack already under
 * way loses it. Area damage (mines, airstrikes, Drone splash) still hits
 * it, and any damage reveals it, as does firing or an enemy unit coming
 * within CAMOUFLAGE_REVEAL_DISTANCE.
 */

/** Both Sentinel kinds can gather and use camouflage, as with mines. */
export function isSentinel(entity: Entity): boolean {
  return entity.kind === "soldier" || entity.kind === "shielded-sentinel";
}

/** Whether `entity` is hidden from the enemy on this tick. */
export function isCamouflaged(
  state: Readonly<GameState>,
  entity: Entity,
): boolean {
  return entity.camouflagedUntil > state.tick;
}

/** Ends an entity's camouflage at once (it fired, was hit, or was found). */
export function reveal(entity: Entity): void {
  entity.camouflagedUntil = 0;
}

/** Whether a tile next to `entity`'s tile (or its own) is forest. */
function besideForest(state: Readonly<GameState>, entity: Entity): boolean {
  const { width, height, terrain } = state.map;
  const tx = Math.floor(entity.x / TILE),
    ty = Math.floor(entity.y / TILE);
  for (let y = ty - 1; y <= ty + 1; y++)
    for (let x = tx - 1; x <= tx + 1; x++)
      if (
        x >= 0 &&
        y >= 0 &&
        x < width &&
        y < height &&
        terrain[y * width + x] === TERRAIN_FOREST
      )
        return true;
  return false;
}

/**
 * The Sentinels a camouflage command would hide: the player's own living,
 * not already hidden Sentinels among `entityIds`, lowest id first, at most
 * CAMOUFLAGE_UNITS_PER_USE.
 */
function eligible(
  state: Readonly<GameState>,
  owner: PlayerId,
  entityIds: readonly unknown[],
): Entity[] {
  const ids = new Set(entityIds);
  return state.entities
    .filter(
      (e) =>
        ids.has(e.id) &&
        e.owner === owner &&
        e.health > 0 &&
        isSentinel(e) &&
        !isCamouflaged(state, e),
    )
    .sort((a, b) => a.id - b.id)
    .slice(0, CAMOUFLAGE_UNITS_PER_USE);
}

/** Camouflage a player can still spend, after commands already queued. */
export function camouflageAvailable(
  state: Readonly<GameState>,
  owner: PlayerId,
): number {
  const queued = state.commands.filter(
    (c) => c.playerId === owner && c.type === "camouflage",
  ).length;
  return state.players[owner].camouflage - queued;
}

export function validateCamouflage(
  state: Readonly<GameState>,
  owner: PlayerId,
  entityIds: unknown,
): CommandResult {
  if (
    !Array.isArray(entityIds) ||
    entityIds.length < 1 ||
    entityIds.length > 200 ||
    entityIds.some((id) => !Number.isSafeInteger(id))
  )
    return { ok: false, reason: "Select Sentinels." };
  const sentinels = state.entities.filter(
    (e) =>
      entityIds.includes(e.id) &&
      e.owner === owner &&
      e.health > 0 &&
      isSentinel(e),
  );
  if (!sentinels.length) return { ok: false, reason: "Select Sentinels." };
  if (!eligible(state, owner, entityIds).length)
    return { ok: false, reason: "Already camouflaged." };
  if (camouflageAvailable(state, owner) < 1)
    return { ok: false, reason: "No camouflage." };
  return { ok: true };
}

export function applyCamouflage(
  state: GameState,
  owner: PlayerId,
  entityIds: readonly number[],
): void {
  const player = state.players[owner];
  const hidden = eligible(state, owner, entityIds);
  if (player.camouflage < 1 || !hidden.length) return;
  player.camouflage--;
  for (const sentinel of hidden)
    sentinel.camouflagedUntil = state.tick + CAMOUFLAGE_TICKS;
}

/**
 * Once per tick, after units act: idle Sentinels beside a forest gather,
 * and a hidden unit with an enemy unit close by is revealed.
 */
export function updateCamouflage(state: GameState): void {
  for (const entity of state.entities) {
    if (entity.health <= 0 || !isSentinel(entity)) continue;
    const player = state.players[entity.owner];
    if (
      entity.order.type === "idle" &&
      player.camouflage < CAMOUFLAGE_STOCK_LIMIT &&
      besideForest(state, entity)
    ) {
      entity.camouflageProgress++;
      if (entity.camouflageProgress >= CAMOUFLAGE_GATHER_TICKS) {
        player.camouflage++;
        entity.camouflageProgress = 0;
      }
    } else entity.camouflageProgress = 0;
  }
  for (const entity of state.entities)
    if (
      isCamouflaged(state, entity) &&
      state.entities.some(
        (e) =>
          e.owner !== entity.owner &&
          e.health > 0 &&
          isUnit(e) &&
          distance(e, entity) <= CAMOUFLAGE_REVEAL_DISTANCE,
      )
    )
      reveal(entity);
}
