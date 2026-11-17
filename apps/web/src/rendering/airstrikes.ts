import type Phaser from "phaser";
import type { GameState, PlayerId } from "@bac/shared";
import { aircraftColumn, airstrikeDrops } from "@bac/content";
import { airstrikeAim } from "../input/airstrike";
import type { AimedTile } from "../input/airstrike-footprint";
import { TILE_PIXELS } from "./metrics";
import { pointerWorld } from "./pointer-world";

type Graphics = Phaser.GameObjects.Graphics;

let drawnAim: readonly AimedTile[] = [];

/** The tiles the aiming preview outlined in the last rendered frame. */
export function drawnAirstrikeAim(): readonly AimedTile[] {
  return drawnAim;
}

/**
 * Outlines the tiles the airstrike being aimed would hit. The pointer is
 * converted again every frame in the view this frame draws (`pointerWorld`), so
 * the outline stays under the cursor while the camera pans or zooms, and it
 * leaves the map when the pointer leaves the battlefield. Only the local player
 * sees it.
 */
function drawAim(g: Graphics): void {
  const input = g.scene?.input;
  const camera = g.scene?.cameras?.main;
  const world =
    input && camera && input.isOver
      ? pointerWorld(camera, input.activePointer.x, input.activePointer.y)
      : undefined;
  const drawn: AimedTile[] = [];
  for (const tile of airstrikeAim(world)) {
    const x = tile.tileX * TILE_PIXELS,
      y = tile.tileY * TILE_PIXELS;
    g.fillStyle(0xffb754, 0.18);
    g.fillRect(x, y, TILE_PIXELS, TILE_PIXELS);
    g.lineStyle(2, 0xffb754, 0.95);
    g.strokeRect(x + 2, y + 2, TILE_PIXELS - 4, TILE_PIXELS - 4);
    drawn.push(tile);
  }
  drawnAim = drawn;
}

function drawAircraft(
  g: Graphics,
  x: number,
  y: number,
  owner: PlayerId,
): void {
  const team = owner === 0 ? 0x69accc : 0xd67a63;
  g.save()
    .translateCanvas(x, y)
    .scaleCanvas(owner === 0 ? 1 : -1, 1);
  // Swept wings and tailplane sit behind the long, light-edged fuselage.
  g.fillStyle(0x243538);
  g.fillTriangle(10, 0, -14, -24, -7, 0);
  g.fillTriangle(10, 0, -14, 24, -7, 0);
  g.fillStyle(team);
  g.fillTriangle(8, -2, -13, -22, -7, -6);
  g.fillTriangle(8, 2, -13, 22, -7, 6);
  g.fillTriangle(-14, 0, -25, -11, -22, 0);
  g.fillTriangle(-14, 0, -25, 11, -22, 0);
  g.fillStyle(0x34494d);
  g.fillEllipse(1, 0, 51, 12);
  g.fillStyle(0xc6d4c7);
  g.fillEllipse(2, -1, 47, 8);
  g.fillStyle(team);
  g.fillRect(-18, -4, 6, 7);
  g.fillStyle(0x263e49);
  g.fillEllipse(11, -1, 13, 6);
  g.fillStyle(0xc7edf4);
  g.fillEllipse(12, -2, 6, 2);
  g.restore();
}

export function drawAirstrikes(
  g: Graphics,
  state: GameState,
  interpolation: number,
): void {
  drawAim(g);
  for (const flight of state.airstrikes) {
    const age = state.tick - flight.startTick - 1 + interpolation;
    const groundY = (flight.tileY + 0.5) * TILE_PIXELS;
    const fallDirection = groundY < 2 * TILE_PIXELS ? -1 : 1;
    const planeY = groundY - fallDirection * 56;
    const planeX =
      aircraftColumn(flight.owner, state.map.width, age) * TILE_PIXELS;
    for (const drop of airstrikeDrops(flight, state.map.width)) {
      if (age < drop.releaseAge || age >= drop.impactAge) continue;
      const progress =
        (age - drop.releaseAge) / (drop.impactAge - drop.releaseAge);
      const x = (drop.tileX + 0.5) * TILE_PIXELS;
      const y = planeY + (groundY - planeY) * progress * progress;
      g.fillStyle(0xffb754, 0.9);
      g.fillTriangle(
        x - 2,
        y - 3 * fallDirection,
        x + 2,
        y - 3 * fallDirection,
        x,
        y - 12 * fallDirection,
      );
      g.fillStyle(0x283b40);
      g.fillEllipse(x, y, 7, 14);
      g.fillStyle(0xe2ddbb);
      g.fillEllipse(x, y + fallDirection, 4, 9);
    }
    drawAircraft(g, planeX, planeY, flight.owner);
  }
}
