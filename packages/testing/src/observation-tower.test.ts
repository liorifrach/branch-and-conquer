import { describe, expect, it } from "vitest";
import type { EntityKind, UnitDefinition } from "@bac/shared";
import { DEFINITIONS, validateDefinitions } from "@bac/content";

// The Observation Tower (#351): an unarmed building that, once finished,
// explores a wide circle around it through ordinary vision.

const TOWER = DEFINITIONS["observation-tower"];

const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

describe("the Observation Tower's definition (#351)", () => {
  it("is an unarmed building that sees far once built, and refuses a construction sight that makes no sense", () => {
    expect(TOWER.category).toBe("building");
    expect(TOWER.weapon).toBeNull();
    expect(TOWER.damage).toBe(0);
    expect(TOWER.vision).toBeGreaterThan(DEFINITIONS["sniper-tower"].vision);
    expect(TOWER.constructionVision).toBeLessThan(TOWER.vision);
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
    for (const constructionVision of [0, 1.5, TOWER.vision])
      expect(() =>
        validateDefinitions(
          withKind("observation-tower", { constructionVision }),
        ),
      ).toThrow("Invalid observation-tower.constructionVision");
    expect(() =>
      validateDefinitions(withKind("soldier", { constructionVision: 100 })),
    ).toThrow("Invalid soldier.constructionVision");
  });
});
