import type Phaser from "phaser";
import type { GameState, Trench } from "@bac/shared";
import { TRENCH_RANGE_TILES } from "@bac/content";
import { validateTrench } from "@bac/simulation";
import { TILE_PIXELS, WORLD_TO_SCREEN as scale } from "./metrics";

/**
 * Draws dug trenches directly on the ground layer so units and projectiles
 * render cleanly above them while the recessed pit clearly reads as impassable.
 */
export function drawTrenches(
  g: Phaser.GameObjects.Graphics,
  trenches: readonly Trench[],
): void {
  for (const trench of trenches) {
    const x = trench.tileX * TILE_PIXELS;
    const y = trench.tileY * TILE_PIXELS;
    const pad = 3;
    const size = TILE_PIXELS - pad * 2;
    const teamColor = trench.owner === 0 ? 0x62b7e8 : 0xe86c58;

    // Raised earth berm around the rim.
    g.fillStyle(0x6e593d, 0.92);
    g.fillRoundedRect(x + 1, y + 1, TILE_PIXELS - 2, TILE_PIXELS - 2, 5);

    // Recessed shadow pit.
    g.fillStyle(0x281e15, 0.96);
    g.fillRoundedRect(x + pad, y + pad, size, size, 4);

    // Deeper inner floor shadow.
    g.fillStyle(0x18120c, 0.95);
    g.fillRoundedRect(x + pad + 4, y + pad + 4, size - 8, size - 8, 3);

    // Timber cross-bracing planks so the trench reads distinctly from rocks.
    g.lineStyle(2, 0x8d6e48, 0.85);
    g.lineBetween(x + pad + 2, y + 12, x + TILE_PIXELS - pad - 2, y + 12);
    g.lineBetween(x + pad + 2, y + 28, x + TILE_PIXELS - pad - 2, y + 28);

    // Subtle team ownership trim along the rim.
    g.lineStyle(1.5, teamColor, 0.75);
    g.strokeRoundedRect(x + pad, y + pad, size, size, 4);
  }
}

/** Draws the 2-tile dig range around the Sentinel and a valid/blocked tile preview. */
export function drawTrenchPreview(
  g: Phaser.GameObjects.Graphics,
  state: Readonly<GameState>,
  sentinelId: number | undefined,
  hovered: { tileX: number; tileY: number } | undefined,
): void {
  if (sentinelId === undefined) return;
  const sentinel = state.entities.find((e) => e.id === sentinelId);
  if (!sentinel) return;
  const sx = sentinel.x * scale;
  const sy = sentinel.y * scale;
  g.lineStyle(1.5, 0xcde79b, 0.55);
  g.strokeCircle(sx, sy, (TRENCH_RANGE_TILES + 0.5) * TILE_PIXELS);
  if (!hovered) return;
  const ok = validateTrench(
    state,
    0,
    sentinelId,
    hovered.tileX,
    hovered.tileY,
  ).ok;
  const color = ok ? 0x8de07a : 0xee6a5c;
  const x = hovered.tileX * TILE_PIXELS;
  const y = hovered.tileY * TILE_PIXELS;
  g.fillStyle(color, 0.28);
  g.fillRoundedRect(x + 2, y + 2, TILE_PIXELS - 4, TILE_PIXELS - 4, 4);
  g.lineStyle(2, color, 0.9);
  g.strokeRoundedRect(x + 2, y + 2, TILE_PIXELS - 4, TILE_PIXELS - 4, 4);
}
