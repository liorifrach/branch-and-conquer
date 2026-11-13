import type Phaser from "phaser";
import { UNIT_KINDS } from "@bac/content";
import type { EntityKind, PlayerId } from "@bac/shared";
import { portraitImage } from "../art/units3d";
import { entityTexture } from "../art/entity-textures";
import { $ } from "./dom";

export function unitPortrait(
  scene: Phaser.Scene,
  kind: EntityKind,
  owner: PlayerId,
): string {
  const painted = scene.textures
    .get(entityTexture(kind, owner))
    .getSourceImage() as HTMLCanvasElement;
  return portraitImage(scene, kind, owner) ?? painted.toDataURL();
}

export function showProductionPortraits(scene: Phaser.Scene): void {
  for (const kind of UNIT_KINDS) {
    $<HTMLImageElement>(`produce-portrait-${kind}`).src = unitPortrait(
      scene,
      kind,
      0,
    );
  }
}
