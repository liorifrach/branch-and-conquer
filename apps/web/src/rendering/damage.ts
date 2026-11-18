import type Phaser from "phaser";
import type { Entity } from "@bac/shared";
import { PRESENTATION } from "../art/presentation";
import { entitySheet } from "../art/units3d";

type Graphics = Phaser.GameObjects.Graphics;

/** Darkens a badly damaged sprite, as if scorched. */
const SCORCHED_TINT = 0x8c8076;

/**
 * True when an entity should be drawn with battle damage: a kind with
 * `damageMarks`, finished (not a construction site), alive and at one third
 * of its maximum health or less.
 */
export function showsDamage(
  entity: Pick<Entity, "kind" | "health" | "maxHealth" | "construction">,
): boolean {
  return (
    !!PRESENTATION[entity.kind].damageMarks &&
    entity.construction <= 0 &&
    entity.health > 0 &&
    entity.health * 3 <= entity.maxHealth
  );
}

let drawn: number[] = [];
let drawing: number[] = [];

/** Ids of the entities drawn with damage in the last frame (for checks). */
export function drawnDamage(): readonly number[] {
  return drawn;
}

/** Call once per frame before the entities are drawn. */
export function beginDamageFrame(): void {
  drawn = drawing;
  drawing = [];
}

/** A stable pseudo-random number in [0, 1) for a seed: no `Math.random`. */
function hash(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** Flame layers from the dark outer edge to the white-hot core. */
const FLAME_LAYERS = [
  { color: 0xa82a16, alpha: 0.85, scale: 1 },
  { color: 0xf0561c, alpha: 0.9, scale: 0.8 },
  { color: 0xffa53a, alpha: 0.95, scale: 0.58 },
  { color: 0xfff1b8, alpha: 1, scale: 0.32 },
];

/**
 * One tongue of flame: wide and round at its base, narrowing to a tip that
 * sways more than the base, so it reads as moving fire.
 */
function tongue(
  g: Graphics,
  x: number,
  y: number,
  height: number,
  width: number,
  sway: number,
): void {
  const steps = 8,
    left: Phaser.Types.Math.Vector2Like[] = [],
    right: Phaser.Types.Math.Vector2Like[] = [];
  for (let step = 0; step <= steps; step++) {
    const t = step / steps,
      base = t < 0.2 ? 0.75 + t * 1.25 : 1,
      half = width * Math.sin(Math.PI * (0.5 + 0.5 * t)) ** 0.6 * base,
      offset = sway * t * t,
      py = y - height * t;
    left.push({ x: x - half + offset, y: py });
    right.unshift({ x: x + half + offset, y: py });
  }
  // Phaser reads only x and y of each point.
  g.fillPoints([...left, ...right] as Phaser.Math.Vector2[], true);
}

function fire(
  g: Graphics,
  x: number,
  y: number,
  height: number,
  seed: number,
  time: number,
  reduced: boolean,
): void {
  const flicker = reduced
      ? 1
      : 0.82 +
        0.12 * Math.sin(time * 0.9 + seed) +
        0.08 * Math.sin(time * 2.3 + seed * 3),
    h = height * flicker,
    sway = reduced ? 0 : Math.sin(time * 0.45 + seed * 5) * height * 0.35;
  // A warm glow on the ground and the hull around the fire.
  g.fillStyle(0xff6a1f, 0.1 + (reduced ? 0 : 0.04 * Math.sin(time + seed)));
  g.fillCircle(x, y - h * 0.25, h * 1.5);
  g.fillStyle(0xffa040, 0.14);
  g.fillCircle(x, y - h * 0.2, h * 0.85);
  for (const layer of FLAME_LAYERS) {
    g.fillStyle(layer.color, layer.alpha);
    tongue(
      g,
      x,
      y,
      h * layer.scale,
      h * 0.42 * layer.scale,
      sway * layer.scale,
    );
  }
  // A smaller second tongue beside the main one.
  const side = hash(seed + 4) > 0.5 ? 1 : -1;
  for (const layer of FLAME_LAYERS.slice(0, 3)) {
    g.fillStyle(layer.color, layer.alpha);
    tongue(
      g,
      x + side * h * 0.3,
      y + 1,
      h * 0.62 * layer.scale,
      h * 0.26 * layer.scale,
      -sway * 0.7 * layer.scale,
    );
  }
  if (reduced) return;
  // Embers that fly up and fade.
  for (let ember = 0; ember < 4; ember++) {
    const phase = (time * 0.04 + hash(seed + ember * 7)) % 1,
      ex =
        x +
        (hash(seed + ember) - 0.5) * h * 0.9 +
        Math.sin(phase * 6 + ember) * 4,
      ey = y - h * 0.5 - phase * h * 2.6;
    g.fillStyle(phase < 0.5 ? 0xffe08a : 0xff8a3a, 1 - phase);
    g.fillCircle(ex, ey, 1.6 * (1 - phase) + 0.6);
  }
}

/** A column of smoke that rises from a fire, grows and drifts away. */
function smoke(
  g: Graphics,
  x: number,
  y: number,
  height: number,
  size: number,
  seed: number,
  time: number,
): void {
  const puffs = 7;
  for (let puff = 0; puff < puffs; puff++) {
    const phase = (time * 0.018 + puff / puffs + hash(seed) * 0.3) % 1,
      fadeIn = Math.min(1, phase * 6),
      shade = phase < 0.4 ? 0x2b2825 : phase < 0.7 ? 0x45423e : 0x67645f;
    g.fillStyle(shade, 0.5 * (1 - phase) * fadeIn);
    g.fillCircle(
      x + phase * size * 0.22 + Math.sin(phase * 5 + seed) * height * 0.25,
      y - height * 0.9 - phase * size * 0.95,
      height * 0.3 + phase * height * 1.1,
    );
  }
}

/** Jagged cracks with soot around them, fixed per entity. */
function cracks(
  g: Graphics,
  x: number,
  y: number,
  size: number,
  seed: number,
): void {
  for (let crack = 0; crack < 3; crack++) {
    const s = seed * 31 + crack * 17;
    let cx = x + (hash(s) - 0.5) * size * 0.5,
      cy = y + (hash(s + 1) - 0.5) * size * 0.26,
      angle = hash(s + 2) * Math.PI * 2;
    g.fillStyle(0x1b1612, 0.32);
    g.fillEllipse(cx, cy, size * 0.2, size * 0.11);
    g.lineStyle(Math.max(1.2, size * 0.022), 0x120e0b, 0.9);
    g.beginPath();
    g.moveTo(cx, cy);
    for (let segment = 0; segment < 4; segment++) {
      angle += (hash(s + 3 + segment) - 0.5) * 1.6;
      const length = size * (0.04 + hash(s + 9 + segment) * 0.05);
      cx += Math.cos(angle) * length;
      cy += Math.sin(angle) * length * 0.6;
      g.lineTo(cx, cy);
    }
    g.strokePath();
  }
}

/**
 * Draws a badly damaged entity scorched, cracked and burning, with embers
 * and a column of smoke; larger entities burn in more places. Otherwise it
 * clears the tint (after a repair, for example). `time` is the tick plus the
 * frame's interpolation, so the fire moves smoothly between ticks. With
 * reduced motion the cracks, glow and flames are still, without embers or
 * rising smoke.
 */
export function drawDamage(
  g: Graphics,
  sprite: Phaser.GameObjects.Image,
  entity: Entity,
  x: number,
  y: number,
  time: number,
): void {
  if (!showsDamage(entity)) {
    if (sprite.isTinted) sprite.clearTint();
    return;
  }
  // Read only for a damaged entity, and safe where there is no window.
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  drawing.push(entity.id);
  sprite.setTint(SCORCHED_TINT);
  const sheet = entitySheet(entity.kind),
    size = sheet?.displaySize ?? PRESENTATION[entity.kind].displaySize,
    // A baked vehicle stands on its position; a flat sprite is centered on it.
    centerY = sheet ? y - sheet.height * 0.4 : y,
    fires = size >= 120 ? 4 : size >= 70 ? 3 : 2,
    height = Math.max(14, size * 0.26),
    seed = entity.id * 7.31;
  cracks(g, x, centerY, size, seed);
  const spots = Array.from({ length: fires }, (_, i) => ({
    x: x + (hash(seed + i * 3) - 0.5) * size * 0.5,
    y: centerY + (hash(seed + i * 3 + 1) - 0.4) * size * 0.28,
    height: height * (0.75 + hash(seed + i * 3 + 2) * 0.45),
    seed: seed + i * 11,
  }));
  if (!reduced)
    for (const spot of spots.slice(0, 2))
      smoke(g, spot.x, spot.y, spot.height, size, spot.seed, time);
  // Lower fires are drawn last, so they overlap the ones behind them.
  for (const spot of [...spots].sort((a, b) => a.y - b.y))
    fire(g, spot.x, spot.y, spot.height, spot.seed, time, reduced);
}
