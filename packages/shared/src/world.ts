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
  /**
   * A salvage pile: the cargo a Harvester was carrying when it was destroyed.
   * Collected like any deposit, but only on an explicit harvest order, and
   * removed once empty. Absent on the map's own crystal fields.
   */
  salvage?: true;
}

export type BattlefieldId = "verdant-divide" | "copper-spring";

export interface Battlefield {
  /** Older Verdant Divide snapshots have no map identifier. */
  id?: BattlefieldId;
  width: number;
  height: number;
  terrain: number[];
  deposits: ResourceDeposit[];
}
