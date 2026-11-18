import { TILE, type ConstructibleKind, type Point } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { buildReadiness, siteCheck } from "@bac/simulation";
import { issue, view } from "../game/session";
import { enterTargeting, registerTargeting } from "./targeting";

/** Building being placed, if the player is choosing a site. */
let placing: ConstructibleKind | undefined;
/** Tile under the pointer while placing, for the preview. */
let hover: { tileX: number; tileY: number } | undefined;

function canPlaceNow(): boolean {
  return view.started && !view.paused && view.state.outcome === "playing";
}

export function placingBuilding(): ConstructibleKind | undefined {
  if (placing && !canPlaceNow()) placing = undefined;
  return placing;
}

export function hoveredTile(): { tileX: number; tileY: number } | undefined {
  return hover;
}

export function cancelPlacement(): void {
  placing = undefined;
}
registerTargeting("placement", cancelPlacement);

/** Starts or stops choosing a site for `kind`. */
export function togglePlacement(kind: ConstructibleKind): void {
  if (placing === kind) {
    cancelPlacement();
    view.message = "Construction cancelled.";
    return;
  }
  if (!canPlaceNow()) return;
  // Credits and cooldown are checked before choosing a site; the site later.
  const ready = buildReadiness(view.state, 0, kind);
  if (!ready.ok) {
    view.message = ready.reason;
    return;
  }
  enterTargeting("placement");
  hover = undefined;
  placing = kind;
  const landmark =
    kind === "refinery" ? "an active crystal deposit" : "your headquarters";
  view.message = `Choose a site for the ${DEFINITIONS[kind].name} near ${landmark}. Escape or right click cancels.`;
}

/** Tracks the pointer so the preview and status line follow it. */
export function updatePlacementHover(world: Point): void {
  const tileX = Math.floor(world.x / TILE),
    tileY = Math.floor(world.y / TILE);
  if (hover?.tileX === tileX && hover.tileY === tileY) return;
  hover = { tileX, tileY };
  const kind = placingBuilding();
  if (!kind) return;
  const site = siteCheck(view.state, 0, kind, tileX, tileY);
  view.message = site.ok
    ? `Left click to build the ${DEFINITIONS[kind].name}.`
    : site.reason;
}

/** Handles a battlefield click while placing; returns whether it was consumed. */
export function handlePlacementClick(
  button: number,
  dragged: boolean,
  destination: Point,
): boolean {
  const kind = placingBuilding();
  if (!kind) return false;
  if (button === 2) {
    cancelPlacement();
    view.message = "Construction cancelled.";
  } else if (button === 0 && !dragged) {
    if (
      issue({
        type: "build",
        buildingKind: kind,
        tileX: Math.floor(destination.x / TILE),
        tileY: Math.floor(destination.y / TILE),
      })
    ) {
      cancelPlacement();
      view.message = `${DEFINITIONS[kind].name} under construction.`;
    }
  }
  return true;
}
