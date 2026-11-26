import type { UnitDefinition } from "@bac/shared";

/** First balance pass: a costly, slow surface ship for sustained naval assaults. */
export const warshipDefinition: UnitDefinition = {
  name: "Warship",
  description: "Large armored ship with a long-range heavy naval cannon",
  category: "unit",
  domain: "water",
  producer: "port",
  behavior: "combat",
  health: 720,
  cost: 650,
  buildTicks: 480,
  speed: 42,
  radius: 480,
  damage: 90,
  range: 5000,
  vision: 7500,
  cooldown: 50,
  shield: 0,
  armor: "heavy",
  weapon: "cannon",
  targets: ["ground"],
};
