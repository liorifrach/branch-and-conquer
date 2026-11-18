import type { UnitDefinition } from "@bac/shared";

export const artilleryDefinition: UnitDefinition = {
  name: "Artillery",
  description: "Cross-map siege fire",
  category: "unit",
  behavior: "combat",
  health: 240,
  cost: 2500,
  buildTicks: 360,
  speed: 55,
  radius: 430,
  damage: 100,
  range: 32000,
  // It sees like a Tank. Beyond that it fires only where its side currently
  // sees, and it cannot hit anything close (needsSpotter, minRange).
  vision: 5000,
  needsSpotter: true,
  minRange: 6000,
  cooldown: 160,
  shield: 0,
};
