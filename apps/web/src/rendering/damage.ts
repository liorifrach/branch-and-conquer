import type Phaser from "phaser";
import type { Entity } from "@bac/shared";
import { PRESENTATION } from "../art/presentation";
import { entitySheet } from "../art/units3d";

type Graphics = Phaser.GameObjects.Graphics;

/** Scorched top of a badly damaged sprite. */
const SCORCHED = 0x6f665e;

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
/**
 * Fire light, drawn with additive blending so it brightens what is under it
 * instead of covering it. It sits just under the overlay layer (depth 10000),
 * so health bars and markers stay on top. Created on first use.
 */
let light: Graphics | undefined;

/** Ids of the entities drawn with damage in the last frame (for checks). */
export function drawnDamage(): readonly number[] {
  return drawn;
}

/** Call once per frame before the entities are drawn. */
export function beginDamageFrame(): void {
  drawn = drawing;
  drawing = [];
  light?.clear();
}

function lightLayer(g: Graphics): Graphics {
  // A restarted scene destroys its game objects; make a new layer then.
  if (!light?.scene || light.scene !== g.scene)
    light = g.scene.add.graphics().setDepth(9999).setBlendMode("ADD");
  return light;
}

/** A stable pseudo-random number in [0, 1) for a seed: no `Math.random`. */
function hash(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * A soft disc: stacked circles, each adding a little opacity, so the edge
 * fades out like a radial gradient instead of ending in a hard line.
 */
function soft(
  g: Graphics,
  x: number,
  y: number,
  radius: number,
  color: number,
  alpha: number,
  rings = 5,
): void {
  for (let ring = 0; ring < rings; ring++) {
    g.fillStyle(color, alpha / rings);
    g.fillCircle(x, y, radius * (1 - (ring / rings) * 0.75));
  }
}

/** A tongue of flame: round at its base, narrowing and swaying to a tip. */
function tongue(
  g: Graphics,
  x: number,
  y: number,
  height: number,
  width: number,
  sway: number,
): void {
  const steps = 8,
    left: { x: number; y: number }[] = [],
    right: { x: number; y: number }[] = [];
  for (let step = 0; step <= steps; step++) {
    const t = step / steps,
      base = t < 0.2 ? 0.7 + t * 1.5 : 1,
      half = width * Math.sin(Math.PI * (0.5 + 0.5 * t)) ** 0.7 * base,
      offset = sway * t * t,
      py = y - height * t;
    left.push({ x: x - half + offset, y: py });
    right.unshift({ x: x + half + offset, y: py });
  }
  // Phaser reads only x and y of each point.
  g.fillPoints([...left, ...right] as Phaser.Math.Vector2[], true);
}

/** Flame colors from the outer edge to the white-hot core. */
const FLAME = [
  { color: 0x9c260c, alpha: 0.88, scale: 1 },
  { color: 0xe4511a, alpha: 0.92, scale: 0.78 },
  { color: 0xf7a23a, alpha: 0.95, scale: 0.55 },
  { color: 0xfff1c4, alpha: 1, scale: 0.3 },
];

interface Spot {
  x: number;
  y: number;
  /** Flame height in pixels. */
  height: number;
  seed: number;
}

/**
 * A breach in the armor under a fire: a ragged dark hole with a glowing rim,
 * mostly hidden by the flames.
 */
function breach(g: Graphics, spot: Spot): void {
  const points: { x: number; y: number }[] = [],
    radius = spot.height * 0.24;
  for (let corner = 0; corner < 7; corner++) {
    const angle = (corner / 7) * Math.PI * 2,
      r = radius * (0.65 + hash(spot.seed + corner) * 0.5);
    points.push({
      x: spot.x + Math.cos(angle) * r,
      y: spot.y + Math.sin(angle) * r * 0.55,
    });
  }
  g.fillStyle(0x0d0907, 0.9);
  g.fillPoints(points as Phaser.Math.Vector2[], true);
  g.lineStyle(1, 0xff7a24, 0.8);
  g.strokePoints(points as Phaser.Math.Vector2[], true);
}

function fire(
  g: Graphics,
  add: Graphics,
  spot: Spot,
  time: number,
  reduced: boolean,
): void {
  const { x, y, seed } = spot,
    pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 1.1 + seed);
  // Light on the ground and the hull around the fire.
  soft(
    add,
    x,
    y - spot.height * 0.3,
    spot.height * 1.8,
    0xff5a14,
    0.16 * pulse,
    6,
  );
  soft(
    add,
    x,
    y - spot.height * 0.35,
    spot.height * 0.7,
    0xffa040,
    0.16 * pulse,
    4,
  );
  // Several licks of flame, each with its own height and rhythm.
  for (let lick = 0; lick < 3; lick++) {
    const s = seed + lick * 5.7,
      offset = (lick - 1) * spot.height * 0.22 + (hash(s) - 0.5) * 3,
      flicker = reduced
        ? 0.9
        : 0.7 +
          0.18 * Math.sin(time * (1.3 + hash(s + 1)) + s) +
          0.12 * Math.sin(time * 3.1 + s * 2),
      h = spot.height * (lick === 1 ? 1 : 0.68) * flicker,
      sway = reduced ? 0 : Math.sin(time * 0.6 + s) * spot.height * 0.3;
    for (const layer of FLAME) {
      g.fillStyle(layer.color, layer.alpha);
      tongue(
        g,
        x + offset,
        y,
        h * layer.scale,
        h * 0.3 * layer.scale,
        sway * layer.scale,
      );
    }
    // The hot core also adds light, so it glows instead of looking painted.
    add.fillStyle(0xffd27a, 0.35);
    tongue(add, x + offset, y, h * 0.45, h * 0.14, sway * 0.45);
  }
  if (reduced) return;
  // A few embers that rise, drift and fade.
  for (let ember = 0; ember < 3; ember++) {
    const phase = (time * 0.035 + hash(seed + ember * 7)) % 1,
      ex =
        x +
        (hash(seed + ember) - 0.5) * spot.height * 0.7 +
        Math.sin(phase * 7 + ember) * 3 +
        phase * 6,
      ey = y - spot.height * 0.6 - phase * spot.height * 2.4;
    add.fillStyle(0xffc060, 0.9 * (1 - phase));
    add.fillCircle(ex, ey, 1.2 * (1 - phase) + 0.5);
  }
}

