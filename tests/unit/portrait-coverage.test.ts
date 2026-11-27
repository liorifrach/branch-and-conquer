import { describe, expect, it } from "vitest";
import {
  CONSTRUCTIBLE_KINDS,
  UNIT_KINDS,
} from "../../packages/content/src/index";
import { PORTRAIT_KINDS } from "../../apps/web/src/art/units3d/index";

describe("PBR portrait coverage", () => {
  it("covers headquarters, all trainable units, and all constructible buildings without duplicates", () => {
    expect(new Set(PORTRAIT_KINDS).size).toBe(PORTRAIT_KINDS.length);
    const expected = ["headquarters", ...UNIT_KINDS, ...CONSTRUCTIBLE_KINDS];
    for (const kind of expected) {
      expect(PORTRAIT_KINDS).toContain(kind);
    }
  });
});
