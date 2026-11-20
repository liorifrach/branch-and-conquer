export const TICKS_PER_SECOND = 20;

export const TILE = 1000;

export type PlayerId = 0 | 1;

export interface Point {
  x: number;
  y: number;
}

export interface ResourceDeposit extends Point {
  id: number;
  amount: number;
}

export type BattlefieldId = "verdant-divide" | "copper-spring" | "random";

export interface Battlefield {
  /** Older Verdant Divide snapshots have no map identifier. */
  id?: BattlefieldId;
  /** Procedural generator version for `"random"` maps; omitted on fixed maps. */
  generatorVersion?: number;
  width: number;
  height: number;
  terrain: number[];
  deposits: ResourceDeposit[];
}
