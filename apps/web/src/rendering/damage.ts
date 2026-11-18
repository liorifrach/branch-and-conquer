import type Phaser from "phaser";
import type { Entity } from "@bac/shared";
import { PRESENTATION } from "../art/presentation";
import { entitySheet } from "../art/units3d";

/** Darkens a badly damaged sprite, as if scorched. */
const SCORCHED_TINT = 0x9a8f84;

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

function flame(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  height: number,
): void {
  g.fillStyle(0xff7a33, 0.85);
  g.fillTriangle(x - height * 0.35, y, x + height * 0.35, y, x, y - height);
  g.fillStyle(0xffd36e, 0.95);
  g.fillTriangle(
    x - height * 0.18,
    y,
    x + height * 0.18,
    y,
    x,
    y - height * 0.6,
  );
}

/**
 * Tints the sprite and draws burnt patches, small flames and a smoke wisp
 * on a badly damaged entity, or clears the tint when it is not (after a
 * repair, for example). Positions come from the entity id and the tick, not randomness.
 * With reduced motion the flames are still and no smoke rises.
 */
export function drawDamage(
  g: Phaser.GameObjects.Graphics,
  sprite: Phaser.GameObjects.Image,
  entity: Entity,
  x: number,
  y: number,
  tick: number,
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
    centerY = sheet ? y - sheet.height * 0.45 : y,
    spread = size * 0.24,
    base = Math.max(10, size * 0.2);
  // Dark burnt patches on the hull or walls.
  for (let i = 0; i < 3; i++) {
    const angle = entity.id * 2.7 + i * 2.4;
    g.fillStyle(0x221d18, 0.55);
    g.fillEllipse(
      x + Math.cos(angle) * spread * 0.9,
      centerY + Math.sin(angle) * spread * 0.45,
      size * 0.16,
      size * 0.09,
    );
  }
  for (let i = 0; i < 3; i++) {
    const angle = entity.id * 1.3 + i * 2.1,
      fx = x + Math.cos(angle) * spread,
      fy = centerY + Math.sin(angle) * spread * 0.5,
      flicker = reduced ? 1 : 0.8 + 0.25 * Math.sin(tick * 0.9 + i * 2.3);
    flame(g, fx, fy, base * flicker * (i === 0 ? 1.2 : 1));
  }
  if (reduced) return;
  for (let wisp = 0; wisp < 2; wisp++) {
    const phase = ((tick + entity.id * 7 + wisp * 20) % 40) / 40;
    g.fillStyle(0x5f635d, 0.45 * (1 - phase));
    g.fillCircle(
      x + Math.sin(phase * 3 + wisp) * 5,
      centerY - base - phase * size * 0.6,
      4 + phase * 9,
    );
  }
}
