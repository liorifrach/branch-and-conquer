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
export { UNIT_KINDS, canAttack, isUnitKind } from "./units";
export { validateDefinitions };
export { tileCenter } from "./coordinates";
export { createBattlefield } from "./maps/verdant-divide";
export {
  createRandomBattlefield,
  RANDOM_MAP_VERSION,
  verifyRandomBattlefield,
} from "./maps/random-map";
export {
  TERRAIN_BRIDGE,
  TERRAIN_FOREST,
  TERRAIN_OPEN,
  TERRAIN_ROCK,
  TERRAIN_WATER,
} from "./maps/terrain";
export { COPPER_MESA } from "./maps/copper-spring";
export { BATTLEFIELDS, DEFAULT_BATTLEFIELD, isBattlefieldId } from "./maps";
export * from "./rules";
export * from "./airstrikes";
export * from "./buildings";
export * from "./healing";
export * from "./upgrades";
export * from "./damage";
