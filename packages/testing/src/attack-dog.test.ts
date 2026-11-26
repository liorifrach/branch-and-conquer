import { describe, expect, it } from "vitest";
import type { EntityKind, UnitDefinition } from "@bac/shared";
import {
  DEFINITIONS,
  TARGET_RULES,
  UNIT_KINDS,
  isInfantry,
  validateDefinitions,
} from "@bac/content";

// The Attack Dog (#423): a cheap, fast, fragile unit whose bite pins enemy
// infantry for a short, fixed time.

const DOG = DEFINITIONS["attack-dog"];

const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

describe("the Attack Dog's definition (#423)", () => {
  it("is a cheap, fast, fragile combat unit that bites infantry only", () => {
    expect(UNIT_KINDS).toContain("attack-dog");
    expect(DOG.behavior).toBe("combat");
    expect(DOG.cost).toBeLessThan(DEFINITIONS.soldier.cost);
    expect(DOG.speed).toBeGreaterThan(DEFINITIONS.soldier.speed);
    expect(DOG.health).toBeLessThan(DEFINITIONS.soldier.health);
    expect(DOG.pin).toEqual({ ticks: 60, immunityTicks: 160 });
    expect(TARGET_RULES["attack-dog"]).toMatchObject({
      automatic: ["infantry"],
      ordered: ["infantry"],
    });
    // A dog is not infantry, so another dog never pins it.
    expect(isInfantry("attack-dog")).toBe(false);
  });

  it("rejects a pin on a weapon that cannot hit the ground, does no damage or has no time", () => {
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
    for (const change of [
      { damage: 0 },
      { targets: ["air"] as UnitDefinition["targets"] },
      { pin: { ticks: 0, immunityTicks: 160 } },
      { pin: { ticks: 60, immunityTicks: -1 } },
      { pin: { ticks: 1.5, immunityTicks: 160 } },
    ])
      expect(
        () => validateDefinitions(withKind("attack-dog", change)),
        JSON.stringify(change),
      ).toThrow("Invalid attack-dog.pin");
    expect(() =>
      validateDefinitions(
        withKind("turret", { pin: { ticks: 60, immunityTicks: 160 } }),
      ),
    ).toThrow("Invalid turret.pin");
  });
});
