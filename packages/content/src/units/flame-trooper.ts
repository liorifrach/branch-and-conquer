import type { UnitDefinition } from "@bac/shared";

export const FLAME_HALF_ANGLE = Math.PI / 6;

export const flameTrooperDefinition: UnitDefinition = {
  name: "Flame Trooper",
  description: "Short-range cone attack against infantry",
  category: "unit",
  behavior: "combat",
  health: 130,
  cost: 160,
  buildTicks: 140,
  movement: { speed: 70 },
  radius: 185,
  vision: 5000,
  shield: 0,
  armor: "light",
  weapon: { class: "rifle", damage: 18, range: 1800, cooldown: 30 },
  targets: ["ground"],
  setupTicks: 1,
  interceptsDrones: false,
};
