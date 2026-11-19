import type Phaser from "phaser";
import type { GameState } from "@bac/shared";
import { raining } from "@bac/content";

const STREAKS = 140;

/**
 * Rain drawn over the battlefield in screen space while it rains: a cool tint
 * plus falling streaks. Presentation only; streak motion follows the
 * simulation tick, and reduced motion keeps just the tint.
 */
export class RainOverlay {
  private readonly g: Phaser.GameObjects.Graphics;
  constructor(private readonly scene: Phaser.Scene) {
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(20000);
  }

  render(state: Readonly<GameState>, time: number): void {
    const g = this.g;
    g.clear();
    if (!raining(state.tick)) return;
    // Only the battlefield's viewport, not the canvas around it.
    const { x: left, y: top, width, height } = this.scene.cameras.main;
    g.fillStyle(0x1c2c3a, 0.22);
    g.fillRect(left, top, width, height);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    g.lineStyle(1, 0xcfe4ff, 0.35);
    for (let i = 0; i < STREAKS; i++) {
      // A fixed pseudo-random column and phase per streak.
      const seed = Math.imul(i + 1, 2654435761) >>> 0;
      const x = (seed % 1000) / 1000;
      const phase = ((seed >>> 10) % 1000) / 1000;
      const fall = (phase + time * 0.045) % 1;
      const sx = left + 5 + x * (width - 10) - fall * 30;
      const sy = top + fall * (height - 16);
      g.lineBetween(sx, sy, sx - 5, sy + 16);
    }
  }

  reset(): void {
    this.g.clear();
  }
}
