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

export type MapId = "verdant-divide" | "alpine-spring";
export const DEFAULT_MAP_ID: MapId = "verdant-divide";

export interface Battlefield {
  /** Older snapshots and the original battlefield omit the map identity. */
  id?: MapId;
  cableCar?: { stations: [Point, Point] };
  width: number;
  height: number;
  terrain: number[];
  deposits: ResourceDeposit[];
}
