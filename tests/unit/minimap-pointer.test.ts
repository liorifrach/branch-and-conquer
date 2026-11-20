import { describe, expect, it } from "vitest";
import { minimapFraction } from "../../apps/web/src/ui/minimap-pointer";

// #331: the minimap is drawn inside a 1px CSS border, so a click is measured
// from the content box, not the bounding rectangle that includes the border.

/** A 180px-wide, 160px-tall minimap at (100, 50) with a `border`px border. */
function canvas(border: number, laidOut = true) {
  return {
    getBoundingClientRect: () => ({
      left: 100,
      top: 50,
      width: 180 + 2 * border,
      height: 160 + 2 * border,
    }),
    clientLeft: laidOut ? border : 0,
    clientTop: laidOut ? border : 0,
    clientWidth: laidOut ? 180 : 0,
    clientHeight: laidOut ? 160 : 0,
  };
}

describe("minimap pointer position", () => {
  it("maps the content box's corners and centre to 0, 1 and one half", () => {
    const box = canvas(1);
    expect(minimapFraction(box, 101, 51)).toEqual({ x: 0, y: 0 });
    expect(minimapFraction(box, 281, 211)).toEqual({ x: 1, y: 1 });
    expect(minimapFraction(box, 191, 131)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("puts a click at a tile's centre on that tile, even beside the far edge", () => {
    // 64×40 tiles drawn over 180×160 pixels, as on a scaled-down minimap.
    const box = canvas(1),
      tiles = { x: 64, y: 40 };
    for (const [tx, ty] of [
      [0, 0],
      [32, 28],
      [63, 39],
    ] as const) {
      const clientX = 101 + ((tx + 0.5) / tiles.x) * 180,
        clientY = 51 + ((ty + 0.5) / tiles.y) * 160;
      const f = minimapFraction(box, clientX, clientY);
      expect(Math.floor(f.x * tiles.x)).toBe(tx);
      expect(Math.floor(f.y * tiles.y)).toBe(ty);
      expect(f.x * tiles.x - tx).toBeCloseTo(0.5, 6);
      expect(f.y * tiles.y - ty).toBeCloseTo(0.5, 6);
    }
  });

  it("clamps clicks on the border to the edge of the drawing", () => {
    const box = canvas(1);
    expect(minimapFraction(box, 100, 50)).toEqual({ x: 0, y: 0 });
    expect(minimapFraction(box, 282, 212)).toEqual({ x: 1, y: 1 });
  });

  it("matches the bounding rectangle when there is no border", () => {
    const box = canvas(0);
    expect(minimapFraction(box, 145, 90)).toEqual({ x: 0.25, y: 0.25 });
  });

  it("falls back to the bounding rectangle before layout", () => {
    const box = canvas(1, false);
    expect(minimapFraction(box, 191, 131)).toEqual({ x: 0.5, y: 0.5 });
  });
});
