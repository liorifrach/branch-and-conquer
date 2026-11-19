import type { PlayerId, Point, Battlefield } from "./world";
import type { Entity } from "./entities";
import type { GameCommand } from "./commands";

/** One-time research a player can buy at its headquarters. */
export type UpgradeKind = "sentinel-weapons";

export interface PlayerState {
  credits: number;
  gathered: number;
  lost: number;
  produced: number;
  /** First tick at which this player may place another building. */
  nextBuildTick: number;
  /**
   * Research bought by this player: the tick at which each upgrade takes
   * effect. A missing key means the upgrade has not been bought.
   */
  upgrades: Partial<Record<UpgradeKind, number>>;
  /** Strike drones ready to launch (#159). */
  drones: number;
  /** Tick at which the next drone is earned while below the maximum. */
  nextDroneTick: number;
}

export interface BattleEvent {
  tick: number;
  type:
    | "shot"
    | "destroyed"
    | "produced"
    | "delivered"
    | "crystal-pickup"
    | "airstrike-impact"
    | "drone-launch"
    | "drone-impact"
    | "drone-down"
    | "intercept"
    | "heal"
    | "heal-pulse";
  entityId: number;
  from: Point;
  to: Point;
  owner: PlayerId;
}

export interface CrystalMine {
  owner: PlayerId;
  tileX: number;
  tileY: number;
}

export interface AirstrikeFlight {
  owner: PlayerId;
  headquartersId: number;
  tileX: number;
  tileY: number;
  startTick: number;
}

/** A strike drone in flight from its headquarters to a target tile. */
export interface DroneFlight {
  /** Unique within the match, taken from the entity id sequence. */
  id: number;
  owner: PlayerId;
  headquartersId: number;
  /** Current position, in world units. */
  x: number;
  y: number;
  tileX: number;
  tileY: number;
  health: number;
  launchTick: number;
}

export interface GameState {
  airstrikes: AirstrikeFlight[];
  drones: DroneFlight[];
  mines: CrystalMine[];
  version: 1;
  seed: number;
  randomState: number;
  tick: number;
  nextId: number;
  nextProductionId: number;
  map: Battlefield;
  entities: Entity[];
  players: [PlayerState, PlayerState];
  commands: GameCommand[];
  events: BattleEvent[];
  outcome: "playing" | "blue" | "red" | "draw";
}

export interface OpponentStrategy {
  commands(state: Readonly<GameState>, playerId: PlayerId): GameCommand[];
}
