import { DEFINITIONS } from "@bac/content";
import type { CommandResult, Entity, GameState, Point } from "@bac/shared";
import { tileOf } from "../buildings/occupancy";
import { setOrder } from "../orders";
import { findPath, walkable } from "../pathfinding";

function patrolUnits(units: (Entity | undefined)[]): Entity[] {
  return units.filter(
    (unit): unit is Entity =>
      !!unit && unit.health > 0 && DEFINITIONS[unit.kind].behavior === "combat",
  );
}

function canReach(
  state: GameState,
  units: Entity[],
  destination: Point,
): boolean {
  const { tileX, tileY } = tileOf(destination);
  return (
    walkable(state, tileX, tileY) &&
    units.every((unit) => findPath(state, unit, destination).length > 0)
  );
}

export function validatePatrol(
  state: GameState,
  selected: (Entity | undefined)[],
  destination: Point,
): CommandResult {
  const units = patrolUnits(selected);
  if (!units.length)
    return { ok: false, reason: "Select combat units to patrol." };
  if (!canReach(state, units, destination))
    return { ok: false, reason: "Choose a reachable patrol destination." };
  return { ok: true };
}

export function applyPatrol(
  state: GameState,
  selected: Entity[],
  destination: Point,
): void {
  const units = patrolUnits(selected);
  if (!canReach(state, units, destination)) return;
  for (const unit of units) {
    const { tileX, tileY } = tileOf(unit);
    const end = tileOf(destination);
    if (tileX === end.tileX && tileY === end.tileY) continue;
    setOrder(unit, {
      type: "patrol",
      origin: { x: unit.x, y: unit.y },
      destination,
      returning: false,
    });
  }
}
