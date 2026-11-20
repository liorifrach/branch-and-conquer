import { DEFINITIONS } from "./units";
import { validateDefinitions } from "./validation";
import { createBattlefield } from "./maps/verdant-divide";
import {
  SUPPLY_CENTRE,
  VERDANT_DIVIDE_SUPPLY_REGION,
  validateSupplyCentre,
  validateSupplySites,
} from "./maps/verdant-divide-supply-sites";
validateDefinitions(DEFINITIONS);
validateSupplySites(createBattlefield(), VERDANT_DIVIDE_SUPPLY_REGION);
validateSupplyCentre(VERDANT_DIVIDE_SUPPLY_REGION, SUPPLY_CENTRE);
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
export { createBattlefield };
export * from "./maps/verdant-divide-supply-sites";
export * from "./rules";
export * from "./airstrikes";
export * from "./buildings";
export * from "./healing";
export * from "./upgrades";
export * from "./damage";
export * from "./supply-drops";
