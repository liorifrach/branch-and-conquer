import type Phaser from "phaser";
import { TICKS_PER_SECOND, TILE, type GameState } from "@bac/shared";
import { IRON_CURTAIN_RADIUS } from "@bac/content";
import { ironCurtainAim } from "../input/iron-curtain";
import { TILE_PIXELS } from "./metrics";
import { pointerWorld } from "./pointer-world";
import { dashedCircle } from "./smoke-screens";
import { publishIronCurtains } from "./iron-curtain-tint";

type Graphics = Phaser.GameObjects.Graphics;

let drawnAim: { tileX: number; tileY: number } | undefined;

/** The tile the aiming preview circled in the last rendered frame. */
export function drawnIronCurtainAim():
  { tileX: number; tileY: number } | undefined {
  return drawnAim;
}

const RADIUS = (IRON_CURTAIN_RADIUS / TILE) * TILE_PIXELS;
const CRIMSON = 0xe0323c;
/** The cast's ring spreads out over its first second. */
const FLASH_TICKS = TICKS_PER_SECOND;
/**
 * Iron Curtains (#810), public to both players: a ring spreads over the
 * circle as it is cast, then the local aiming preview. The protected units
 * and buildings themselves are painted red by the entity renderer, which
 * runs first; this publishes the ones it painted. Purely presentational.
 */
export function drawIronCurtains(
  g: Graphics,
  state: Readonly<GameState>,
  blend: number,
): void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const time = state.tick + blend;
  for (const curtain of state.ironCurtains) {
    const age = (time - curtain.startTick) / FLASH_TICKS;
    if (age < 0 || age >= 1) continue;
    const cx = (curtain.tileX + 0.5) * TILE_PIXELS,
      cy = (curtain.tileY + 0.5) * TILE_PIXELS;
    g.fillStyle(CRIMSON, 0.25 * (1 - age));
    g.fillCircle(cx, cy, RADIUS * (reduced ? 1 : age));
    g.lineStyle(3, CRIMSON, 1 - age);
    g.strokeCircle(cx, cy, RADIUS);
  }
  publishIronCurtains();
  const input = g.scene?.input;
  const camera = g.scene?.cameras?.main;
  const world =
    input && camera && input.isOver
      ? pointerWorld(camera, input.activePointer.x, input.activePointer.y)
      : undefined;
  drawnAim = ironCurtainAim(world);
  if (drawnAim)
    dashedCircle(
      g,
      (drawnAim.tileX + 0.5) * TILE_PIXELS,
      (drawnAim.tileY + 0.5) * TILE_PIXELS,
      RADIUS,
      0xff7a7a,
      1,
    );
}
