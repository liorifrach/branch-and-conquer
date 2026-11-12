import type { PlayerId, Point, Battlefield } from "./world";
import type { Entity } from "./entities";
import type { GameCommand } from "./commands";

export interface PlayerState {
  credits: number;
  gathered: number;
  lost: number;
  produced: number;
}

export interface BattleEvent {
  tick: number;
  type: "shot" | "destroyed" | "produced" | "delivered";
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

export interface GameState {
  mines: CrystalMine[];
  version: 1;
  seed: number;
  randomState: number;
  tick: number;
  nextId: number;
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
