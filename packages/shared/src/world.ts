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

export interface Battlefield {
  width: number;
  height: number;
  terrain: number[];
  deposits: ResourceDeposit[];
}
