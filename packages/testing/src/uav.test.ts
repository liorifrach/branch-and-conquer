import { describe, expect, it } from "vitest";
import type { EntityKind, UnitDefinition } from "@bac/shared";
import { DEFINITIONS, validateDefinitions } from "@bac/content";
import { autoTargetable, canTarget, orderTargetCheck } from "@bac/simulation";

const kinds = Object.keys(DEFINITIONS) as EntityKind[];
const armed = kinds.filter((kind) => DEFINITIONS[kind].damage > 0);

/** The definitions with one kind's entry changed. */
const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

describe("the UAV's altitude (#589)", () => {
  it("is out of reach of every weapon except the Attack Helicopter and the Iron Dome", () => {
    const reach = armed.filter((kind) => canTarget({ kind }, { kind: "uav" }));
    expect(reach.sort()).toEqual(["aircraft", "iron-dome"]);
  });

  it("leaves every other flyer reachable as before", () => {
    // Tanks, Turrets and the Iron Dome still answer the Attack Helicopter:
    // only the UAV flies high.
    for (const kind of ["turret", "tank", "iron-dome"] as const)
      expect(canTarget({ kind }, { kind: "aircraft" }), kind).toBe(true);
  });

  it("strikes the ground only", () => {
    expect(canTarget({ kind: "uav" }, { kind: "tank" })).toBe(true);
    expect(canTarget({ kind: "uav" }, { kind: "headquarters" })).toBe(true);
    expect(canTarget({ kind: "uav" }, { kind: "aircraft" })).toBe(false);
    expect(canTarget({ kind: "uav" }, { kind: "uav" })).toBe(false);
  });

  it("rejects a high flyer on the ground, a reach without anti-air and a bad load", () => {
    expect(() =>
      validateDefinitions(withKind("tank", { highAltitude: true })),
    ).toThrow("Invalid tank.highAltitude");
    expect(() =>
      validateDefinitions(withKind("tank", { reachesHighAltitude: true })),
    ).not.toThrow();
    expect(() =>
      validateDefinitions(
        withKind("artillery", {
          targets: ["ground"],
          reachesHighAltitude: true,
        }),
      ),
    ).toThrow("Invalid artillery.reachesHighAltitude");
    for (const munitions of [
      { load: 0, rearmTicks: 300 },
      { load: 15, rearmTicks: 0 },
      { load: 1.5, rearmTicks: 300 },
    ])
      expect(() => validateDefinitions(withKind("uav", { munitions }))).toThrow(
        "Invalid uav.munitions",
      );
  });
});

describe("the UAV holds fire (#589)", () => {
  it("never picks a target by itself", () => {
    for (const kind of kinds)
      expect(autoTargetable("uav", kind), kind).toBe(false);
  });

  it("accepts an ordered ground target and refuses an air one with a reason", () => {
    for (const kind of ["soldier", "tank", "headquarters"] as const)
      expect(orderTargetCheck("uav", kind), kind).toEqual({ ok: true });
    expect(orderTargetCheck("uav", "aircraft")).toEqual({
      ok: false,
      reason: "The UAV strikes ground targets only.",
    });
  });
});
