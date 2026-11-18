import type { EntityKind, UnitDefinition } from "@bac/shared";
import { tankDefinition } from "./tank";

export const ANTI_TANK_DRONE_IMPACT_FRACTION = 0.5;

export const DRONE_INFANTRY_IMPACT = {
  directFraction: 0.75,
  splashFraction: 0.5,
  tileRadius: 1,
  maxNeighbors: 3,
} as const;

export function isInfantry(kind: EntityKind): boolean {
  return kind === "soldier" || kind === "shielded-sentinel" || kind === "medic";
}

export function isDroneTarget(kind: EntityKind): boolean {
  return kind === "tank" || isInfantry(kind);
}

export const antiTankDroneDefinition: UnitDefinition = {
  name: "Anti-Tank Drone",
  description: "Single-use interceptor against Tanks and infantry",
  category: "unit",
  layer: "air",
  behavior: "intercept",
  health: 90,
  cost: 500,
  buildTicks: Math.ceil(tankDefinition.buildTicks / 2),
  speed: 240,
  radius: 180,
  // The attack command recognizes a positive damage value. Impact damage
  // uses the actual target’s max health, and there is no repeated firing.
  damage: Math.ceil(tankDefinition.health * ANTI_TANK_DRONE_IMPACT_FRACTION),
  range: 180,
  cooldown: 1,
  shield: 0,
};
