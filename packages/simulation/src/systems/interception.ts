import type { AirstrikeFlight, GameState, Point } from "@bac/shared";
import { TILE } from "@bac/shared";
import { aircraftColumn, DEFINITIONS } from "@bac/content";
import { event } from "../events";
import { pointExplored } from "../observation";
import { distance, other } from "../geometry";

/** Where an airstrike's plane is `age` ticks after it entered the map. */
export function strikePlanePoint(
  state: GameState,
  strike: AirstrikeFlight,
  age: number,
): Point {
  return {
    x: aircraftColumn(strike.owner, state.map.width, age) * TILE,
    y: (strike.tileY + 0.5) * TILE,
  };
}

/**
 * Lets the Iron Domes of the player an airstrike is aimed at shoot its plane
 * down. The first finished, living dome (in entity order, so the choice is
 * deterministic) that has the plane in range and is not reloading takes the
 * shot. One shot destroys the whole plane: the caller records the age it was
 * shot down (`downedAge`), so nothing more is released, while missiles that
 * were already released still land.
 *
 * Like every weapon it needs its target on ground its owner has explored
 * (`canObserve`); the dome's own vision always covers its range, so this only
 * matters on the tick a plane enters range, before exploration is updated.
 *
 * It reuses the dome's `nextAttack`, so a shot at the plane and a shot at an
 * Aircraft share one reload and no new state needs to be saved. An
 * "airstrike-intercepted" event at the plane's position is recorded for the
 * presentation.
 *
 * Returns whether the plane was shot down.
 */
export function shootDownStrikePlane(
  state: GameState,
  strike: AirstrikeFlight,
  age: number,
): boolean {
  const defender = other(strike.owner);
  const plane = strikePlanePoint(state, strike, age);
  if (!pointExplored(state, defender, plane)) return false;
  const { range, cooldown } = DEFINITIONS["iron-dome"];
  for (const dome of state.entities) {
    if (
      dome.kind !== "iron-dome" ||
      dome.owner !== defender ||
      dome.health <= 0 ||
      dome.construction > 0 ||
      dome.nextAttack > state.tick ||
      distance(dome, plane) > range
    )
      continue;
    dome.nextAttack = state.tick + cooldown;
    dome.facing = Math.atan2(plane.y - dome.y, plane.x - dome.x);
    event(state, "airstrike-intercepted", dome, plane);
    return true;
  }
  return false;
}
