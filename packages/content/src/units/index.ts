import type { EntityKind, UnitDefinition } from "@bac/shared";
import { headquartersDefinition } from "./headquarters";
import { soldierDefinition } from "./soldier";
import { harvesterDefinition } from "./harvester";
export const DEFINITIONS: Record<EntityKind, UnitDefinition> = {
  headquarters: headquartersDefinition,
  soldier: soldierDefinition,
  harvester: harvesterDefinition,
};
