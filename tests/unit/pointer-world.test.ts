import { describe, expect, it } from "vitest";
import { TILE } from "../../packages/shared/src/index";
import {
  pointerWorld,
  type CameraView,
} from "../../apps/web/src/rendering/pointer-world";
import { WORLD_TO_SCREEN } from "../../apps/web/src/rendering/metrics";

/** A 1000×600 camera at zoom 1 on a 40×28-tile map (1600×1120 px), centred origin. */
function camera(overrides: Partial<CameraView> = {}): CameraView {
  const view: CameraView = {
    x: 0,
    y: 0,
    width: 1000,
    height: 600,
    originX: 0.5,
    originY: 0.5,
    zoomX: 1,
    zoomY: 1,
    scrollX: 0,
    scrollY: 0,
    useBounds: true,
    // Same rule as Phaser's BaseCamera.clampX/clampY for bounds (0, 0, 1600, 1120).
    clampX(x) {
      const dw = this.width / this.zoomX;
      const bx = (dw - this.width) / 2;
      return Math.min(Math.max(x, bx), Math.max(bx, bx + 1600 - dw));
    },
    clampY(y) {
      const dh = this.height / this.zoomY;
      const by = (dh - this.height) / 2;
      return Math.min(Math.max(y, by), Math.max(by, by + 1120 - dh));
    },
    ...overrides,
  };
  return view;
}

describe("pointer to simulation point in the view being drawn", () => {
  it("maps a canvas position through scroll at zoom 1", () => {
    expect(
      pointerWorld(camera({ scrollX: 200, scrollY: 40 }), 100, 60),
    ).toEqual({
      x: Math.round(300 / WORLD_TO_SCREEN),
      y: Math.round(100 / WORLD_TO_SCREEN),
    });
  });

  it("uses this frame's scroll, not a stale transform, and clamps it to the map like the renderer", () => {
    // A pan past the right edge is clamped when the frame is drawn: max scroll is 1600 - 1000.
    const panned = camera({ scrollX: 5000 });
    expect(pointerWorld(panned, 0, 0).x).toBe(
      Math.round(600 / WORLD_TO_SCREEN),
    );
  });

  it("zooms around the camera origin", () => {
    // Zoom 2 around the centre: the canvas centre stays on the same world point.
    const zoomed = camera({ zoomX: 2, zoomY: 2, scrollX: 300, scrollY: 260 });
    expect(pointerWorld(zoomed, 500, 300)).toEqual({
      x: Math.round(800 / WORLD_TO_SCREEN),
      y: Math.round(560 / WORLD_TO_SCREEN),
    });
    // 100 px right of centre is 50 world px at zoom 2.
    expect(pointerWorld(zoomed, 600, 300).x).toBe(
      Math.round(850 / WORLD_TO_SCREEN),
    );
  });

  it("rounds like the click destination, so the preview picks the click's tile at a tile edge", () => {
    // 0.01 px left of the 18th tile edge (720 px) is 17999.75 simulation units: the click
    // rounds that to 18000 before flooring, i.e. tile 18, not 17.
    const p = pointerWorld(camera(), 720 - 0.01, 0);
    expect(p.x).toBe(18000);
    expect(Math.floor(p.x / TILE)).toBe(18);
  });
});
