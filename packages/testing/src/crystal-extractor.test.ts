import { describe, expect, it } from "vitest";
import type { EntityKind, UnitDefinition } from "@bac/shared";
import { DEFINITIONS, validateDefinitions } from "@bac/content";

// The Crystal Extractor (#350): a building that mines one crystal field by
// itself, claiming it so no second extractor can.

const EXTRACTOR = DEFINITIONS["crystal-extractor"];
const RULES = EXTRACTOR.extractor!;

const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

describe("the Crystal Extractor's definition (#350)", () => {
  it("is a building that mines a field in reach, and refuses rules that make no sense", () => {
    expect(EXTRACTOR.category).toBe("building");
    expect(EXTRACTOR.behavior).toBe("extract");
    expect(RULES).toEqual({ amount: 10, intervalTicks: 60, rangeTiles: 2 });
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
    for (const extractor of [
      { amount: 0, intervalTicks: 60, rangeTiles: 2 },
      { amount: 10, intervalTicks: 1.5, rangeTiles: 2 },
      { amount: 10, intervalTicks: 60, rangeTiles: -1 },
    ])
      expect(() =>
        validateDefinitions(withKind("crystal-extractor", { extractor })),
      ).toThrow("Invalid crystal-extractor.extractor");
    expect(() =>
      validateDefinitions(
        withKind("crystal-extractor", { extractor: undefined }),
      ),
    ).toThrow("Invalid crystal-extractor.extractor");
    expect(() =>
      validateDefinitions(withKind("refinery", { extractor: RULES })),
    ).toThrow("Invalid refinery.extractor");
  });
});
