import type Phaser from "phaser";
import type { EntityKind, PlayerId, Point } from "@bac/shared";
import { WORLD_TO_SCREEN } from "../../rendering/metrics";
import { DIRECTIONS, directionFrame } from "./direction";
import soldier0 from "./soldier-0.png";
import soldier1 from "./soldier-1.png";

/**
 * Pre-rendered 3D unit sprites. Sheets are baked offline by tools/sprite-baker
 * from a glTF model: one row of frames per team, frame 0 facing right and
 * turning clockwise on screen. See tools/sprite-baker/README.md.
 */
const FRAME = 96;
export { DIRECTIONS, directionFrame };

interface DirectionalSheet {
  urls: Record<PlayerId, string>;
  /** Size of one frame on screen at zoom 1. */
  displaySize: number;
  /** Where the unit's feet are inside a frame (from the baker's output). */
  origin: { x: number; y: number };
  /** Height of the figure above its feet on screen, for the health bar. */
  height: number;
}

const SHEETS: Partial<Record<EntityKind, DirectionalSheet>> = {
  soldier: {
    urls: { 0: soldier0, 1: soldier1 },
    displaySize: 80,
    origin: { x: 0.5, y: 0.699 },
    height: 37,
  },
};

export function directionalSheet(
  kind: EntityKind,
): DirectionalSheet | undefined {
  return SHEETS[kind];
}

export const sheetTexture = (kind: EntityKind, owner: PlayerId): string =>
  `${kind}-3d-${owner}`;

export function preloadUnitSheets(scene: Phaser.Scene): void {
  for (const [kind, sheet] of Object.entries(SHEETS))
    for (const owner of [0, 1] as const)
      scene.load.spritesheet(
        sheetTexture(kind as EntityKind, owner),
        sheet.urls[owner],
        { frameWidth: FRAME, frameHeight: FRAME },
      );
}

/** Share of a figure's height, from the feet up, that counts as its body. */
const BODY_SHARE = 0.7;

/**
 * Distance in simulation units from a clicked point to an entity. A standing
 * figure's position is at its feet and its body rises above them on screen, so
 * it is measured to the line from its feet to its chest. A click on the body
 * is then closer to that figure than to the feet of one standing behind it.
 */
export function clickDistance(
  entity: Point & { kind: EntityKind },
  point: Point,
): number {
  const sheet = SHEETS[entity.kind];
  const body = sheet ? (sheet.height * BODY_SHARE) / WORLD_TO_SCREEN : 0;
  const above = Math.max(0, Math.min(body, entity.y - point.y));
  return Math.hypot(point.x - entity.x, point.y - (entity.y - above));
}

/** A rectangle of a source image to show as a portrait. */
export interface PortraitRegion {
  image: HTMLImageElement | HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The frame of `kind`'s baked sheet that faces the viewer, if it has one. */
export function portraitFrame(
  scene: Phaser.Scene,
  kind: EntityKind,
  owner: PlayerId,
): PortraitRegion | undefined {
  const key = sheetTexture(kind, owner);
  if (!SHEETS[kind] || !scene.textures?.exists(key)) return undefined;
  const image = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  // Frame 4 faces down the screen, toward the viewer.
  return { image, x: 4 * FRAME, y: 0, width: FRAME, height: FRAME };
}
