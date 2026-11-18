import type { PlayerId, Point, Battlefield } from "./world";
import type { Entity, EntityKind } from "./entities";
import type { GameCommand } from "./commands";

export interface PlayerState {
  credits: number;
  gathered: number;
  lost: number;
  produced: number;
  /** First tick at which this player may place another building. */
  nextBuildTick: number;
}

export type BattleEvent = {
  tick: number;
  entityId: number;
  from: Point;
  to: Point;
  owner: PlayerId;
} & (
  | {
      type: "delivered";
      /** Older snapshots can contain deliveries without these presentation details. */
      amount?: number;
      receiverKind?: EntityKind;
    }
  | {
      type:
        | "shot"
        | "destroyed"
        | "produced"
        | "airstrike-impact"
        | "heal"
        | "heal-pulse";
    }
);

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

export interface GameState {
  airstrikes: AirstrikeFlight[];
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
