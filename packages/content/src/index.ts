import { DEFINITIONS } from "./units";
import { validateDefinitions } from "./validation";
validateDefinitions(DEFINITIONS);
export { DEFINITIONS };
export { ANTI_TANK_DRONE_IMPACT_FRACTION } from "./units/anti-tank-drone";
export { UNIT_KINDS, canAttack, isUnitKind } from "./units";
export { validateDefinitions };
export { tileCenter } from "./coordinates";
export {
  createBattlefield,
  TERRAIN_OPEN,
  TERRAIN_ROCK,
  TERRAIN_WATER,
  TERRAIN_BRIDGE,
  TERRAIN_FOREST,
  TERRAIN_RAMP,
  ELEVATION_VALLEY,
  ELEVATION_PLAIN,
  ELEVATION_HIGH_GROUND,
} from "./maps/verdant-divide";
export * from "./rules";
export * from "./airstrikes";
export * from "./buildings";
export * from "./healing";
export * from "./upgrades";
export * from "./damage";
