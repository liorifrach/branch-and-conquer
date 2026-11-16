import type Phaser from "phaser";
import type { GameState, Point } from "@bac/shared";
import { entityTexture } from "../art";
import { DEFINITIONS, HARVEST_CAPACITY } from "@bac/content";
import { PRESENTATION } from "../art/presentation";
import { WORLD_TO_SCREEN as scale } from "./metrics";
import { entitySheet, sheetFrame, sheetTexture } from "../art/units3d";
import { isBuilding } from "@bac/simulation";
import { drawBarrel, drawConstruction, drawRepair } from "./buildings";
import { drawHealAura, drawHealerBadge } from "./heal-aura";
export class EntityRenderer {
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  constructor(private readonly scene: Phaser.Scene) {}
  render(
    state: GameState,
    selectedIds: readonly number[],
    previousPositions: ReadonlyMap<number, Point>,
    interpolation: number,
    g: Phaser.GameObjects.Graphics,
    ground: Phaser.GameObjects.Graphics,
  ): void {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const current = new Set(state.entities.map((e) => e.id));
    for (const [id, sprite] of this.sprites)
      if (!current.has(id)) {
        sprite.destroy();
        this.sprites.delete(id);
      }
    for (const entity of state.entities) {
      // Pre-rendered 3D sprites use one frame per direction instead of rotating.
      const sheet = entitySheet(entity.kind);
      let sprite = this.sprites.get(entity.id);
      if (!sprite) {
        sprite = this.scene.add.image(
          0,
          0,
          sheet
            ? sheetTexture(entity.kind, entity.owner)
            : entityTexture(entity.kind, entity.owner),
        );
        if (sheet) sprite.setOrigin(sheet.origin.x, sheet.origin.y);
        this.sprites.set(entity.id, sprite);
      }
      const previous = previousPositions.get(entity.id) ?? entity;
      const x = (previous.x + (entity.x - previous.x) * interpolation) * scale,
        y = (previous.y + (entity.y - previous.y) * interpolation) * scale;
      const size = sheet?.displaySize ?? PRESENTATION[entity.kind].displaySize;
      sprite.setPosition(x, y).setDisplaySize(size, size).setDepth(y);
      if (sheet) sprite.setFrame(sheetFrame(entity.kind, entity.facing));
      else if (!isBuilding(entity)) sprite.setRotation(entity.facing);
      // Sites under construction are drawn faded until they become active.
      sprite.setAlpha(entity.construction > 0 ? 0.55 : 1);
      drawHealAura(ground, state, entity, x, y, interpolation, reduced);
      drawHealerBadge(g, entity, x, y - (sheet ? sheet.height : 20));
      drawBarrel(g, entity, x, y, state.tick);
      drawConstruction(g, entity, x, y);
      drawRepair(g, entity, x, y);
      const selected = selectedIds.includes(entity.id);
      const radius = PRESENTATION[entity.kind].selectionRadius;
      if (selected) {
        g.lineStyle(1.5, 0xbad787, 0.9);
        // A baked sprite is anchored at its position; flat sprites are centered on it.
        const ringY = sheet ? y : y + radius * 0.35;
        g.strokeEllipse(x, ringY, radius * 2, radius * 0.85);
        g.fillStyle(0xd1e6a4, 0.9);
        g.fillCircle(x, ringY + radius * 0.43, 2);
        if (
          entity.order.type === "move" ||
          entity.order.type === "attack-move"
        ) {
          g.lineStyle(1, 0xbad787, 0.25);
          g.lineBetween(
            x,
            y,
            entity.order.destination.x * scale,
            entity.order.destination.y * scale,
          );
        }
      }
      if (selected || entity.health < entity.maxHealth || isBuilding(entity)) {
        const width =
            entity.kind === "headquarters" ? 58 : isBuilding(entity) ? 32 : 27,
          barY =
            y -
            (sheet
              ? sheet.height + 6
              : entity.kind === "headquarters"
                ? 53
                : isBuilding(entity)
                  ? 30
                  : 20);
        g.fillStyle(0x0a1715, 0.9);
        g.fillRect(x - width / 2 - 1, barY - 1, width + 2, 5);
        g.fillStyle(entity.owner === 0 ? 0x89c9de : 0xf18c78);
        g.fillRect(
          x - width / 2,
          barY,
          width * Math.max(0, entity.health / entity.maxHealth),
          3,
        );
      }
      if (DEFINITIONS[entity.kind].behavior === "harvest" && entity.cargo > 0) {
        g.fillStyle(0xd9e895);
        g.fillRect(x - 12, y + 23, (24 * entity.cargo) / HARVEST_CAPACITY, 2);
      }
    }
  }
  reset(): void {
    for (const sprite of this.sprites.values()) sprite.destroy();
    this.sprites.clear();
  }
}
