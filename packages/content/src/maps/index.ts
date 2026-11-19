import type { MapId } from "@bac/shared";

export { alpineHeadquarters, createAlpineSpring } from "./alpine-spring";
export { createBattlefield } from "./verdant-divide";

const MAP_NAMES: Record<MapId, string> = {
  "verdant-divide": "Verdant Divide",
  "alpine-spring": "Alpine Spring",
};

export function mapName(id: MapId): string {
  return MAP_NAMES[id];
}
