export { createGame } from "./create-game";
export { spawnEntity, headquarters, closestDeposit } from "./entities";
export { distance, other } from "./geometry";
export { submitCommand, validateCommand } from "./commands/validation";
export { sellCheck, sellRefund, sellSummary } from "./commands/sell";
export type { SellSummary } from "./commands/sell";
export { productionRefund } from "./systems/production";
export { step } from "./step";
export { canTarget, isAirborne, layerOf } from "./targeting";
export { airstrikeAvailability } from "./systems/airstrikes";
export { serialize, restore, hashState } from "./serialization";
export { findPath, nearestWalkable, walkable } from "./pathfinding";
export {
  blockedByStructure,
  footprintCovers,
  isBuilding,
  isGroundUnit,
  isUnit,
  occupiesTile,
  tileOf,
} from "./buildings/occupancy";
export {
  buildCooldownRemaining,
  buildReadiness,
  footprintTiles,
  placementCheck,
  siteCheck,
  underConstruction,
} from "./buildings/placement";
export {
  repairCheck,
  repairCooldownRemaining,
  repairPrice,
  repairStep,
} from "./buildings/repair";

export type { DamageObserver } from "./entities";
