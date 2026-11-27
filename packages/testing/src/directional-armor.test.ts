import { describe, expect, it } from "vitest";
import {
  DEFINITIONS,
  FRONT_ARC_DEGREES,
  REAR_ARC_DEGREES,
  validateDefinitions,
} from "@bac/content";
import type { EntityKind, UnitDefinition } from "@bac/shared";

// Directional Tank armor (#633): stronger from the front, weaker from the
// rear, for direct shots only.

const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

describe("directional armor data (#633)", () => {
  it("gives the Tank a stronger front and a weaker rear, and no one else any", () => {
    expect(DEFINITIONS.tank.directionalArmor).toEqual({
      front: 75,
      side: 100,
      rear: 150,
    });
    const others = (Object.keys(DEFINITIONS) as EntityKind[]).filter(
      (kind) => kind !== "tank" && DEFINITIONS[kind].directionalArmor,
    );
    expect(others).toEqual([]);
    expect(FRONT_ARC_DEGREES + REAR_ARC_DEGREES).toBeLessThan(180);
  });

  it("rejects fractional or missing percentages, buildings, flyers and immobile units", () => {
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
    const armor = { front: 75, side: 100, rear: 150 };
    for (const [kind, change] of [
      ["tank", { directionalArmor: { ...armor, front: 0 } }],
      ["tank", { directionalArmor: { ...armor, rear: 1.5 } }],
      ["turret", { directionalArmor: armor }],
      ["aircraft", { directionalArmor: armor }],
      ["tank", { movement: undefined }],
    ] as [EntityKind, Partial<UnitDefinition>][])
      expect(
        () => validateDefinitions(withKind(kind, change)),
        `${kind} ${JSON.stringify(change)}`,
      ).toThrow(`Invalid ${kind}`);
  });
});
