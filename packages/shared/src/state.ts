import type { PlayerId, Point, Battlefield } from "./world";
import type { Entity } from "./entities";
import type { GameCommand } from "./commands";

export interface PlayerState {
  credits: number;
  gathered: number;
  lost: number;
  produced: number;
  /** First tick at which this player may place another building. */
  nextBuildTick: number;
}

export interface BattleEvent {
  tick: number;
  type:
    | "shot"
    | "destroyed"
    | "produced"
    | "delivered"
    | "airstrike-impact"
    | "heal"
    | "heal-pulse"
    | "base-blast";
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

/**
 * A player's once-per-match Base Blast. It stays in the state after it
 * detonates, so a player who used it can't start another.
 */
export interface BaseBlast {
  owner: PlayerId;
  headquartersId: number;
  /** Tick of the command that started the charge. */
  startTick: number;
}

export interface GameState {
  airstrikes: AirstrikeFlight[];
  baseBlasts: BaseBlast[];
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
