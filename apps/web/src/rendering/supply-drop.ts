import type Phaser from "phaser";
import type { GameState } from "@bac/shared";
import { SUPPLY_DROP } from "@bac/content";
import { TILE_PIXELS, WORLD_TO_SCREEN } from "./metrics";

const CRATE_GOLD = 0xffcf5a;
const CRATE_DARK = 0x3a2a12;
const TEAM = { 0: 0x73c8f5, 1: 0xf57d68 } as const;
let reducedMotion: MediaQueryList | undefined;

/**
 * The announced landing marker, or the landed crate with its capture ring
 * and the holder's progress arc. Presentation only: the pulse follows the
 * simulation tick and stops when reduced motion is requested.
 */
export function drawSupplyDrop(
  g: Phaser.GameObjects.Graphics,
  state: Readonly<GameState>,
): void {
  const drop = state.supplyDrop;
  if (!drop) return;
  reducedMotion ??= window.matchMedia("(prefers-reduced-motion: reduce)");
  const x = (drop.tileX + 0.5) * TILE_PIXELS,
    y = (drop.tileY + 0.5) * TILE_PIXELS;
  const radius = SUPPLY_DROP.radius * WORLD_TO_SCREEN;
  const pulse = reducedMotion.matches
    ? 0
    : (Math.sin((state.tick / 20) * Math.PI) + 1) / 2;
  if (state.tick < drop.landTick) {
    // Landing target: capture ring, a filled disc and crosshair at the centre.
    g.lineStyle(2, CRATE_GOLD, 0.55 + 0.3 * pulse);
    g.strokeCircle(x, y, radius);
    g.fillStyle(CRATE_DARK, 0.75);
    g.fillCircle(x, y, 17);
    g.lineStyle(3, CRATE_GOLD, 1);
    g.strokeCircle(x, y, 17 + 3 * pulse);
    g.lineBetween(x - 26, y, x - 9, y);
    g.lineBetween(x + 9, y, x + 26, y);
    g.lineBetween(x, y - 26, x, y - 9);
    g.lineBetween(x, y + 9, x, y + 26);
    g.fillStyle(CRATE_GOLD, 1);
    g.fillCircle(x, y, 4);
    return;
  }
  // Capture ring with the holder's progress arc, clockwise from the top.
  g.fillStyle(CRATE_GOLD, 0.1);
  g.fillCircle(x, y, radius);
  g.lineStyle(2, CRATE_GOLD, 0.8);
  g.strokeCircle(x, y, radius);
  if (drop.holder !== null && drop.progress > 0) {
    const start = -Math.PI / 2;
    g.lineStyle(5, TEAM[drop.holder], 1);
    g.beginPath();
    g.arc(
      x,
      y,
      radius,
      start,
      start + (2 * Math.PI * drop.progress) / SUPPLY_DROP.captureTicks,
    );
    g.strokePath();
  }
  // The crate: a gold box with dark straps.
  const half = 13 + pulse;
  g.fillStyle(0x000000, 0.35);
  g.fillRect(x - half + 3, y - half + 4, 2 * half, 2 * half);
  g.fillStyle(CRATE_GOLD, 1);
  g.fillRect(x - half, y - half, 2 * half, 2 * half);
  g.lineStyle(3, CRATE_DARK, 1);
  g.strokeRect(x - half, y - half, 2 * half, 2 * half);
  g.lineBetween(x - half, y, x + half, y);
  g.lineBetween(x, y - half, x, y + half);
}
