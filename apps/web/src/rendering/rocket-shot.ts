import type Phaser from "phaser";
import type { Point } from "@bac/shared";

/** Ticks the rocket's smoke trail stays on screen. */
const TRAIL = 12;
/** Ticks the impact burst stays on screen. */
const IMPACT = 10;

/**
 * A rocket for a shot that has already resolved: damage lands on the firing
 * tick, so the straight smoke trail and the impact burst both start at that
 * tick (age 0) and fade out. With reduced motion the trail is a single static
 * line and the burst does not grow.
 */
export function drawRocketShot(
  g: Phaser.GameObjects.Graphics,
  from: Point,
  to: Point,
  age: number,
  reduced: boolean,
): void {
  if (age < 0 || age >= Math.max(TRAIL, IMPACT)) return;
  if (age < TRAIL) {
    const fade = 1 - age / TRAIL;
    g.lineStyle(reduced ? 3 : 5, 0x8a8a80, 0.45 * fade);
    g.lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(2, 0xffb070, 0.9 * fade);
    g.lineBetween(from.x, from.y, to.x, to.y);
  }
  if (age < IMPACT) {
    const fade = 1 - age / IMPACT;
    g.fillStyle(0xff9a4a, 0.85 * fade);
    g.fillCircle(to.x, to.y, reduced ? 9 : 6 + age * 1.4);
    g.lineStyle(2, 0xffe0a8, fade);
    g.strokeCircle(to.x, to.y, reduced ? 12 : 9 + age * 1.8);
  }
}
