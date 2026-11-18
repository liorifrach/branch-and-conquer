import {
  TILE,
  type BuildingKind,
  type Entity,
  type GameCommand,
  type GameState,
  type Point,
} from "@bac/shared";
import { redirectBlockedDestinations } from "../buildings/blocked-destinations";
import { structureAt, tileOf } from "../buildings/occupancy";
import { footprintTiles } from "../buildings/placement";
import { setOrder } from "../orders";
import { nearestWalkable, walkable } from "../pathfinding";
import { isAirborne } from "../targeting";

type MoveCommand = Extract<GameCommand, { type: "move" | "attack-move" }>;

export function applyMoveOrders(
  state: GameState,
  command: MoveCommand,
  units: Entity[],
): void {
  const columns = Math.ceil(Math.sqrt(units.length));
  const center = tileOf(command.destination);
  const targeted = structureAt(state, center.tileX, center.tileY);
  const blocked = new Map<Entity & { kind: BuildingKind }, Entity[]>();

  units.forEach((unit, index) => {
    // The formation offset of this unit around the clicked point.
    const spread: Point = {
      x: Math.max(
        0,
        Math.min(
          state.map.width * TILE - 1,
          command.destination.x + ((index % columns) - (columns - 1) / 2) * 650,
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          state.map.height * TILE - 1,
          command.destination.y +
            (Math.floor(index / columns) - (columns - 1) / 2) * 650,
        ),
      ),
    };
    // An aircraft may hover over any tile, rocks and buildings included, so
    // its goal is never moved or redirected. It keeps its formation offset
    // even when the click is on a building, so a group does not stack.
    if (isAirborne(unit)) {
      setOrder(unit, { type: command.type, destination: spread });
      return;
    }
    // A click on a building is a shared target. Allocate separate edge tiles
    // instead of snapping overlapping formation offsets to the same tile.
    const destination: Point = targeted ? command.destination : spread;
    const { tileX, tileY } = tileOf(destination);
    if (walkable(state, tileX, tileY)) {
      setOrder(unit, { type: command.type, destination });
      return;
    }
    const structure = targeted ?? structureAt(state, tileX, tileY);
    if (structure) {
      setOrder(unit, { type: command.type, destination });
      const group = blocked.get(structure);
      if (group) group.push(unit);
      else blocked.set(structure, [unit]);
      return;
    }
    const goal = nearestWalkable(state, destination);
    if (goal) setOrder(unit, { type: command.type, destination: goal });
  });

  for (const [structure, group] of blocked) {
    const { tileX, tileY } = tileOf(structure);
    const footprint = footprintTiles(structure.kind, tileX, tileY);
    redirectBlockedDestinations(
      state,
      footprint.map(({ x, y }) => ({ tileX: x, tileY: y })),
      group,
    );
  }
}
