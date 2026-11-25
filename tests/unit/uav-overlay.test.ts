import { describe, expect, it } from "vitest";
import {
  PIP_GAP,
  PIP_SIZE,
  munitionPips,
} from "../../apps/web/src/rendering/uav-overlay";

describe("UAV munition pips (#589)", () => {
  it("draws one pip per munition of the load, centred on the UAV", () => {
    const pips = munitionPips(15, 15);
    expect(pips).toHaveLength(15);
    const first = pips[0]!.x,
      last = pips.at(-1)!.x + PIP_SIZE;
    expect(first + last).toBeCloseTo(0);
    expect(pips[1]!.x - pips[0]!.x).toBe(PIP_SIZE + PIP_GAP);
  });

  it("marks exactly the remaining munitions as loaded, from the left", () => {
    const pips = munitionPips(9, 15);
    expect(pips.filter((p) => p.loaded)).toHaveLength(9);
    expect(pips.slice(0, 9).every((p) => p.loaded)).toBe(true);
    expect(pips.slice(9).some((p) => p.loaded)).toBe(false);
    expect(munitionPips(0, 15).some((p) => p.loaded)).toBe(false);
  });
});
