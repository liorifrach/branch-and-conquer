import { describe, expect, it } from "vitest";
import {
  dirtyTiles,
  paintTerritoryTile,
  TERRITORY_BORDER_ALPHA,
  TERRITORY_PIXELS_PER_TILE as N,
  TERRITORY_TINT_ALPHA,
  territorySignature,
} from "../../apps/web/src/rendering/TerritoryRenderer";

/**
 * The territory display (#365): a faint team tint on owned tiles and a
 * border strip along every side that touches another owner. Pure painting
 * helpers, tested without Phaser.
 */

function canvas(width: number, height: number): ImageData {
  return {
    data: new Uint8ClampedArray(width * N * height * N * 4),
    width: width * N,
    height: height * N,
    colorSpace: "srgb",
  } as ImageData;
}

/** RGBA of the texture pixel at (px, py) inside tile (tx, ty). */
function pixel(
  image: ImageData,
  tx: number,
  ty: number,
  px: number,
  py: number,
) {
  const o = ((ty * N + py) * image.width + tx * N + px) * 4;
  return [...image.data.slice(o, o + 4)];
}

const BLUE = [0x73, 0xc8, 0xf5];
const tint = Math.round(TERRITORY_TINT_ALPHA * 255);
const line = Math.round(TERRITORY_BORDER_ALPHA * 255);
const mid = N / 2;

describe("territory painting", () => {
  it("a neutral tile stays transparent", () => {
    const owner = [-1, -1, -1, -1];
    const image = canvas(2, 2);
    paintTerritoryTile(image, owner, 2, 2, 0, 0);
    for (let py = 0; py < N; py++)
      for (let px = 0; px < N; px++)
        expect(pixel(image, 0, 0, px, py)[3]).toBe(0);
  });

  it("an owned inner tile is tinted with its team color", () => {
    const owner = Array<number>(9).fill(0);
    const image = canvas(3, 3);
    paintTerritoryTile(image, owner, 3, 3, 1, 1);
    expect(pixel(image, 1, 1, mid, mid)).toEqual([...BLUE, tint]);
    expect(pixel(image, 1, 1, 0, mid)[3]).toBe(tint);
  });

  it("a tile beside a different owner gets a border strip on that side only", () => {
    // Row: blue, red.
    const owner = [0, 1];
    const image = canvas(2, 1);
    paintTerritoryTile(image, owner, 2, 1, 0, 0);
    expect(pixel(image, 0, 0, N - 1, mid)).toEqual([...BLUE, line]);
    expect(pixel(image, 0, 0, 0, mid)[3]).toBe(tint);
    expect(pixel(image, 0, 0, mid, mid)[3]).toBe(tint);
  });

  it("a tile beside neutral ground also gets a border strip", () => {
    const owner = [0, -1];
    const image = canvas(2, 1);
    paintTerritoryTile(image, owner, 2, 1, 0, 0);
    expect(pixel(image, 0, 0, N - 1, mid)[3]).toBe(line);
  });

  it("the map edge draws no border", () => {
    const owner = [0];
    const image = canvas(1, 1);
    paintTerritoryTile(image, owner, 1, 1, 0, 0);
    for (const [px, py] of [
      [0, mid],
      [N - 1, mid],
      [mid, 0],
      [mid, N - 1],
    ] as const)
      expect(pixel(image, 0, 0, px, py)[3]).toBe(tint);
  });

  it("dirtyTiles returns changed tiles and their neighbours", () => {
    // 3 × 3, the centre tile changes.
    const before = Array<number>(9).fill(-1);
    const after = [...before];
    after[4] = 0;
    expect([...dirtyTiles(before, after, 3, 3)].sort()).toEqual([
      1, 3, 4, 5, 7,
    ]);
    expect(dirtyTiles(before, before, 3, 3).size).toBe(0);
    expect(dirtyTiles(null, after, 3, 3).size).toBe(9);
  });

  it("the territory signature changes when one tile changes owner and not otherwise", () => {
    const owner = [0, 0, -1, 1];
    const same = territorySignature(owner);
    expect(territorySignature([...owner])).toBe(same);
    expect(territorySignature([0, 1, -1, 1])).not.toBe(same);
    expect(territorySignature([1, 0, -1, 0])).not.toBe(same);
  });
});
