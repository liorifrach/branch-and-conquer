import { TILE, type Entity, type GameState, type Point } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { distance } from "../geometry";
import { findPath, walkable } from "../pathfinding";

/** Lay out rows of three, keeping later rows close to the flag. */
export function rallyPosition(
  state: GameState,
  hq: Entity,
  unit: Entity,
): Point {
  const origin = hq.rally;
  const column = Math.floor(origin.x / TILE);
  const row = Math.floor(origin.y / TILE);
  const facing = hq.owner === 0 ? 1 : -1;
  const columns = Array.from({ length: state.map.width }, (_, x) => x);
  columns.sort((a, b) => {
    const aheadA = (a - column) * facing >= 0,
      aheadB = (b - column) * facing >= 0;
    return (
      Number(aheadB) - Number(aheadA) ||
      Math.abs(a - column) - Math.abs(b - column)
    );
  });
  const rows = Array.from({ length: state.map.height }, (_, y) => y);
  rows.sort(
    (a, b) => Math.abs(a - row) - Math.abs(b - row) || (b - a) * facing,
  );
  const others = state.entities.filter(
    (e) => e.id !== unit.id && e.kind !== "headquarters" && e.health > 0,
  );
  for (let band = 0; band < columns.length; band += 3) {
    const files = columns.slice(band, band + 3);
    for (const y of rows) {
      for (const x of files) {
        if (!walkable(state, x, y)) continue;
        const slot = {
          x: origin.x + (x - column) * TILE,
          y: origin.y + (y - row) * TILE,
        };
        const occupied = others.some((other) => {
          const clearance =
            DEFINITIONS[unit.kind].radius +
            DEFINITIONS[other.kind].radius +
            160;
          const order = other.order;
          return (
            distance(other, slot) < clearance ||
            ((order.type === "move" || order.type === "attack-move") &&
              distance(order.destination, slot) < clearance)
          );
        });
        if (!occupied && findPath(state, unit, slot).length) return slot;
      }
    }
  }
  return { x: unit.x, y: unit.y };
}
