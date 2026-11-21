import type Phaser from "phaser";
import type { GameState } from "@bac/shared";
import { TEAM_COLORS } from "../art/entity-textures";
import { TILE_PIXELS } from "./metrics";

/**
 * The territory border (#365), drawn from the observed state, so unexplored
 * ground shows no border. It stays subordinate to the battle: a faint team
 * tint, a thin line where ownership changes, and a soft pulse on tiles being
 * captured, all below scenery, units and health bars.
 */

/** Texture pixels per tile; the image is scaled up to the battlefield. */
export const TERRITORY_PIXELS_PER_TILE = 8;
/** Opacity of the tint over a player's territory. */
export const TERRITORY_TINT_ALPHA = 0.14;
/** Opacity of the line along the border. */
export const TERRITORY_BORDER_ALPHA = 0.75;
/** Width of the line, in texture pixels, on the owned side of the border. */
export const TERRITORY_BORDER_PIXELS = 1;
/** Opacity of the territory tint on the minimap. */
export const MINIMAP_TERRITORY_ALPHA = 0.28;
/**
 * Above the ground texture and roads (depth 0) and below the Vantage markers
 * (2); scenery and entities are drawn at their screen y, far above.
 */
export const TERRITORY_DEPTH = 1;
const TEXTURE = "territory";

const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const COLORS = [rgb(TEAM_COLORS[0]), rgb(TEAM_COLORS[1])] as const;
const PHASER_COLORS = [
  parseInt(TEAM_COLORS[0].slice(1), 16),
  parseInt(TEAM_COLORS[1].slice(1), 16),
] as const;

/** Tiles to repaint: every tile whose owner changed, plus its 4 neighbours. */
export function dirtyTiles(
  previous: readonly number[] | null,
  owner: readonly number[],
  width: number,
  height: number,
): Set<number> {
  const dirty = new Set<number>();
  for (let i = 0; i < owner.length; i++) {
    if (previous && previous[i] === owner[i]) continue;
    dirty.add(i);
    if (!previous) continue;
    const x = i % width,
      y = Math.floor(i / width);
    if (x > 0) dirty.add(i - 1);
    if (x < width - 1) dirty.add(i + 1);
    if (y > 0) dirty.add(i - width);
    if (y < height - 1) dirty.add(i + width);
  }
  return dirty;
}

/**
 * Paints one tile into `pixels`, which covers the whole map: transparent for
 * neutral ground, the team tint for owned ground, and a border strip along
 * each side whose neighbour has another owner. The map edge is not a border.
 */
export function paintTerritoryTile(
  pixels: ImageData,
  owner: readonly number[],
  width: number,
  height: number,
  tileX: number,
  tileY: number,
): void {
  const n = TERRITORY_PIXELS_PER_TILE,
    stride = pixels.width,
    data = pixels.data;
  const own = owner[tileY * width + tileX] ?? -1;
  const differs = (dx: number, dy: number) => {
    const x = tileX + dx,
      y = tileY + dy;
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    return owner[y * width + x] !== own;
  };
  const west = differs(-1, 0),
    east = differs(1, 0),
    north = differs(0, -1),
    south = differs(0, 1);
  const tint = Math.round(TERRITORY_TINT_ALPHA * 255),
    line = Math.round(TERRITORY_BORDER_ALPHA * 255),
    edge = TERRITORY_BORDER_PIXELS;
  const color = own === 0 || own === 1 ? COLORS[own] : null;
  for (let py = 0; py < n; py++)
    for (let px = 0; px < n; px++) {
      const o = ((tileY * n + py) * stride + tileX * n + px) * 4;
      if (!color) {
        data[o + 3] = 0;
        continue;
      }
      const border =
        (west && px < edge) ||
        (east && px >= n - edge) ||
        (north && py < edge) ||
        (south && py >= n - edge);
      data[o] = color[0];
      data[o + 1] = color[1];
      data[o + 2] = color[2];
      data[o + 3] = border ? line : tint;
    }
}

/** A cheap fingerprint of the owners, to skip redraws when nothing changed. */
export function territorySignature(owner: readonly number[]): number {
  let signature = 0;
  for (let i = 0; i < owner.length; i++)
    signature = (signature + (i + 1) * ((owner[i] ?? -1) + 2)) % 2147483647;
  return signature;
}

export class TerritoryRenderer {
  private texture: Phaser.Textures.CanvasTexture | null = null;
  private image: Phaser.GameObjects.Image | null = null;
  private pixels: ImageData | null = null;
  private previous: number[] | null = null;
  private pulse: Phaser.GameObjects.Graphics | null = null;

  constructor(private readonly scene: Phaser.Scene) {}

  render(state: GameState): void {
    const territory = state.territory;
    if (!territory) return;
    const { width, height } = state.map;
    this.ensureTexture(width, height);
    const dirty = dirtyTiles(this.previous, territory.owner, width, height);
    if (dirty.size > 0) {
      for (const i of dirty)
        paintTerritoryTile(
          this.pixels!,
          territory.owner,
          width,
          height,
          i % width,
          Math.floor(i / width),
        );
      this.previous = [...territory.owner];
      this.texture!.getContext().putImageData(this.pixels!, 0, 0);
      this.texture!.refresh();
    }
    this.drawPulse(territory.progress, width);
  }

  /** A new match starts with a fresh border. */
  reset(): void {
    this.previous = null;
  }

  /** Tiles being captured glow in the capturing side's color. */
  private drawPulse(progress: readonly number[], width: number): void {
    const g = (this.pulse ??= this.scene.add
      .graphics()
      .setDepth(TERRITORY_DEPTH + 0.5));
    g.clear();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alpha = still
      ? 0.15
      : 0.1 + 0.1 * (0.5 + 0.5 * Math.sin(this.scene.time.now / 250));
    for (let i = 0; i < progress.length; i++) {
      const p = progress[i] ?? 0;
      if (p === 0) continue;
      g.fillStyle(PHASER_COLORS[p > 0 ? 0 : 1], alpha);
      g.fillRect(
        (i % width) * TILE_PIXELS,
        Math.floor(i / width) * TILE_PIXELS,
        TILE_PIXELS,
        TILE_PIXELS,
      );
    }
  }

  private ensureTexture(width: number, height: number): void {
    const n = TERRITORY_PIXELS_PER_TILE,
      w = width * n,
      h = height * n;
    if (this.texture?.width === w && this.texture.height === h) return;
    this.image?.destroy();
    if (this.scene.textures.exists(TEXTURE))
      this.scene.textures.remove(TEXTURE);
    this.texture = this.scene.textures.createCanvas(TEXTURE, w, h)!;
    // Nearest-neighbour scaling keeps the border line crisp.
    this.texture.setFilter(1 as Phaser.Textures.FilterMode);
    this.pixels = this.texture.getContext().createImageData(w, h);
    this.image = this.scene.add
      .image(0, 0, TEXTURE)
      .setName(TEXTURE)
      .setOrigin(0)
      .setScale(TILE_PIXELS / n)
      .setDepth(TERRITORY_DEPTH);
    this.previous = null;
  }
}
