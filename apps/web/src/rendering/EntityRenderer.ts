import type Phaser from "phaser";
import type { GameState, Point } from "@bac/shared";
import { entityTexture } from "../art";
import { WORLD_TO_SCREEN as scale } from "./metrics";
export class EntityRenderer {
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  constructor(private readonly scene: Phaser.Scene) {}
  render(
    state: GameState,
    selectedIds: readonly number[],
    previousPositions: ReadonlyMap<number, Point>,
    interpolation: number,
    g: Phaser.GameObjects.Graphics,
  ): void {
    const current = new Set(state.entities.map((e) => e.id));
    for (const [id, sprite] of this.sprites)
      if (!current.has(id)) {
        sprite.destroy();
        this.sprites.delete(id);
      }
    for (const entity of state.entities) {
      let sprite = this.sprites.get(entity.id);
      if (!sprite) {
        sprite = this.scene.add.image(
          0,
          0,
          entityTexture(entity.kind, entity.owner),
        );
        this.sprites.set(entity.id, sprite);
      }
      const previous = previousPositions.get(entity.id) ?? entity;
      const x = (previous.x + (entity.x - previous.x) * interpolation) * scale,
        y = (previous.y + (entity.y - previous.y) * interpolation) * scale;
      const size =
        entity.kind === "headquarters"
          ? 164
          : entity.kind === "harvester"
            ? 46
            : 42;
      sprite.setPosition(x, y).setDisplaySize(size, size).setDepth(y);
      if (entity.kind !== "headquarters") sprite.setRotation(entity.facing);
      const selected = selectedIds.includes(entity.id);
      const radius =
        entity.kind === "headquarters"
          ? 64
          : entity.kind === "harvester"
            ? 24
            : 17;
      if (selected) {
        g.lineStyle(1.5, 0xbad787, 0.9);
        g.strokeEllipse(x, y + radius * 0.35, radius * 2, radius * 0.85);
        g.fillStyle(0xd1e6a4, 0.9);
        g.fillCircle(x, y + radius * 0.35 + radius * 0.43, 2);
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
      if (
        selected ||
        entity.health < entity.maxHealth ||
        entity.kind === "headquarters"
      ) {
        const width = entity.kind === "headquarters" ? 58 : 27,
          barY = y - (entity.kind === "headquarters" ? 53 : 20);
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
      if (entity.kind === "harvester" && entity.cargo > 0) {
        g.fillStyle(0xd9e895);
        g.fillRect(x - 12, y + 23, (24 * entity.cargo) / 100, 2);
      }
    }
  }
  reset(): void {
    for (const sprite of this.sprites.values()) sprite.destroy();
    this.sprites.clear();
  }
}
