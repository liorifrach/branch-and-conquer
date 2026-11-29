import { DEFINITIONS } from "@bac/content";
import type { GameState } from "@bac/shared";
import { mirroredFor, nearestWalkable } from "../pathfinding";
import { isGroundUnit, tileOf } from "./occupancy";

type Tile = { tileX: number; tileY: number };

/**
 * Moves ground units standing inside a newly placed structure to the nearest
 * tile they can stand on (#828). Call it after the structure exists, so its
 * own footprint already counts as blocked.
 *
 * Only units the builder could not see can be there: remote sites (Refinery,
 * Port, Tunnel Entrance) skip hidden enemy units so a refused build cannot
 * reveal them. The move is silent for the same reason: no event, camouflage
 * stays, and the unit keeps its order and just plans a new route.
 */
export function evictFromFootprint(state: GameState, tiles: Tile[]): void {
  const key = ({ tileX, tileY }: Tile) => tileY * state.map.width + tileX;
  const blocked = new Set(tiles.map(key));
  for (const unit of state.entities) {
    if (unit.health <= 0 || !isGroundUnit(unit)) continue;
    if (!blocked.has(key(tileOf(unit)))) continue;
    const spot = nearestWalkable(state, unit, unit, mirroredFor(unit));
    if (!spot) continue;
    unit.x = spot.x;
    unit.y = spot.y;
    // A weapon that needs setting up (#253) sets up again after being moved.
    if (DEFINITIONS[unit.kind].setupTicks) unit.movedAt = state.tick;
    if (unit.movement) {
      unit.movement.path = [];
      unit.movement.pathGoal = "";
    }
  }
}
