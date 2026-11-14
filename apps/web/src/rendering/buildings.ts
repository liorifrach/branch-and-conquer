import type Phaser from "phaser";
import type { ConstructibleKind, Entity, GameState } from "@bac/shared";
import { BUILD_RADIUS_TILES, DEFINITIONS, REPAIR_TICKS } from "@bac/content";
import {
  footprintTiles,
  headquarters,
  isBuilding,
  siteCheck,
  tileOf,
} from "@bac/simulation";
import { TILE_PIXELS, WORLD_TO_SCREEN as scale } from "./metrics";

type Graphics = Phaser.GameObjects.Graphics;

const VALID = 0xbad787;
const INVALID = 0xf2735e;

/**
 * Placement preview: the build range around the headquarters, the footprint
 * under the pointer (green when legal, red otherwise) and the building's
 * weapon range. Uses the simulation's own site rules.
 */
export function drawPlacementPreview(
  g: Graphics,
  state: GameState,
  kind: ConstructibleKind,
  hover: { tileX: number; tileY: number } | undefined,
): void {
  const hq = headquarters(state, 0);
  if (!hq) return;
  const home = tileOf(hq);
  const cx = (home.tileX + 0.5) * TILE_PIXELS,
    cy = (home.tileY + 0.5) * TILE_PIXELS;
  g.fillStyle(VALID, 0.05);
  g.fillCircle(cx, cy, (BUILD_RADIUS_TILES + 0.5) * TILE_PIXELS);
  g.lineStyle(1.5, VALID, 0.55);
  g.strokeCircle(cx, cy, (BUILD_RADIUS_TILES + 0.5) * TILE_PIXELS);
  if (!hover) return;
  const ok = siteCheck(state, 0, kind, hover.tileX, hover.tileY).ok;
  const color = ok ? VALID : INVALID;
  for (const { x, y } of footprintTiles(kind, hover.tileX, hover.tileY)) {
    g.fillStyle(color, 0.28);
    g.fillRect(
      x * TILE_PIXELS + 2,
      y * TILE_PIXELS + 2,
      TILE_PIXELS - 4,
      TILE_PIXELS - 4,
    );
    g.lineStyle(1.5, color, 0.9);
    g.strokeRect(
      x * TILE_PIXELS + 2,
      y * TILE_PIXELS + 2,
      TILE_PIXELS - 4,
      TILE_PIXELS - 4,
    );
  }
  const range = DEFINITIONS[kind].range;
  if (range > 0) {
    g.lineStyle(1, color, 0.45);
    g.strokeCircle(
      (hover.tileX + 0.5) * TILE_PIXELS,
      (hover.tileY + 0.5) * TILE_PIXELS,
      range * scale,
    );
  }
}

/** Gun barrel for defensive buildings, aimed along the simulation's facing. */
export function drawBarrel(
  g: Graphics,
  building: Entity,
  x: number,
  y: number,
): void {
  if (DEFINITIONS[building.kind].behavior !== "defense") return;
  const pivotY = y - 10;
  const length = 22;
  const dx = Math.cos(building.facing),
    dy = Math.sin(building.facing) * 0.6;
  g.lineStyle(6, 0x17282a, 1);
  g.lineBetween(x, pivotY, x + dx * length, pivotY + dy * length);
  g.lineStyle(3, building.construction > 0 ? 0x6f7f72 : 0xa8bbb0, 1);
  g.lineBetween(x, pivotY, x + dx * (length - 1), pivotY + dy * (length - 1));
}

/** Construction progress beneath a building that is not yet active. */
export function drawConstruction(
  g: Graphics,
  building: Entity,
  x: number,
  y: number,
): void {
  if (!isBuilding(building) || building.construction <= 0) return;
  const total = DEFINITIONS[building.kind].buildTicks;
  const progress = 1 - building.construction / total;
  const width = 34,
    barY = y + 24;
  g.fillStyle(0x0a1715, 0.9);
  g.fillRect(x - width / 2 - 1, barY - 1, width + 2, 5);
  g.fillStyle(0xe8c46a, 1);
  g.fillRect(x - width / 2, barY, width * progress, 3);
  // Scaffold corners mark an inactive site.
  g.lineStyle(1.5, 0xe8c46a, 0.8);
  const half = 22;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const cx = x + sx * half,
      cy = y + sy * half * 0.6;
    g.lineBetween(cx, cy, cx - sx * 7, cy);
    g.lineBetween(cx, cy, cx, cy - sy * 5);
  }
}

/** Repair progress: a green bar and a small cross beside the building. */
export function drawRepair(
  g: Graphics,
  building: Entity,
  x: number,
  y: number,
): void {
  if (!building.repair) return;
  const progress = 1 - building.repair.remaining / REPAIR_TICKS;
  const width = 34,
    barY = y + 24;
  g.fillStyle(0x0a1715, 0.9);
  g.fillRect(x - width / 2 - 1, barY - 1, width + 2, 5);
  g.fillStyle(0x8fd68a, 1);
  g.fillRect(x - width / 2, barY, width * progress, 3);
  g.fillStyle(0x8fd68a, 1);
  g.fillRect(x + 20, y - 18, 8, 2);
  g.fillRect(x + 23, y - 21, 2, 8);
}
