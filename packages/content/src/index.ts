import { DEFINITIONS } from "./units";
import { validateDefinitions } from "./validation";
import { createBattlefield } from "./maps/verdant-divide";
import {
  VERDANT_DIVIDE_SUPPLY_SITES,
  validateSupplySites,
} from "./maps/verdant-divide-supply-sites";
validateDefinitions(DEFINITIONS);
validateSupplySites(createBattlefield(), VERDANT_DIVIDE_SUPPLY_SITES);
export { DEFINITIONS };
export { UNIT_KINDS, isUnitKind } from "./units";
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
