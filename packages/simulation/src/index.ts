export { createGame } from "./create-game";
export { spawnEntity, headquarters, closestDeposit } from "./entities";
export { distance, other } from "./geometry";
export { submitCommand, validateCommand } from "./commands/validation";
export { productionRefund } from "./systems/production";
export { step } from "./step";
export { airstrikeAvailability } from "./systems/airstrikes";
export { serialize, restore, hashState } from "./serialization";
export {
  researchCheck,
  researchComplete,
  researchRemaining,
  weaponDamage,
} from "./research";
export { findPath, nearestWalkable, walkable } from "./pathfinding";
export {
  blockedByStructure,
  footprintCovers,
  isBuilding,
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
