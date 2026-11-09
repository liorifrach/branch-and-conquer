import type { Point, PlayerId } from "@bac/shared";

export const distance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

export const point = (e: Point): Point => ({ x: e.x, y: e.y });

export const other = (owner: PlayerId): PlayerId => (owner === 0 ? 1 : 0);
