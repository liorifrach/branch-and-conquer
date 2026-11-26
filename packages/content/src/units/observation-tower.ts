import type { UnitDefinition } from "@bac/shared";

// An unarmed watchtower (#351): its value is information, not damage. Once
// built it explores a wide circle around it through ordinary vision, so the
// ground it reveals stays explored like any scouted ground. Values are
// starting points tuned in play.
export const observationTowerDefinition: UnitDefinition = {
  name: "Observation Tower",
  description: "Unarmed; reveals a wide area around it",
  category: "building",
  behavior: "stationary",
  health: 250,
  cost: 250,
  buildTicks: 200,
  speed: 0,
  radius: 450,
  damage: 0,
  range: 0,
  cooldown: 0,
  shield: 0,
  armor: "structure",
  weapon: null,
  // 14 tiles once finished (a Sniper Tower sees 8.5); a building site's
  // ordinary short sight while under construction.
  vision: 14000,
  constructionVision: 2500,
};
