import {
  TILE,
  type Entity,
  type GameCommand,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { DEFINITIONS, TERRAIN_FOREST, tileCenter } from "@bac/content";
import {
  distance,
  isSentinel,
  validateCommand,
  walkable,
} from "@bac/simulation";

/**
 * The opponent's camouflage (#600, the mechanic is #321). Hard keeps a
 * small stock by leaving one idle Sentinel at a forest edge near home, and
 * spends a charge on attacking Sentinels just before they meet the enemy,
 * so they open the fight with a free volley. Stateless, like the mines:
 * each decision is derived from the observed state and the opponent's own
 * stock, so snapshots and replays continue identically.
 */

/** It sends a gatherer while its stock is below this (of the limit of 5). */
export const CAMOUFLAGE_TARGET_STOCK = 2;

/** A gathering spot is at most this many tiles from its headquarters. */
export const CAMOUFLAGE_HOME_TILES = 10;

/** It keeps this many fighters before sending one off to gather. */
export const MIN_FIGHTERS_FOR_CAMOUFLAGE = 4;

type Tile = { tileX: number; tileY: number };

/** Whether `tile` or one of its eight neighbours is forest. */
function besideForest(seen: Readonly<GameState>, tile: Tile): boolean {
  const { width, height, terrain } = seen.map;
  for (let y = tile.tileY - 1; y <= tile.tileY + 1; y++)
    for (let x = tile.tileX - 1; x <= tile.tileX + 1; x++)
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

const tileOf = (point: { x: number; y: number }): Tile => ({
  tileX: Math.floor(point.x / TILE),
  tileY: Math.floor(point.y / TILE),
});

/**
 * Where its gatherer stands: the explored, walkable tile beside a forest
 * nearest its headquarters, within CAMOUFLAGE_HOME_TILES; ties go to the
 * lower row, then column. Undefined when no forest is that close to home.
 */
export function camouflageSpot(
  seen: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
): Tile | undefined {
  const home = tileOf(hq);
  const explored = seen.explored[playerId];
  const { width, height } = seen.map;
  let best: { tile: Tile; distance: number } | undefined;
  for (let dy = -CAMOUFLAGE_HOME_TILES; dy <= CAMOUFLAGE_HOME_TILES; dy++)
    for (let dx = -CAMOUFLAGE_HOME_TILES; dx <= CAMOUFLAGE_HOME_TILES; dx++) {
      const tile = { tileX: home.tileX + dx, tileY: home.tileY + dy };
      if (
        tile.tileX < 0 ||
        tile.tileY < 0 ||
        tile.tileX >= width ||
        tile.tileY >= height
      )
        continue;
      const at = tileCenter(tile.tileX, tile.tileY);
      const d = distance(at, hq);
      if (d > CAMOUFLAGE_HOME_TILES * TILE) continue;
      if (!explored?.[tile.tileY * width + tile.tileX]) continue;
      if (!walkable(seen as GameState, tile.tileX, tile.tileY)) continue;
      if (!besideForest(seen, tile)) continue;
      if (!best || d < best.distance) best = { tile, distance: d };
    }
  return best?.tile;
}

/**
 * Whether a seen enemy is within `unit`'s weapon range, where an idle unit
 * fires on its own: such a Sentinel is fighting, so it is not sent away.
 */
function inCombat(seen: Readonly<GameState>, playerId: PlayerId, unit: Entity) {
  const range = DEFINITIONS[unit.kind].weapon?.range ?? 0;
  return seen.entities.some(
    (e) => e.owner !== playerId && e.health > 0 && distance(e, unit) <= range,
  );
}

/**
 * Gathering (#600): while its stock is below CAMOUFLAGE_TARGET_STOCK, with
 * enough fighters and no threat at home, one idle Sentinel at home that no
 * other plan has ordered walks to the camouflage spot, where the ordinary
 * rule collects a charge while it stands idle. A Sentinel already walking
 * there, or standing idle beside a forest near home, is that gatherer, so
 * no second one is sent.
 */
export function planCamouflageGathering(
  seen: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  fighters: readonly Entity[],
  busy: ReadonlySet<number>,
  underThreat: boolean,
): GameCommand[] {
  if (
    underThreat ||
    fighters.length < MIN_FIGHTERS_FOR_CAMOUFLAGE ||
    seen.players[playerId].camouflage >= CAMOUFLAGE_TARGET_STOCK
  )
    return [];
  const spot = camouflageSpot(seen, playerId, hq);
  if (!spot) return [];
  const target = tileCenter(spot.tileX, spot.tileY);
  const sentinels = fighters.filter((e) => isSentinel(e) && e.health > 0);
  const gathering = sentinels.some(
    (e) =>
      (e.order.type === "move" &&
        distance(e.order.destination, target) < TILE / 2) ||
      (e.order.type === "idle" &&
        distance(e, hq) <= CAMOUFLAGE_HOME_TILES * TILE + TILE &&
        besideForest(seen, tileOf(e))),
  );
  if (gathering) return [];
  const gatherer = sentinels
    .filter(
      (e) =>
        e.order.type === "idle" &&
        !busy.has(e.id) &&
        distance(e, hq) <= CAMOUFLAGE_HOME_TILES * TILE &&
        !inCombat(seen, playerId, e),
    )
    .sort(
      (a, b) => distance(a, target) - distance(b, target) || a.id - b.id,
    )[0];
  if (!gatherer) return [];
  const command: GameCommand = {
    playerId,
    tick: seen.tick,
    type: "move",
    entityIds: [gatherer.id],
    destination: target,
  };
  return validateCommand(seen as GameState, command).ok ? [command] : [];
}
