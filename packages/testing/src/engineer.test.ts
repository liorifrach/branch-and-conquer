import { describe, expect, it } from "vitest";
import {
  DEFINITIONS,
  UNIT_KINDS,
  canMove,
  hasWeapon,
  isInfantry,
  validateDefinitions,
} from "@bac/content";
import type { EntityKind, UnitDefinition } from "@bac/shared";

// The Engineer (#142): a cheap, slow, fragile unarmed foot soldier that
// captures an enemy building below half health.

const ENGINEER = DEFINITIONS.engineer;

const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

describe("the Engineer's definition (#142)", () => {
  it("is a cheap, slow, fragile, unarmed foot soldier trained at the headquarters", () => {
    expect(UNIT_KINDS).toContain("engineer");
    expect(ENGINEER.category).toBe("unit");
    expect(ENGINEER.behavior).toBe("capture");
    expect(hasWeapon("engineer")).toBe(false);
    expect(canMove("engineer")).toBe(true);
    expect(isInfantry("engineer")).toBe(true);
    expect(ENGINEER.producer ?? "headquarters").toBe("headquarters");
    const sentinel = DEFINITIONS.soldier;
    expect(ENGINEER.cost).toBeLessThan(DEFINITIONS.tank.cost);
    expect(ENGINEER.health).toBeLessThan(sentinel.health);
    expect(ENGINEER.movement!.speed).toBeLessThan(sentinel.movement!.speed);
  });

  it("rejects a capturing unit that is armed, a building, airborne or immobile", () => {
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
    for (const change of [
      { weapon: { class: "rifle", damage: 5, range: 1000, cooldown: 20 } },
      { category: "building" },
      { layer: "air" },
      { movement: undefined },
    ] as Partial<UnitDefinition>[])
      expect(
        () => validateDefinitions(withKind("engineer", change)),
        JSON.stringify(change),
      ).toThrow("Invalid engineer");
  });
});
