import type { UnitDefinition } from "@bac/shared";

export const scoutDefinition: UnitDefinition = {
  name: "Scout",
  description: "Fast, lightly armed infantry with extended sight",
  category: "unit",
  behavior: "combat",
  health: 80,
  cost: 120,
  buildTicks: 120,
  speed: 105,
  radius: 185,
  damage: 8,
  range: 2500,
  cooldown: 20,
  vision: 7000,
  shield: 0,
  armor: "light",
  weapon: "rifle",
  targets: ["ground"],
};
