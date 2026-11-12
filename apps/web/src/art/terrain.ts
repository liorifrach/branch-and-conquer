import type Phaser from "phaser";
import type { Battlefield } from "@bac/shared";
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
  c.fillStyle = "#485b3d";
  c.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const px = x * TILE_PIXELS,
        py = y * TILE_PIXELS;
      c.fillStyle = `hsl(${76 + random() * 12} 18% ${27 + random() * 5}%)`;
      c.fillRect(px, py, TILE_PIXELS, TILE_PIXELS);
      for (let i = 0; i < 35; i++) {
        c.fillStyle = random() > 0.5 ? "#a6b48118" : "#152a1a25";
        c.fillRect(
          px + random() * 40,
          py + random() * 40,
          random() * 3 + 1,
          random() * 2 + 1,
        );
      }
    }
  // Worn central service road and base pads are baked into the terrain texture.
  c.strokeStyle = "#bdac7b20";
  c.lineWidth = 100;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(200, 550);
  c.bezierCurveTo(600, 400, 1000, 720, 1400, 570);
  c.stroke();
  c.strokeStyle = "#c6bd8c15";
  c.lineWidth = 2;
  c.setLineDash([9, 12]);
  c.beginPath();
  c.moveTo(200, 550);
  c.bezierCurveTo(600, 400, 1000, 720, 1400, 570);
  c.stroke();
  c.setLineDash([]);
  for (const [x, y] of [
    [5, 13],
    [34, 14],
  ]) {
    const px = x! * 40 + 20,
      py = y! * 40 + 20;
    c.fillStyle = "#777d6670";
    c.fillRect(px - 72, py - 65, 144, 135);
    c.strokeStyle = "#b7be8c44";
    c.lineWidth = 2;
    c.strokeRect(px - 72, py - 65, 144, 135);
    c.strokeStyle = "#253a2944";
    c.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      c.beginPath();
      c.moveTo(px + i * 24, py - 65);
      c.lineTo(px + i * 24, py + 70);
      c.stroke();
    }
  }
  scene.textures.addCanvas("battlefield", canvas);
}
