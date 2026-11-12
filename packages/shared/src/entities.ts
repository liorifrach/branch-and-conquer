import type { PlayerId, Point } from "./world";

export type EntityKind = "headquarters" | "soldier" | "harvester";

export type UnitKind = Exclude<EntityKind, "headquarters">;

export interface UnitDefinition {
  name: string;
  description: string;
  category: "unit" | "building";
  behavior: "combat" | "harvest" | "stationary";
  health: number;
  cost: number;
  buildTicks: number;
  speed: number;
  radius: number;
  damage: number;
  range: number;
  cooldown: number;
}

export type Order =
  | { type: "idle" }
  | { type: "move" | "attack-move"; destination: Point }
  | { type: "attack"; targetId: number }
  | { type: "escort"; targetId: number }
  | { type: "harvest"; depositId: number | null };

export interface Production {
  kind: UnitKind;
  remaining: number;
  total: number;
}

export interface Entity extends Point {
  id: number;
  owner: PlayerId;
  kind: EntityKind;
  health: number;
  maxHealth: number;
  order: Order;
  path: Point[];
  pathGoal: string;
  blockedTicks: number;
  nextAttack: number;
  facing: number;
  cargo: number;
  harvestProgress: number;
  queue: Production[];
  rally: Point;
}
