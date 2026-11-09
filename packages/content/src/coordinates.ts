import { TILE, type Point } from "@bac/shared";

export const tileCenter = (x: number, y: number): Point => ({
  x: x * TILE + TILE / 2,
  y: y * TILE + TILE / 2,
});
