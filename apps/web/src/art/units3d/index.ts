import type Phaser from "phaser";
import type { EntityKind, PlayerId, Point } from "@bac/shared";
import { WORLD_TO_SCREEN } from "../../rendering/metrics";
import soldier0 from "./soldier-0.png";
import soldier1 from "./soldier-1.png";

/**
 * Pre-rendered 3D unit sprites. Sheets are baked offline by tools/sprite-baker
 * from a GLB model: one row of frames per team, frame 0 facing right and
 * turning clockwise on screen. See tools/sprite-baker/README.md.
 */
const FRAME = 96;
const DIRECTIONS = 16;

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
    displaySize: 68,
    origin: { x: 0.5, y: 0.731 },
    height: 46,
  },
};

export function directionalSheet(
  kind: EntityKind,
): DirectionalSheet | undefined {
  return SHEETS[kind];
}

export const sheetTexture = (kind: EntityKind, owner: PlayerId): string =>
  `${kind}-3d-${owner}`;

/** Frame whose baked direction is closest to a simulation facing angle. */
export function directionFrame(facing: number): number {
  const step = (Math.PI * 2) / DIRECTIONS;
  return ((Math.round(facing / step) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
}

export function preloadUnitSheets(scene: Phaser.Scene): void {
  for (const [kind, sheet] of Object.entries(SHEETS))
    for (const owner of [0, 1] as const)
      scene.load.spritesheet(
        sheetTexture(kind as EntityKind, owner),
        sheet.urls[owner],
        { frameWidth: FRAME, frameHeight: FRAME },
      );
}

/**
 * Middle of a standing figure's body in simulation units. Its position is at
 * its feet, so clicks on the body land above that point.
 */
export function bodyCenter(entity: Point & { kind: EntityKind }): Point {
  const sheet = SHEETS[entity.kind];
  return sheet
    ? { x: entity.x, y: entity.y - sheet.height / 2 / WORLD_TO_SCREEN }
    : entity;
}

/** A single frame facing the viewer, for the selection portrait. */
export function portraitImage(
  scene: Phaser.Scene,
  kind: EntityKind,
  owner: PlayerId,
): string | undefined {
  const key = sheetTexture(kind, owner);
  if (!SHEETS[kind] || !scene.textures.exists(key)) return undefined;
  const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FRAME;
  // Frame 4 faces down the screen, toward the viewer.
  canvas
    .getContext("2d")!
    .drawImage(source, 4 * FRAME, 0, FRAME, FRAME, 0, 0, FRAME, FRAME);
  return canvas.toDataURL();
}
