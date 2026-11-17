import type { UnitDefinition } from "@bac/shared";
import { tankDefinition } from "./tank";

export const antiTankDroneDefinition: UnitDefinition = {
  name: "Anti-Tank Drone",
  description: "Single-use interceptor against Tanks",
  category: "unit",
  behavior: "intercept",
  health: 90,
  cost: 500,
  buildTicks: Math.ceil(tankDefinition.buildTicks / 2),
  speed: 240,
  radius: 180,
  damage: Math.ceil(tankDefinition.health / 2),
  range: 180,
  cooldown: 1,
  shield: 0,
};
