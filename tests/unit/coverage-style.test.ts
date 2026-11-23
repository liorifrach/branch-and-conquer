import { expect, test } from "vitest";
import { DEFINITIONS } from "../../packages/content/src/index";
import type { EntityKind } from "../../packages/shared/src/index";
import {
  AIR_ONLY_COVERAGE,
  GROUND_COVERAGE,
  coverageStyle,
} from "../../apps/web/src/rendering/coverage-style";

const defenses = (Object.keys(DEFINITIONS) as EntityKind[]).filter(
  (kind) => DEFINITIONS[kind].behavior === "defense",
);

test("an air-only defense gets its own coverage style (#490)", () => {
  expect(DEFINITIONS["iron-dome"].targets).toEqual(["air"]);
  expect(coverageStyle("iron-dome")).toBe(AIR_ONLY_COVERAGE);
});

test("defenses that can hit the ground keep the blue dashed ring", () => {
  for (const kind of ["turret", "sniper-tower"] as const)
    expect(coverageStyle(kind), kind).toBe(GROUND_COVERAGE);
});

test("every defense is styled by what it can hit, not by its name", () => {
  for (const kind of defenses) {
    const targets = DEFINITIONS[kind].targets;
    const airOnly = targets !== undefined && !targets.includes("ground");
    expect(coverageStyle(kind), kind).toBe(
      airOnly ? AIR_ONLY_COVERAGE : GROUND_COVERAGE,
    );
  }
});

test("the two styles differ in both colour and pattern", () => {
  expect(AIR_ONLY_COVERAGE.color).not.toBe(GROUND_COVERAGE.color);
  // Dotted: more, shorter marks than the ground ring's dashes.
  expect(AIR_ONLY_COVERAGE.marks).toBeGreaterThan(GROUND_COVERAGE.marks);
  expect(AIR_ONLY_COVERAGE.drawn).toBeLessThan(GROUND_COVERAGE.drawn);
});
