import type { Point } from "@bac/shared";

/** What `minimapFraction` needs from the minimap canvas element. */
export interface MinimapBox {
  getBoundingClientRect(): {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  /** Border widths and the size inside them (the content box, no padding). */
  readonly clientLeft: number;
  readonly clientTop: number;
  readonly clientWidth: number;
  readonly clientHeight: number;
}

/**
 * Where a pointer is on the minimap's drawing, as fractions 0 to 1 of its
 * width and height (#331).
 *
 * The drawing fills the canvas's content box, inside its CSS border, so the
 * fraction is measured from there. Measuring from the bounding rectangle,
 * which includes the border, put clicks up to about half a tile away from
 * the tile drawn under the pointer. Without a layout (a size of 0), the
 * bounding rectangle is used.
 */
export function minimapFraction(
  box: MinimapBox,
  clientX: number,
  clientY: number,
): Point {
  const rect = box.getBoundingClientRect();
  const laidOut = box.clientWidth > 0 && box.clientHeight > 0;
  const left = rect.left + (laidOut ? box.clientLeft : 0),
    top = rect.top + (laidOut ? box.clientTop : 0),
    width = laidOut ? box.clientWidth : rect.width,
    height = laidOut ? box.clientHeight : rect.height;
  return {
    x: Math.max(0, Math.min(1, (clientX - left) / width)),
    y: Math.max(0, Math.min(1, (clientY - top) / height)),
  };
}
