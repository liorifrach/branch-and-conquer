import type Phaser from "phaser";
import {
  TICKS_PER_SECOND,
  TILE,
  type GameState,
  type Point,
} from "@bac/shared";
import {
  DEFINITIONS,
  IRON_CURTAIN_RADIUS,
  IRON_CURTAIN_TICKS,
} from "@bac/content";
import { ironCurtainTicksLeft } from "@bac/simulation";
import { ironCurtainAim } from "../input/iron-curtain";
import { TILE_PIXELS, WORLD_TO_SCREEN } from "./metrics";
import { pointerWorld } from "./pointer-world";
import { dashedCircle } from "./smoke-screens";

type Graphics = Phaser.GameObjects.Graphics;

/** A protected entity as drawn in the last frame, for browser tests. */
export interface DrawnIronCurtain {
  id: number;
  /** Fraction of its protection left, 1 when just cast. */
  left: number;
}

let drawn: DrawnIronCurtain[] = [];
let drawnAim: { tileX: number; tileY: number } | undefined;

/** The entities drawn glowing in the last rendered frame (#810). */
export function drawnIronCurtains(): readonly DrawnIronCurtain[] {
  return drawn;
}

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
 * Iron Curtains (#810), public to both players. A ring spreads over the
 * circle as it is cast; then every protected unit and building glows red,
 * with an arc that shrinks as its time runs out, so it reads without colour
 * and follows the unit wherever it goes. Then the local aiming preview.
 * Purely presentational.
 */
export function drawIronCurtains(
  g: Graphics,
  state: Readonly<GameState>,
  previous: ReadonlyMap<number, Point>,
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
  drawn = [];
  const left = [0, 1].map(
    (owner) => ironCurtainTicksLeft(state, owner as 0 | 1) / IRON_CURTAIN_TICKS,
  );
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time / 3);
  for (const entity of state.entities) {
    if (!entity.ironCurtain || entity.health <= 0) continue;
    const share = left[entity.owner]!;
    if (share <= 0) continue;
    const start = previous.get(entity.id) ?? entity;
    const x = (start.x + (entity.x - start.x) * blend) * WORLD_TO_SCREEN;
    const y = (start.y + (entity.y - start.y) * blend) * WORLD_TO_SCREEN;
    const r = Math.max(
      12,
      DEFINITIONS[entity.kind].radius * WORLD_TO_SCREEN + 5,
    );
    g.fillStyle(CRIMSON, 0.16 + 0.12 * pulse);
    g.fillCircle(x, y, r);
    g.lineStyle(2, CRIMSON, 0.95);
    g.strokeCircle(x, y, r);
    // Time left: a light arc from the top, clockwise, shrinking to nothing.
    g.lineStyle(2, 0xffd6d6, 0.95);
    g.beginPath();
    g.arc(x, y, r + 3, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
    g.strokePath();
    drawn.push({ id: entity.id, left: share });
  }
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
