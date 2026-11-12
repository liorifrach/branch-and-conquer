import type Phaser from "phaser";
import type { EntityKind, PlayerId, Point } from "@bac/shared";
import { WORLD_TO_SCREEN } from "../../rendering/metrics";
import { DIRECTIONS, directionFrame } from "./direction";
import harvester0 from "./harvester-0.png";
import harvester1 from "./harvester-1.png";
import headquarters0 from "./headquarters-0.png";
import headquarters1 from "./headquarters-1.png";
import soldier0 from "./soldier-0.png";
import soldier1 from "./soldier-1.png";
import terrain from "./terrain.png";

/**
 * Pre-rendered 3D sprites. Sheets are baked offline by tools/sprite-baker from
 * glTF models. A unit sheet has one row of frames per team, frame 0 facing
 * right and turning clockwise on screen. See tools/sprite-baker/README.md.
 */
export { DIRECTIONS, directionFrame };

interface EntitySheet {
  urls: Record<PlayerId, string>;
  /** Size of one frame in the sheet, in pixels. */
  frame: number;
  /** True when the sheet has one frame per direction; false for one frame. */
  directional: boolean;
  /**
   * True for a standing figure whose position is at its feet; false for a
   * vehicle or building whose position is the middle of its footprint.
   */
  standing: boolean;
  /** Size of one frame on screen at zoom 1. */
  displaySize: number;
  /** Where the entity's position is inside a frame (from the baker's output). */
  origin: { x: number; y: number };
  /** Height on screen above the position, for the health bar. */
  height: number;
}

const SHEETS: Partial<Record<EntityKind, EntitySheet>> = {
  soldier: {
    urls: { 0: soldier0, 1: soldier1 },
    frame: 96,
    directional: true,
    standing: true,
    displaySize: 80,
    origin: { x: 0.5, y: 0.699 },
    height: 37,
  },
  harvester: {
    urls: { 0: harvester0, 1: harvester1 },
    frame: 80,
    directional: true,
    standing: false,
    displaySize: 84,
    origin: { x: 0.5, y: 0.619 },
    height: 30,
  },
  headquarters: {
    urls: { 0: headquarters0, 1: headquarters1 },
    frame: 256,
    directional: false,
    standing: false,
    displaySize: 236,
    // A little above the baker's origin, so the walls sit on the base pad.
    origin: { x: 0.5, y: 0.64 },
    height: 124,
  },
};

export function entitySheet(kind: EntityKind): EntitySheet | undefined {
  return SHEETS[kind];
}

export const sheetTexture = (kind: EntityKind, owner: PlayerId): string =>
  `${kind}-3d-${owner}`;

/** Frame of an entity's sheet that shows it facing a simulation angle. */
export function sheetFrame(kind: EntityKind, facing: number): number {
  return SHEETS[kind]?.directional ? directionFrame(facing) : 0;
}

/**
 * Rocks and crystals share one sheet. `frames` lists where each group is, and
 * `origin` is the middle of an object's base inside a frame. Each crystal
 * frame has an exhausted version `depletedOffset` frames later, drawn when its
 * deposit is empty. It is a separate baked image rather than a runtime tint,
 * so the exhausted look comes from the same reproducible bake as the rest.
 */
export const TERRAIN_SHEET = {
  texture: "terrain-3d",
  frame: 96,
  displaySize: 84,
  origin: { x: 0.5, y: 0.619 },
  frames: {
    rocks: [0, 1, 2, 3],
    largeCrystals: [4, 5],
    smallCrystals: [6, 7],
  },
  depletedOffset: 4,
} as const;

export function preloadSheets(scene: Phaser.Scene): void {
  for (const [kind, sheet] of Object.entries(SHEETS))
    for (const owner of [0, 1] as const)
      scene.load.spritesheet(
        sheetTexture(kind as EntityKind, owner),
        sheet.urls[owner],
        { frameWidth: sheet.frame, frameHeight: sheet.frame },
      );
  scene.load.spritesheet(TERRAIN_SHEET.texture, terrain, {
    frameWidth: TERRAIN_SHEET.frame,
    frameHeight: TERRAIN_SHEET.frame,
  });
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
  const body = sheet?.standing
    ? (sheet.height * BODY_SHARE) / WORLD_TO_SCREEN
    : 0;
  const above = Math.max(0, Math.min(body, entity.y - point.y));
  return Math.hypot(point.x - entity.x, point.y - (entity.y - above));
}

/** A single frame facing the viewer, for the selection portrait. */
export function portraitImage(
  scene: Phaser.Scene,
  kind: EntityKind,
  owner: PlayerId,
): string | undefined {
  const sheet = SHEETS[kind],
    key = sheetTexture(kind, owner);
  if (!sheet || !scene.textures.exists(key)) return undefined;
  const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const size = sheet.frame;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  // Frame 4 of a directional sheet faces down the screen, toward the viewer.
  canvas
    .getContext("2d")!
    .drawImage(
      source,
      (sheet.directional ? 4 : 0) * size,
      0,
      size,
      size,
      0,
      0,
      size,
      size,
    );
  return canvas.toDataURL();
}
