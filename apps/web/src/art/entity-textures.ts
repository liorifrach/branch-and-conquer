import type Phaser from "phaser";
import type { EntityKind, PlayerId } from "@bac/shared";
import { texture } from "./drawing";
import { drawSoldier } from "./units/soldier";
import { drawHarvester } from "./units/harvester";
import { drawHeadquarters } from "./units/headquarters";
const colors = { 0: "#73c8f5", 1: "#f57d68" } as const;
export function createEntityTextures(scene: Phaser.Scene): void {
  for (const owner of [0, 1] as const) {
    const accent = colors[owner];
    texture(scene, `soldier-${owner}`, 64, (c) => drawSoldier(c, accent));
    texture(scene, `harvester-${owner}`, 96, (c) => drawHarvester(c, accent));
    texture(scene, `headquarters-${owner}`, 192, (c) =>
      drawHeadquarters(c, accent),
    );
  }
}
export const entityTexture = (kind: EntityKind, owner: PlayerId): string =>
  `${kind}-${owner}`;
