import type Phaser from "phaser";
import { TILE, type GameState, type Point } from "@bac/shared";
import {
  RECON_ENDURANCE_TICKS,
  RECON_SIGHT,
  RECON_SPEED,
  tileCenter,
} from "@bac/content";
import { reconOrigin, reconWaypoints } from "../input/recon";
import { WORLD_TO_SCREEN as scale } from "./metrics";
import { pointerWorld } from "./pointer-world";

type Graphics = Phaser.GameObjects.Graphics;

/** Height a recon drone flies above its ground shadow, in pixels. */
const ALTITUDE = 22;
/** Team colours, bright enough to read on grass and over the clouds. */
const TEAM = { 0: 0xa9e2fa, 1: 0xffb39f } as const;
const OUT_OF_RANGE = 0xff6b5a;
const DARK = 0x14180f;

/** Distance a recon drone can fly before its endurance runs out. */
const MAX_FLIGHT = RECON_SPEED * RECON_ENDURANCE_TICKS;

const screen = (p: Point) => ({ x: p.x * scale, y: p.y * scale });

/**
 * Line widths and markers are drawn in world pixels; when the camera zooms
 * out they grow by up to 3x, so the route stays readable at "Fit map".
 */
let k = 1;

/**
 * Draws a route as a line with a dark under-stroke, solid while within the
 * drone's flying range and dashed red past it, so the player sees where the
 * pass would end before launching.
 */
function drawRoute(g: Graphics, points: Point[], color: number, alpha = 1) {
  let flown = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const reach = Math.max(0, Math.min(1, (MAX_FLIGHT - flown) / length));
    const mid = { x: a.x + (b.x - a.x) * reach, y: a.y + (b.y - a.y) * reach };
    const [sa, sm, sb] = [screen(a), screen(mid), screen(b)];
    if (reach > 0) {
      g.lineStyle(4 * k, DARK, 0.7 * alpha);
      g.lineBetween(sa.x, sa.y, sm.x, sm.y);
      g.lineStyle(2 * k, color, alpha);
      g.lineBetween(sa.x, sa.y, sm.x, sm.y);
    }
    if (reach < 1) {
      // Dashes past the drone's range.
      const dx = sb.x - sm.x,
        dy = sb.y - sm.y,
        total = Math.hypot(dx, dy);
      g.lineStyle(2 * k, OUT_OF_RANGE, alpha);
      for (let d = 0; d < total; d += 10 * k) {
        const t0 = d / total,
          t1 = Math.min(1, (d + 5 * k) / total);
        g.lineBetween(
          sm.x + dx * t0,
          sm.y + dy * t0,
          sm.x + dx * t1,
          sm.y + dy * t1,
        );
      }
    }
    flown += length;
  }
}

function drawWaypoint(g: Graphics, p: Point, color: number, index: number) {
  const s = screen(p);
  g.fillStyle(DARK, 0.75);
  g.fillCircle(s.x, s.y, 7 * k);
  g.lineStyle(2 * k, color, 1);
  g.strokeCircle(s.x, s.y, 7 * k);
  // One to four pips inside, so the order reads without text.
  g.fillStyle(color, 1);
  for (let i = 0; i <= index; i++)
    g.fillCircle(s.x + (i - index / 2) * 3 * k, s.y, 1.2 * k);
}

/** A small quadcopter: body, four rotors and a lens, over a ground shadow. */
function drawDrone(g: Graphics, p: Point, color: number) {
  const s = screen(p);
  g.fillStyle(DARK, 0.35);
  g.fillEllipse(s.x, s.y, 16 * k, 6 * k);
  const y = s.y - ALTITUDE * k;
  g.lineStyle(2 * k, DARK, 0.9);
  g.lineBetween(s.x - 8 * k, y - 5 * k, s.x + 8 * k, y + 5 * k);
  g.lineBetween(s.x - 8 * k, y + 5 * k, s.x + 8 * k, y - 5 * k);
  for (const [dx, dy] of [
    [-8, -5],
    [8, -5],
    [-8, 5],
    [8, 5],
  ] as const) {
    g.fillStyle(DARK, 0.8);
    g.fillCircle(s.x + dx * k, y + dy * k, 4 * k);
    g.lineStyle(1 * k, color, 0.9);
    g.strokeCircle(s.x + dx * k, y + dy * k, 4 * k);
  }
  g.fillStyle(color, 1);
  g.fillCircle(s.x, y, 4 * k);
  g.fillStyle(DARK, 1);
  g.fillCircle(s.x, y + k, 1.6 * k);
}

/**
 * Recon drones (#370): the route preview while planning, then every recon
 * drone the player can see, with its remaining route. The player's own drone
 * also shows the ring of its live sight.
 */
export function drawRecons(g: Graphics, state: GameState): void {
  const zoom = g.scene?.cameras?.main?.zoom ?? 1;
  k = Math.min(3, Math.max(1, 1 / zoom));
  const origin = reconOrigin();
  if (origin) {
    const placed = reconWaypoints().map((w) => tileCenter(w.tileX, w.tileY));
    const camera = g.scene?.cameras?.main;
    const input = g.scene?.input;
    const hover =
      input && camera && input.isOver
        ? pointerWorld(camera, input.activePointer.x, input.activePointer.y)
        : undefined;
    const points: Point[] = [origin, ...placed];
    if (hover)
      points.push(
        tileCenter(Math.floor(hover.x / TILE), Math.floor(hover.y / TILE)),
      );
    drawRoute(g, points, TEAM[0]);
    placed.forEach((p, i) => drawWaypoint(g, p, TEAM[0], i));
  }
  for (const recon of state.recons) {
    const color = TEAM[recon.owner];
    const rest = recon.route
      .slice(recon.leg)
      .map((w) => tileCenter(w.tileX, w.tileY));
    drawRoute(g, [recon, ...rest], color, 0.7);
    if (recon.owner === 0) {
      const s = screen(recon);
      g.lineStyle(1.5 * k, color, 0.55);
      g.strokeCircle(s.x, s.y, RECON_SIGHT * scale);
      g.fillStyle(color, 0.06);
      g.fillCircle(s.x, s.y, RECON_SIGHT * scale);
    }
    drawDrone(g, recon, color);
  }
}
