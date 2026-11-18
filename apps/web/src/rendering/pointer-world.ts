import type { Point } from "@bac/shared";
import { WORLD_TO_SCREEN } from "./metrics";

/** The camera values Phaser's `Camera.preRender` builds its view transform from. */
export interface CameraView {
  x: number;
  y: number;
  width: number;
  height: number;
  originX: number;
  originY: number;
  zoomX: number;
  zoomY: number;
  scrollX: number;
  scrollY: number;
  useBounds: boolean;
  clampX(x: number): number;
  clampY(y: number): number;
}

/**
 * The simulation point under a canvas position, in the view the current frame
 * will draw.
 *
 * Phaser bakes scroll and zoom into the camera matrix during `preRender`, so
 * `getWorldPoint` called during a scene update still describes the previous
 * frame. After a pan or zoom in this update, a preview built from it would be
 * drawn one frame behind the cursor, while a click (handled between frames)
 * uses the refreshed matrix. This mirrors `preRender` for the battlefield's
 * unrotated camera, bounds clamping included, without changing the camera.
 *
 * The result is rounded like the click destination in `BattlefieldInput`, so a
 * preview and a click at the same position floor the same integer to a tile.
 */
export function pointerWorld(
  camera: CameraView,
  screenX: number,
  screenY: number,
): Point {
  const originX = camera.width * camera.originX,
    originY = camera.height * camera.originY;
  const scrollX = camera.useBounds
      ? camera.clampX(camera.scrollX)
      : camera.scrollX,
    scrollY = camera.useBounds ? camera.clampY(camera.scrollY) : camera.scrollY;
  return {
    x: Math.round(
      ((screenX - camera.x - originX) / camera.zoomX + scrollX + originX) /
        WORLD_TO_SCREEN,
    ),
    y: Math.round(
      ((screenY - camera.y - originY) / camera.zoomY + scrollY + originY) /
        WORLD_TO_SCREEN,
    ),
  };
}
