export const TICKS_PER_SECOND = 20;

export const TILE = 1000;

export const TERRAIN_OPEN = 0;
export const TERRAIN_ROCK = 1;
export const TERRAIN_LAKE = 2;
/** 3 is reserved for road tiles in the expanded map (#137). */
export const TERRAIN_FOREST = 4;
export const TERRAIN_BRIDGE = 3;
export const TERRAIN_SPARSE_FOREST = 6;
export const TERRAIN_MUD = 7;

export type TerrainKind =
  | typeof TERRAIN_OPEN
  | typeof TERRAIN_ROCK
  | typeof TERRAIN_LAKE
  | typeof TERRAIN_FOREST
  | typeof TERRAIN_BRIDGE
  | typeof TERRAIN_SPARSE_FOREST
  | typeof TERRAIN_MUD;

export type PlayerId = 0 | 1;

export interface Point {
  x: number;
  y: number;
}

export interface ResourceDeposit extends Point {
  id: number;
  amount: number;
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
