import type { Entity, GameState, PlayerId, Point } from "@bac/shared";
import { isBuilding, tileOf, footprintCovers } from "./buildings/occupancy";
import { FOOTPRINT } from "@bac/content";
import { isExplored } from "./systems/vision";

/** Whether `player` has explored the tile containing a world point. */
export function pointExplored(
  state: Readonly<GameState>,
  player: PlayerId,
  point: Point,
): boolean {
  const { tileX, tileY } = tileOf(point);
  return isExplored(state, player, tileX, tileY);
}

/**
 * Whether `player` can see `entity`: always for their own, otherwise when it
 * stands on an explored tile (a building on any tile of its footprint).
 */
export function canObserve(
  state: Readonly<GameState>,
  player: PlayerId,
  entity: Entity,
): boolean {
  if (entity.owner === player) return true;
  if (!isBuilding(entity)) return pointExplored(state, player, entity);
  const { tileX, tileY } = tileOf(entity),
    half = FOOTPRINT[entity.kind];
  for (let y = tileY - half; y <= tileY + half; y++)
    for (let x = tileX - half; x <= tileX + half; x++)
      if (footprintCovers(entity, x, y) && isExplored(state, player, x, y))
        return true;
  return false;
}

/**
 * Everything `player` is allowed to know, as a game state: the opponent and
 * the screen both read this, so neither sees more than the other could.
 *
 * - Enemy entities and crystal deposits appear only on explored tiles.
 * - Mines are hidden from the other player, even on explored tiles.
 * - Only the player's own pending commands, credits and exploration are kept.
 * - Battle events appear when they start or end on an explored tile, so a
 *   shot fired from unexplored ground at a visible unit is still seen landing.
 *
 * The result shares unchanged objects with `state`; treat it as read-only.
 */
export function observe(
  state: Readonly<GameState>,
  player: PlayerId,
): GameState {
  const hidden = {
    credits: 0,
    gathered: 0,
    lost: 0,
    produced: 0,
    nextBuildTick: 0,
  };
  const players: GameState["players"] =
    player === 0 ? [state.players[0], hidden] : [hidden, state.players[1]];
  const explored: GameState["explored"] =
    player === 0 ? [state.explored[0], []] : [[], state.explored[1]];
  const seen = (point: Point) => pointExplored(state, player, point);
  return {
    ...state,
    map: {
      ...state.map,
      deposits: state.map.deposits.filter(seen),
    },
    entities: state.entities.filter((e) => canObserve(state, player, e)),
    mines: state.mines.filter((m) => m.owner === player),
    commands: state.commands.filter((c) => c.playerId === player),
    events: state.events.filter(
      (e) => e.owner === player || seen(e.from) || seen(e.to),
    ),
    airstrikes: state.airstrikes.filter(
      (a) => a.owner === player || isExplored(state, player, a.tileX, a.tileY),
    ),
    players,
    explored,
  };
}
