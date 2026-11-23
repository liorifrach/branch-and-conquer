import { describe, expect, it, vi } from "vitest";
import {
  applyWheelZoom,
  MAX_WHEEL_STEP,
  wheelZoomFactor,
} from "../../apps/web/src/camera/wheel-zoom";

// Gentler wheel zoom around the center of the view (#500).

const PIXEL = 0,
  LINE = 1;
const wheel = (deltaY: number, deltaX = 0, deltaMode = PIXEL) => ({
  deltaX,
  deltaY,
  deltaMode,
});

describe("wheel zoom amount", () => {
  it("zooms out on a downward scroll and in on an upward scroll", () => {
    expect(wheelZoomFactor(wheel(100))).toBeLessThan(1);
    expect(wheelZoomFactor(wheel(-100))).toBeGreaterThan(1);
  });

  it("zooms one mouse-wheel notch by a small step, gentler than the old 10%", () => {
    const out = wheelZoomFactor(wheel(100));
    expect(out).toBeGreaterThan(0.93);
    expect(out).toBeLessThan(0.97);
    const zoomIn = wheelZoomFactor(wheel(-100));
    expect(zoomIn).toBeGreaterThan(1.03);
    expect(zoomIn).toBeLessThan(1.07);
  });

  it("barely moves for the tiny deltas a trackpad sends many of", () => {
    expect(wheelZoomFactor(wheel(3))).toBeGreaterThan(0.995);
    expect(wheelZoomFactor(wheel(-3))).toBeLessThan(1.005);
  });

  it("follows the scroll amount: two half scrolls equal one whole", () => {
    const half = wheelZoomFactor(wheel(50));
    expect(half * half).toBeCloseTo(wheelZoomFactor(wheel(100)), 10);
  });

  it("zooming out and back in by the same scroll returns to the same zoom", () => {
    expect(
      wheelZoomFactor(wheel(120)) * wheelZoomFactor(wheel(-120)),
    ).toBeCloseTo(1, 10);
  });

  it("limits one event to a bounded step, however large its delta", () => {
    expect(wheelZoomFactor(wheel(100000))).toBeCloseTo(1 / MAX_WHEEL_STEP, 10);
    expect(wheelZoomFactor(wheel(-100000))).toBeCloseTo(MAX_WHEEL_STEP, 10);
  });

  it("reads line-based deltas (Firefox) like the matching pixel scroll", () => {
    expect(wheelZoomFactor(wheel(3, 0, LINE))).toBeCloseTo(
      wheelZoomFactor(wheel(48)),
      10,
    );
  });

  it("does not zoom for a sideways scroll, even with a little vertical drift", () => {
    expect(wheelZoomFactor(wheel(0, 80))).toBe(1);
    expect(wheelZoomFactor(wheel(10, -60))).toBe(1);
    expect(wheelZoomFactor(wheel(0))).toBe(1);
  });
});

describe("applying a wheel event to the camera", () => {
  it("zooms around the center of the view, not the pointer", () => {
    const camera = { zoomBy: vi.fn() };
    applyWheelZoom(camera, wheel(100));
    expect(camera.zoomBy).toHaveBeenCalledTimes(1);
    expect(camera.zoomBy).toHaveBeenCalledWith(wheelZoomFactor(wheel(100)));
  });

  it("leaves the camera alone for a sideways scroll", () => {
    const camera = { zoomBy: vi.fn() };
    applyWheelZoom(camera, wheel(5, 90));
    expect(camera.zoomBy).not.toHaveBeenCalled();
  });
});
