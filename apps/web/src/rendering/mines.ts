import type Phaser from "phaser";
import type { CrystalMine } from "@bac/shared";
import { TILE_PIXELS } from "./metrics";

export function drawMines(
  g: Phaser.GameObjects.Graphics,
  mines: readonly CrystalMine[],
): void {
  for (const mine of mines) {
    const x = (mine.tileX + 0.5) * TILE_PIXELS,
      y = (mine.tileY + 0.5) * TILE_PIXELS;
    const color = mine.owner === 0 ? 0x73c8f5 : 0xf57d68;
    // Tile corners and a crystal distinguish the marker from unit selection rings.
    g.lineStyle(2, color, 0.9);
    g.strokeRoundedRect(x - 15, y - 15, 30, 30, 4);
    g.fillStyle(0x162024, 1);
    g.fillCircle(x, y, 7);
    g.fillStyle(color, 1);
    g.fillTriangle(x, y - 5, x - 4, y + 2, x + 4, y + 2);
  }
}
