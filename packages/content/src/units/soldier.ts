import type { UnitDefinition } from "@bac/shared";
export const soldierDefinition: UnitDefinition = {
  name: "Sentinel",
  description: "Basic combat unit",
  category: "unit",
  behavior: "combat",
  health: 110,
  cost: 90,
  buildTicks: 100,
  movement: { speed: 85 },
  radius: 185,
  weapon: { class: "rifle", damage: 13, range: 3000, cooldown: 15 },
  vision: 5000,
  shield: 0,
  // Rifles cannot bring down the Attack Helicopter: only Tanks, Turrets
  // and dedicated anti-air answer it.
  targets: ["ground"],
  armor: "light",
};
