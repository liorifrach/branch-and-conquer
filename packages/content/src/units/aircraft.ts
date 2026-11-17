import type { UnitDefinition } from "@bac/shared";
export const aircraftDefinition: UnitDefinition = {
  name: "Aircraft",
  description: "Fast flyer that raids ground targets",
  category: "unit",
  behavior: "combat",
  // A raider: about twice a Sentinel's speed, fragile, and dearer than a
  // Sentinel. It flies over rocks, buildings and ground units, but Sentinels
  // and Turrets can shoot it down, so it needs to strike and leave. It hits
  // ground targets only and is not affected by mines or airstrikes. See
  // aircraft.test.ts for the raid and escort trials.
  health: 90,
  cost: 220,
  buildTicks: 220,
  speed: 170,
  radius: 200,
  damage: 10,
  range: 2500,
  cooldown: 12,
  shield: 0,
  layer: "air",
  targets: ["ground"],
};
