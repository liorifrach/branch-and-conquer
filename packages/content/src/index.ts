import { DEFINITIONS } from "./units";
import { validateDefinitions } from "./validation";
validateDefinitions(DEFINITIONS);
export { DEFINITIONS };
export {
  ANTI_TANK_DRONE_IMPACT_FRACTION,
  DRONE_INFANTRY_IMPACT,
  isDroneTarget,
  isInfantry,
} from "./units/anti-tank-drone";
export {
  UNIT_KINDS,
  canAttack,
  cargoCapacity,
  isHarvester,
  isUnitKind,
} from "./units";
export { validateDefinitions };
export { tileCenter } from "./coordinates";
export { createBattlefield } from "./maps/verdant-divide";
export { TERRAIN_ROCK, TERRAIN_WATER } from "./maps/terrain";
export { COPPER_MESA } from "./maps/copper-spring";
export { BATTLEFIELDS, DEFAULT_BATTLEFIELD } from "./maps";
export * from "./rules";
export * from "./airstrikes";
export * from "./buildings";
export * from "./healing";
export * from "./upgrades";
export * from "./damage";
