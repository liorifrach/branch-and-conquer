import { describe, expect, it } from "vitest";
import {
  DIRECTIONS,
  directionFrame,
} from "../../../apps/web/src/art/units3d/direction";

const TURN = Math.PI * 2;
const STEP = TURN / DIRECTIONS;

describe("baked unit direction frames", () => {
  it("maps the four screen directions to their frames", () => {
    // Facing 0 is right, and angles grow clockwise on screen.
    expect(directionFrame(0)).toBe(0);
    expect(directionFrame(Math.PI / 2)).toBe(4);
    expect(directionFrame(Math.PI)).toBe(8);
    expect(directionFrame(-Math.PI / 2)).toBe(12);
    // atan2 reports "left" as either sign of pi.
    expect(directionFrame(-Math.PI)).toBe(8);
  });

  it("returns every frame for its own baked angle", () => {
    for (let frame = 0; frame < DIRECTIONS; frame++)
      expect(directionFrame(frame * STEP)).toBe(frame);
  });

  it("picks the nearest frame on each side of a boundary", () => {
    for (let frame = 0; frame < DIRECTIONS; frame++) {
      const boundary = (frame + 0.5) * STEP;
      expect(directionFrame(boundary - 0.001)).toBe(frame);
      expect(directionFrame(boundary + 0.001)).toBe((frame + 1) % DIRECTIONS);
    }
  });

  it("wraps negative angles and angles beyond a full turn", () => {
    expect(directionFrame(TURN)).toBe(0);
    expect(directionFrame(-TURN)).toBe(0);
    // Just below a full turn is closest to frame 0, not a seventeenth frame.
    expect(directionFrame(TURN - 0.001)).toBe(0);
    expect(directionFrame(-0.001)).toBe(0);
    expect(directionFrame(-STEP)).toBe(DIRECTIONS - 1);
    expect(directionFrame(3 * TURN + 5 * STEP)).toBe(5);
    expect(directionFrame(-3 * TURN + 5 * STEP)).toBe(5);
  });

  it("always returns a whole frame inside the sheet", () => {
    for (let angle = -20; angle <= 20; angle += 0.137) {
      const frame = directionFrame(angle);
      expect(Number.isInteger(frame)).toBe(true);
      expect(frame).toBeGreaterThanOrEqual(0);
      expect(frame).toBeLessThan(DIRECTIONS);
    }
  });
});
