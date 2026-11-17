import type Phaser from "phaser";
import type { Battlefield } from "@bac/shared";
import { drawSurface } from "./battlefield-surface";
import { TILE_PIXELS } from "../rendering/metrics";
/**
 * The ground texture: grass, the service road and the base pads. Rocks and
 * crystals stand on it as separate sprites (rendering/TerrainRenderer.ts).
 */
export function createGround(
  scene: Phaser.Scene,
  map: Battlefield,
  seed: number,
): void {
  const canvas = document.createElement("canvas");
  canvas.width = map.width * TILE_PIXELS;
  canvas.height = map.height * TILE_PIXELS;
  const c = canvas.getContext("2d")!;
  let value = seed >>> 0;
  const random = () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
  drawSurface(scene, c, random, map);
  scene.textures.addCanvas("battlefield", canvas);
}
