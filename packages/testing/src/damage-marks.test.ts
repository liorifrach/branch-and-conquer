import { describe, expect, it } from "vitest";
import type { Entity } from "@bac/shared";
import { showsDamage } from "../../../apps/web/src/rendering/damage";

const at = (kind: Entity["kind"], health: number, maxHealth = 300) => ({
  kind,
  health,
  maxHealth,
  construction: 0,
});

describe("battle damage marks", () => {
  it("appear at one third of maximum health or less, not above", () => {
    expect(showsDamage(at("tank", 101))).toBe(false);
    expect(showsDamage(at("tank", 100))).toBe(true);
    expect(showsDamage(at("tank", 1))).toBe(true);
    // A maximum that does not divide by three: 100 of 301 is below a third.
    expect(showsDamage(at("tank", 100, 301))).toBe(true);
    expect(showsDamage(at("tank", 101, 301))).toBe(false);
  });

  it("are shown for vehicles and buildings, not other units", () => {
    for (const kind of [
      "headquarters",
      "tank",
      "artillery",
      "turret",
      "sniper-tower",
    ] as const)
      expect(showsDamage(at(kind, 10)), kind).toBe(true);
    for (const kind of [
      "soldier",
      "shielded-sentinel",
      "medic",
      "harvester",
    ] as const)
      expect(showsDamage(at(kind, 10)), kind).toBe(false);
  });

  it("are not shown on a construction site or a destroyed entity", () => {
    expect(showsDamage({ ...at("turret", 10), construction: 50 })).toBe(false);
    expect(showsDamage(at("turret", 0))).toBe(false);
  });

  it("go away when the health returns above one third", () => {
    const building = at("turret", 50);
    expect(showsDamage(building)).toBe(true);
    building.health = 150;
    expect(showsDamage(building)).toBe(false);
  });
});