/**
 * Soft smoke that leaves a fire dark and dense, then spreads, lightens and
 * drifts with the wind (to the right) as it rises.
 */
function smoke(g: Graphics, spot: Spot, size: number, time: number): void {
  const puffs = 9;
  for (let puff = 0; puff < puffs; puff++) {
    const phase = (time * 0.016 + puff / puffs + hash(spot.seed) * 0.3) % 1,
      fadeIn = Math.min(1, phase * 5),
      grey = Math.round(0x22 + phase * 0x50),
      shade = (grey << 16) | (grey << 8) | (grey - 4);
    soft(
      g,
      spot.x +
        phase * phase * size * 0.35 +
        Math.sin(phase * 4 + spot.seed) * spot.height * 0.2,
      spot.y - spot.height * 0.8 - phase * size * 0.9,
      spot.height * 0.45 + phase * spot.height * 1.4,
      shade,
      0.55 * (1 - phase) * fadeIn,
      3,
    );
  }
}

/** Cracks in the armor, glowing where they reach a fire. */
function cracks(
  g: Graphics,
  add: Graphics,
  x: number,
  y: number,
  size: number,
  seed: number,
): void {
  for (let crack = 0; crack < 3; crack++) {
    const s = seed * 31 + crack * 17;
    let cx = x + (hash(s) - 0.5) * size * 0.45,
      cy = y + (hash(s + 1) - 0.5) * size * 0.24,
      angle = hash(s + 2) * Math.PI * 2;
    soft(g, cx, cy, size * 0.12, 0x15100c, 0.4, 3);
    const points = [{ x: cx, y: cy }];
    for (let segment = 0; segment < 4; segment++) {
      angle += (hash(s + 3 + segment) - 0.5) * 1.5;
      const length = size * (0.035 + hash(s + 9 + segment) * 0.045);
      cx += Math.cos(angle) * length;
      cy += Math.sin(angle) * length * 0.6;
      points.push({ x: cx, y: cy });
    }
    g.lineStyle(Math.max(1, size * 0.016), 0x0f0b08, 0.95);
    g.strokePoints(points as Phaser.Math.Vector2[]);
    // A faint ember glow along the first part of the crack.
    add.lineStyle(Math.max(1, size * 0.008), 0xff7a2a, 0.5);
    add.strokePoints(points.slice(0, 3) as Phaser.Math.Vector2[]);
  }
}

/**
 * Draws a badly damaged entity scorched, cracked and burning: fires break
 * out of breaches in its armor, light up the ground and its lower half, throw
 * embers and send up soft smoke. Larger entities burn in more places.
 * Otherwise it clears the tint (after a repair, for example). `time` is the
 * tick plus the frame's interpolation, so the fire moves smoothly between
 * ticks. With reduced motion the fire is still, without embers or smoke.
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
  const add = lightLayer(g),
    sheet = entitySheet(entity.kind),
    // The visible body: a large baked frame (the Headquarters) has wide
    // empty margins, so it is capped; vehicle frames match their body.
    size = Math.min(
      sheet?.displaySize ?? PRESENTATION[entity.kind].displaySize,
      140,
    ),
    // A baked vehicle stands on its position; a flat sprite is centered on it.
    centerY = sheet ? y - sheet.height * 0.45 : y,
    fires = size >= 110 ? 4 : size >= 60 ? 3 : 2,
    height = Math.min(26, Math.max(13, size * 0.22)),
    seed = entity.id * 7.31,
    glow = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.3 + seed);
  // Scorched on top, lit warm from below by its own fire.
  const warm = (0x96 << 16) | (Math.round(0x74 + glow * 0x10) << 8) | 0x60;
  sprite.setTint(SCORCHED, SCORCHED, warm, warm);
  cracks(g, add, x, centerY, size, seed);
  const spots: Spot[] = Array.from({ length: fires }, (_, i) => ({
    x: x + (hash(seed + i * 3) - 0.5) * size * 0.5,
    y: centerY + (hash(seed + i * 3 + 1) - 0.5) * size * 0.2,
    height: height * (0.8 + hash(seed + i * 3 + 2) * 0.4),
    seed: seed + i * 11,
  }));
  for (const spot of spots) breach(g, spot);
  if (!reduced)
    for (const spot of spots.slice(0, 2)) smoke(g, spot, size, time);
  for (const spot of [...spots].sort((a, b) => a.y - b.y))
    fire(g, add, spot, time, reduced);
}
