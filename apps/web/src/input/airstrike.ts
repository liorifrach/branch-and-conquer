import { TILE, type Point, type Entity } from "@bac/shared";
import { airstrikeAvailability } from "@bac/simulation";
import { issue, refuse, view } from "../game/session";
import { enterTargeting, registerTargeting } from "./targeting";
import { airstrikeFootprint, type AimedTile } from "./airstrike-footprint";

let targetingHQ: number | undefined;

function selectedHQ(): Entity | undefined {
  if (view.selected.length !== 1) return undefined;
  return view.state.entities.find(
    (e) =>
      e.id === view.selected[0] && e.owner === 0 && e.kind === "headquarters",
  );
}

export function targetingAirstrike(): boolean {
  if (
    targetingHQ !== undefined &&
    (selectedHQ()?.id !== targetingHQ || view.state.outcome !== "playing")
  )
    targetingHQ = undefined;
  return targetingHQ !== undefined;
}
export function cancelAirstrike(): void {
  targetingHQ = undefined;
}
registerTargeting("airstrike", cancelAirstrike);

/**
 * While aiming, the tiles a click at `world` would hit. `world` must be the
 * integer destination a click there would produce (`pointerWorld` rounds it
 * the way `BattlefieldInput` does), so the same `floor(/ TILE)` as
 * `handleAirstrikeClick` picks the same tile. Empty when not aiming or when the
 * pointer is not over the map. The preview is local: it issues nothing.
 */
export function airstrikeAim(world: Point | undefined): AimedTile[] {
  if (!world || !targetingAirstrike()) return [];
  return airstrikeFootprint(
    0,
    Math.floor(world.x / TILE),
    Math.floor(world.y / TILE),
    view.state.map,
  );
}

export function toggleAirstrike(): void {
  if (targetingAirstrike()) {
    cancelAirstrike();
    view.message = "Airstrike cancelled.";
    return;
  }
  const hq = selectedHQ();
  if (!hq || !view.started || view.paused || view.state.outcome !== "playing")
    return;
  const result = airstrikeAvailability(view.state, 0, hq.id);
  if (!result.ok) {
    refuse(result.reason);
    return;
  }
  enterTargeting("airstrike");
  targetingHQ = hq.id;
  view.message = "Click the center of the run. Escape or right click cancels.";
}

export function handleAirstrikeClick(
  button: number,
  dragged: boolean,
  destination: Point,
): boolean {
  if (!targetingAirstrike() || targetingHQ === undefined) return false;
  if (button === 2) {
    cancelAirstrike();
    view.message = "Airstrike cancelled.";
  } else if (button === 0 && !dragged) {
    if (
      issue({
        type: "airstrike",
        headquartersId: targetingHQ,
        tileX: Math.floor(destination.x / TILE),
        tileY: Math.floor(destination.y / TILE),
      })
    ) {
      cancelAirstrike();
      view.message = "Airstrike inbound.";
    }
  }
  return true;
}
