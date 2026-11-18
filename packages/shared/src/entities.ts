import type { PlayerId, Point } from "./world";

export type EntityKind =
  | "headquarters"
  | "soldier"
  | "artillery"
  | "tank"
  | "shielded-sentinel"
  | "harvester"
  | "turret"
  | "sniper-tower"
  | "medic";

/** Stationary kinds that occupy tiles and block movement. */
export type BuildingKind = "headquarters" | "turret" | "sniper-tower";

/** Mobile kinds produced at the headquarters. */
export type UnitKind = Exclude<EntityKind, BuildingKind>;

/** Buildings players can place on the battlefield. */
export type ConstructibleKind = Exclude<BuildingKind, "headquarters">;

export interface UnitDefinition {
  name: string;
  description: string;
  category: "unit" | "building";
  /** `defense` fires at enemies in range and never moves. */
  behavior: "combat" | "harvest" | "stationary" | "defense";
  health: number;
  cost: number;
  buildTicks: number;
  speed: number;
  radius: number;
  damage: number;
  range: number;
  cooldown: number;
  /**
   * How far this entity reveals the battlefield for its owner, in world
   * units. At least its weapon range, so it never needs to shoot at
   * something it has not revealed.
   */
  vision: number;
  shield: number;
  /**
   * A siege weapon whose range exceeds its sight: it fires only at enemies
   * that one of its owner's units or buildings currently sees, shells the
   * last spotted position briefly after losing sight, and never chases.
   */
  needsSpotter?: boolean;
  /** Targets closer than this (to their edge, in world units) cannot be hit. */
  minRange?: number;
}

/**
 * A siege weapon's memory of its last spotted target: it keeps shelling
 * this position until `until` (exclusive) after the target leaves sight.
 */
export interface FireMission extends Point {
  targetId: number;
  until: number;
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
  shield: number;
  maxShield: number;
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
  /** Construction ticks left; a building is inactive until this reaches 0. */
  construction: number;
  /** A siege weapon's last spotted target (see FireMission), else null. */
  fireMission: FireMission | null;
  /**
   * An ongoing repair: `amount` health was paid for and is restored evenly
   * over the repair's fixed duration; `remaining` ticks are left.
   */
  repair: { remaining: number; amount: number } | null;
  /** First tick at which this building may start another repair. */
  nextRepairTick: number;
  /** First tick at which a healer's pulse may heal this unit again. */
  nextHealTick: number;
}
