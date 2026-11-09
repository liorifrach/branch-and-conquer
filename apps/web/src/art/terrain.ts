import type Phaser from "phaser";
import type { Battlefield } from "@bac/shared";
import { polygon } from "./drawing";
import { TILE_PIXELS } from "../rendering/metrics";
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
      if (map.terrain[y * map.width + x] === 1) {
        c.fillStyle = "#11251c55";
        c.beginPath();
        c.ellipse(px + 24, py + 30, 25, 12, 0, 0, Math.PI * 2);
        c.fill();
        polygon(
          c,
          [
            [px + 2, py + 25],
            [px + 8, py + 7],
            [px + 24, py + 2],
            [px + 37, py + 13],
            [px + 40, py + 29],
            [px + 21, py + 36],
          ],
          "#778174",
          "#4b5a48",
        );
        polygon(
          c,
          [
            [px + 8, py + 7],
            [px + 24, py + 2],
            [px + 30, py + 16],
            [px + 18, py + 23],
            [px + 2, py + 25],
          ],
          "#929a83",
          "#7c876e",
        );
        polygon(
          c,
          [
            [px + 30, py + 16],
            [px + 37, py + 13],
            [px + 40, py + 29],
            [px + 21, py + 36],
            [px + 18, py + 23],
          ],
          "#5c6b59",
          "#5c6b59",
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
  for (const deposit of map.deposits) {
    const px = (deposit.x / 1000) * 40,
      py = (deposit.y / 1000) * 40;
    for (let i = 0; i < 16; i++) {
      const x = px + (random() - 0.5) * 85,
        y = py + (random() - 0.5) * 65,
        h = 10 + random() * 14;
      polygon(
        c,
        [
          [x - 6, y],
          [x - 5, y - h],
          [x, y - h - 6],
          [x + 7, y - h + 4],
          [x + 7, y],
          [x, y + 5],
        ],
        i % 2 ? "#b6ca72" : "#c8dc8d",
        "#657a48",
      );
      c.fillStyle = "#e8f8b5";
      c.fillRect(x - 3, y - h, 2, h - 1);
    }
  }
  scene.textures.addCanvas("battlefield", canvas);
}
