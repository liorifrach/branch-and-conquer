import type { EntityKind, UnitDefinition, UnitKind } from "@bac/shared";
import { headquartersDefinition } from "./headquarters";
import { soldierDefinition } from "./soldier";
import { shieldedSentinelDefinition } from "./shielded-sentinel";
import { harvesterDefinition } from "./harvester";
import { turretDefinition } from "./turret";
export const DEFINITIONS: Record<EntityKind, UnitDefinition> = {
  headquarters: headquartersDefinition,
  soldier: soldierDefinition,
  "shielded-sentinel": shieldedSentinelDefinition,
  harvester: harvesterDefinition,
  turret: turretDefinition,
};

export const UNIT_KINDS = (Object.keys(DEFINITIONS) as EntityKind[]).filter(
  (kind): kind is UnitKind => DEFINITIONS[kind].category === "unit",
);

export function isUnitKind(value: unknown): value is UnitKind {
  return typeof value === "string" && UNIT_KINDS.includes(value as UnitKind);
}
