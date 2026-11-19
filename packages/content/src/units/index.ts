import type { EntityKind, UnitDefinition, UnitKind } from "@bac/shared";
import { headquartersDefinition } from "./headquarters";
import { soldierDefinition } from "./soldier";
import { artilleryDefinition } from "./artillery";
import { tankDefinition } from "./tank";
import { shieldedSentinelDefinition } from "./shielded-sentinel";
import { harvesterDefinition } from "./harvester";
import { turretDefinition } from "./turret";
import { sniperTowerDefinition } from "./sniper-tower";
import { medicDefinition } from "./medic";
import { antiTankDroneDefinition } from "./anti-tank-drone";
export const DEFINITIONS: Record<EntityKind, UnitDefinition> = {
  headquarters: headquartersDefinition,
  soldier: soldierDefinition,
  artillery: artilleryDefinition,
  tank: tankDefinition,
  "anti-tank-drone": antiTankDroneDefinition,
  "shielded-sentinel": shieldedSentinelDefinition,
  harvester: harvesterDefinition,
  turret: turretDefinition,
  "sniper-tower": sniperTowerDefinition,
  medic: medicDefinition,
};

export const UNIT_KINDS = (Object.keys(DEFINITIONS) as EntityKind[]).filter(
  (kind): kind is UnitKind => DEFINITIONS[kind].category === "unit",
);

export function canAttack(kind: EntityKind): boolean {
  const def = DEFINITIONS[kind];
  return hasWeapon(kind) || def.behavior === "intercept";
}

export function isUnitKind(value: unknown): value is UnitKind {
  return typeof value === "string" && UNIT_KINDS.includes(value as UnitKind);
}

/** Shared capability checks for orders and their presentation. */
export function canMove(kind: EntityKind): boolean {
  return DEFINITIONS[kind].movement !== undefined;
}

export function hasWeapon(kind: EntityKind): boolean {
  return DEFINITIONS[kind].weapon !== undefined;
}
