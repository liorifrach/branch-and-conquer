import { describe, expect, it } from "vitest";
import type { EntityKind, UnitDefinition } from "@bac/shared";
import { DEFINITIONS, validateDefinitions } from "@bac/content";

const KIND = "troop-transport";
const TRANSPORT = DEFINITIONS[KIND];

/** The definitions with one kind's entry changed. */
const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

describe("the Troop Transport's definition (#392)", () => {
  it("is a fast, fragile, unarmed unit with room for four Sentinels", () => {
    expect(TRANSPORT.behavior).toBe("transport");
    expect(TRANSPORT.transport).toEqual({ capacity: 4 });
    expect(TRANSPORT.damage).toBe(0);
    expect(TRANSPORT.weapon).toBeNull();
    expect(TRANSPORT.speed).toBeGreaterThan(DEFINITIONS.soldier.speed);
    expect(TRANSPORT.layer ?? "ground").toBe("ground");
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
  });

  it("rejects a transport that fights, flies, has no room, or is not one", () => {
    expect(() =>
      validateDefinitions(
        withKind(KIND, { damage: 5, range: 3000, cooldown: 10 }),
      ),
    ).toThrow(`Invalid ${KIND}.transport`);
    expect(() => validateDefinitions(withKind(KIND, { layer: "air" }))).toThrow(
      `Invalid ${KIND}.transport`,
    );
    for (const capacity of [0, -1, 2.5])
      expect(() =>
        validateDefinitions(withKind(KIND, { transport: { capacity } })),
      ).toThrow(`Invalid ${KIND}.transport`);
    expect(() =>
      validateDefinitions(withKind("soldier", { transport: { capacity: 4 } })),
    ).toThrow("Invalid soldier.transport");
    expect(() =>
      validateDefinitions(withKind(KIND, { transport: undefined })),
    ).toThrow(`Invalid ${KIND}.transport`);
  });
});
