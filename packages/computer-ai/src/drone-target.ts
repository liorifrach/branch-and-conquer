import { TILE, type GameState, type PlayerId } from "@bac/shared";
import { DRONE_BLAST_TILES } from "@bac/content";

/** The opponent waits this long before its first drone (2 minutes). */
export const FIRST_DRONE_TICK = 2400;
/** Enemy pieces a strike must catch before the opponent spends a drone. */
export const MIN_DRONE_TARGETS = 3;

/**
 * The tile where a strike drone hits the most enemy pieces, or none worth a
 * drone. Headquarters are immune and do not count; a tile that would also
 * catch one of the opponent's own pieces is skipped, since friendly fire is
 * on. Ties go to the lowest tile index, so the choice is deterministic.
 */
export function droneTarget(
  state: Readonly<GameState>,
  playerId: PlayerId,
): { tileX: number; tileY: number } | null {
  const tileOf = (x: number, y: number) => ({
    x: Math.floor(x / TILE),
    y: Math.floor(y / TILE),
  });
  const reach = DRONE_BLAST_TILES;
  const pieces = state.entities.filter(
    (e) => e.kind !== "headquarters" && e.health > 0,
  );
  let best: { tileX: number; tileY: number; hits: number } | null = null;
  for (const candidate of pieces) {
    if (candidate.owner === playerId) continue;
    const { x: tileX, y: tileY } = tileOf(candidate.x, candidate.y);
    let hits = 0,
      own = false;
    for (const piece of pieces) {
      const tile = tileOf(piece.x, piece.y);
      if (Math.abs(tile.x - tileX) > reach || Math.abs(tile.y - tileY) > reach)
        continue;
      if (piece.owner === playerId) own = true;
      else hits++;
    }
    if (own || hits < MIN_DRONE_TARGETS) continue;
    const index = tileY * state.map.width + tileX,
      bestIndex = best ? best.tileY * state.map.width + best.tileX : 0;
    if (!best || hits > best.hits || (hits === best.hits && index < bestIndex))
      best = { tileX, tileY, hits };
  }
  return best && { tileX: best.tileX, tileY: best.tileY };
}
