import Phaser from "phaser";
import type { GameState, Point } from "@bac/shared";
import { isBuilding } from "@bac/simulation";
import { entitySheet } from "../art/units3d";
import { WORLD_TO_SCREEN } from "./metrics";
import { placeHealthLabel } from "./health-label-layout";

const FONT = "battlefield-health-digits";
const GLYPHS = "0123456789/";
const CELL = 16;

function installDigits(scene: Phaser.Scene): void {
  if (scene.cache.bitmapFont.has(FONT)) return;
  const texture = scene.textures.createCanvas(FONT, CELL * GLYPHS.length, 24)!;
  const context = texture.context;
  context.font = "bold 21px Arial, sans-serif";
  context.textAlign = "center";
  context.fillStyle = "white";
  for (const [i, char] of [...GLYPHS].entries())
    context.fillText(char, CELL * (i + 0.5), 20);
  texture.refresh();
  const data = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: FONT,
    width: CELL,
    height: 24,
    chars: GLYPHS,
    charsPerRow: GLYPHS.length,
    "offset.x": 0,
    "offset.y": 0,
    "spacing.x": 0,
    "spacing.y": 0,
    lineSpacing: 0,
  });
  scene.cache.bitmapFont.add(FONT, data);
}

export class HealthOverlay {
  private readonly labels = new Map<number, Phaser.GameObjects.BitmapText>();
  constructor(private readonly scene: Phaser.Scene) {
    installDigits(scene);
  }

  render(
    state: GameState,
    previous: ReadonlyMap<number, Point>,
    blend: number,
    g: Phaser.GameObjects.Graphics,
  ): void {
    const { worldView, zoom } = this.scene.cameras.main;
    const pixel = 1 / zoom;
    const occupied: ReturnType<typeof placeHealthLabel>[] = [];
    const live = new Set<number>();
    for (const entity of state.entities) {
      live.add(entity.id);
      const start = previous.get(entity.id) ?? entity;
      const x = (start.x + (entity.x - start.x) * blend) * WORLD_TO_SCREEN;
      const y = (start.y + (entity.y - start.y) * blend) * WORLD_TO_SCREEN;
      const sheet = entitySheet(entity.kind);
      const bodyHeight = sheet?.height ?? (isBuilding(entity) ? 30 : 20);
      const anchorY = y - bodyHeight - 4 * pixel;
      let label = this.labels.get(entity.id);
      if (
        x < worldView.left ||
        x > worldView.right ||
        y < worldView.top ||
        anchorY > worldView.bottom
      ) {
        label?.setVisible(false);
        continue;
      }
      if (!label) {
        label = this.scene.add
          .bitmapText(0, 0, FONT, "", 10)
          .setDepth(10001)
          .setName(`health-${entity.id}`);
        this.labels.set(entity.id, label);
      }
      label
        .setVisible(true)
        .setText(`${entity.health}/${entity.maxHealth}`)
        .setScale(pixel);
      const width = Math.max(label.width + 6 * pixel, 32 * pixel);
      const height = (entity.maxShield ? 22 : 19) * pixel;
      const box = placeHealthLabel(
        x,
        anchorY,
        width,
        height,
        worldView,
        occupied,
      );
      const cx = (box.left + box.right) / 2;
      if (
        Math.abs(cx - x) > 3 * pixel ||
        Math.abs(box.bottom - anchorY) > 3 * pixel
      ) {
        g.lineStyle(pixel, 0xc3d0ba, 0.65);
        g.lineBetween(x, anchorY, cx, box.bottom - pixel);
      }
      g.fillStyle(0x101b14, 0.9);
      g.fillRect(
        box.left + pixel,
        box.top + pixel,
        width - 2 * pixel,
        height - 2 * pixel,
      );
      label.setPosition(cx - label.width / 2, box.top + pixel);
      const barWidth = width - 6 * pixel;
      const barX = box.left + 3 * pixel;
      const barY = box.top + 14 * pixel;
      g.fillStyle(0x475449);
      g.fillRect(barX, barY, barWidth, 3 * pixel);
      g.fillStyle(entity.owner === 0 ? 0x89c9de : 0xf18c78);
      g.fillRect(
        barX,
        barY,
        (barWidth * entity.health) / entity.maxHealth,
        3 * pixel,
      );
      if (entity.maxShield > 0) {
        g.fillStyle(0x1d3540);
        g.fillRect(barX, barY + 4 * pixel, barWidth, 2 * pixel);
        g.fillStyle(0x5bc0eb);
        g.fillRect(
          barX,
          barY + 4 * pixel,
          (barWidth * entity.shield) / entity.maxShield,
          2 * pixel,
        );
      }
    }
    for (const [id, label] of this.labels) {
      if (!live.has(id)) {
        label.destroy();
        this.labels.delete(id);
      }
    }
  }
  reset(): void {
    for (const label of this.labels.values()) label.destroy();
    this.labels.clear();
  }
}
