import type { Entity, GameState } from "@bac/shared";
import { isBuilding, tileOf } from "../buildings/occupancy";
import { territoryOwner } from "./territory";

/** Buildings that change owner with their ground. The headquarters never does. */
export function isCapturable(entity: Entity): boolean {
  return (
    isBuilding(entity) &&
    entity.kind !== "headquarters" &&
    entity.health > 0
  );
}

/**
 * Hands every capturable building whose centre tile is one of the `flipped`
 * tiles (row-major indices that just changed owner) to the new owner of that
 * tile. A building keeps its id, health and shield (#365 phase 2). Called by
 * `updateTerritory` right after it flips tiles, so the transfer happens in
 * the same update, never later and never for ground that did not just flip.
 */
export function captureBuildings(
  state: GameState,
  flipped: readonly number[],
): void {
  if (flipped.length === 0) return;
  const tiles = new Set(flipped);
  for (const building of state.entities) {
    if (!isCapturable(building)) continue;
    const { tileX, tileY } = tileOf(building);
    if (!tiles.has(tileY * state.map.width + tileX)) continue;
    const holder = territoryOwner(state, tileX, tileY);
    if (holder === null || holder === building.owner) continue;
    building.owner = holder;
    building.facing = holder === 0 ? 0 : Math.PI;
  }
}
