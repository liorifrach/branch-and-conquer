import type Phaser from "phaser";
import { selectedHeadquarters } from "../input/rally";
import { WORLD_TO_SCREEN as scale } from "./metrics";

/** Shows where new units will gather while the player's headquarters is selected. */
export class RallyRenderer {
  render(g: Phaser.GameObjects.Graphics): void {
    const hq = selectedHeadquarters();
    if (!hq) return;
    const fromX = hq.x * scale,
      fromY = hq.y * scale,
      x = hq.rally.x * scale,
      y = hq.rally.y * scale;
    const length = Math.hypot(x - fromX, y - fromY);
    const dashes = Math.floor(length / 14);
    g.lineStyle(1.5, 0xcde79b, 0.45);
    for (let i = 0; i < dashes; i += 2) {
      const a = i / dashes,
        b = Math.min(1, (i + 1) / dashes);
      g.lineBetween(
        fromX + (x - fromX) * a,
        fromY + (y - fromY) * a,
        fromX + (x - fromX) * b,
        fromY + (y - fromY) * b,
      );
    }
    g.fillStyle(0x18251b, 0.55);
    g.fillEllipse(x, y, 16, 6);
    g.lineStyle(2, 0xe3f6cf, 1);
    g.lineBetween(x, y, x, y - 26);
    g.fillStyle(0x8fc25a, 1);
    g.fillTriangle(x, y - 26, x + 15, y - 21, x, y - 16);
    g.lineStyle(1, 0x18251b, 0.8);
    g.strokeTriangle(x, y - 26, x + 15, y - 21, x, y - 16);
  }
}
