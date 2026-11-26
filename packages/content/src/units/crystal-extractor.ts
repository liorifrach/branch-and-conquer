import type { UnitDefinition } from "@bac/shared";

// A stationary machine built beside a crystal field (#350). Once finished it
// mines that field's finite stock by itself, so it trades credits now for a
// defended, exposed income later. Values are starting points tuned in play.
export const crystalExtractorDefinition: UnitDefinition = {
  name: "Crystal Extractor",
  description: "Mines a nearby crystal field by itself",
  category: "building",
  behavior: "extract",
  health: 400,
  cost: 600,
  buildTicks: 300,
  speed: 0,
  radius: 450,
  damage: 0,
  range: 0,
  cooldown: 0,
  shield: 0,
  armor: "structure",
  weapon: null,
  vision: 2500,
  // 10 crystals every 3 s from a field within 2 tiles.
  extractor: { amount: 10, intervalTicks: 60, rangeTiles: 2 },
};
