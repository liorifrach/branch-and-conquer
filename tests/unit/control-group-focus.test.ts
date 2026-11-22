import { describe, expect, it } from "vitest";
import {
  DOUBLE_PRESS_MS,
  groupFocus,
  isDoublePress,
} from "../../apps/web/src/input/control-group-focus";

describe("double press of a control group (#438)", () => {
  const first = { slot: 3, at: 1000 };

  it("is the same group again within the window, its end included", () => {
    expect(isDoublePress(first, 3, 1000 + 1)).toBe(true);
    expect(isDoublePress(first, 3, 1000 + DOUBLE_PRESS_MS)).toBe(true);
  });

  it("is not a first press, a late press, or another group", () => {
    expect(isDoublePress(undefined, 3, 1000)).toBe(false);
    expect(isDoublePress(first, 3, 1000 + DOUBLE_PRESS_MS + 1)).toBe(false);
    expect(isDoublePress(first, 4, 1001)).toBe(false);
  });

  it("is not a press timed before the previous one", () => {
    expect(isDoublePress(first, 3, 999)).toBe(false);
  });

  it("uses the same window as a unit double-click", () => {
    expect(DOUBLE_PRESS_MS).toBe(400);
  });
});

describe("where the camera centres for a group (#438)", () => {
  it("has nowhere to go for an empty group", () => {
    expect(groupFocus([])).toBeUndefined();
  });

  it("goes to a lone member", () => {
    expect(groupFocus([{ id: 7, x: 1500, y: 2500 }])).toEqual({
      x: 1500,
      y: 2500,
    });
  });

  it("lands on the member closest to the average, not on empty ground between two squads", () => {
    // Two squads far apart and one unit between them: the average (5000, 1600)
    // is open ground, and the unit at (5200, 1500) is the closest member.
    const members = [
      { id: 1, x: 1000, y: 1000 },
      { id: 2, x: 1200, y: 1000 },
      { id: 3, x: 5200, y: 1500 },
      { id: 4, x: 9000, y: 2000 },
      { id: 5, x: 8600, y: 2500 },
    ];
    expect(groupFocus(members)).toEqual({ x: 5200, y: 1500 });
  });

  it("breaks a tie by the lowest id, whatever the order", () => {
    const left = { id: 9, x: 1000, y: 0 };
    const right = { id: 4, x: 3000, y: 0 };
    expect(groupFocus([left, right])).toEqual({ x: 3000, y: 0 });
    expect(groupFocus([right, left])).toEqual({ x: 3000, y: 0 });
  });
});
