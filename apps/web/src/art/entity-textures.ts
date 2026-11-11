import type Phaser from "phaser";
import type { EntityKind, PlayerId } from "@bac/shared";
import { texture } from "./drawing";
import { PRESENTATION } from "./presentation";
export const TEAM_COLORS = { 0: "#73c8f5", 1: "#f57d68" } as const;
export function createEntityTextures(scene: Phaser.Scene): void {
  for (const owner of [0, 1] as const) {
    const accent = TEAM_COLORS[owner];
    for (const kind of Object.keys(PRESENTATION) as EntityKind[]) {
      const presentation = PRESENTATION[kind];
      texture(
        scene,
        entityTexture(kind, owner),
        presentation.textureSize,
        (context) => presentation.draw(context, accent),
      );
    }
  }
}
export const entityTexture = (kind: EntityKind, owner: PlayerId): string =>
  `${kind}-${owner}`;
