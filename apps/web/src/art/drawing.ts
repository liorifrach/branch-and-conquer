import type Phaser from "phaser";
export type Context = CanvasRenderingContext2D;
export function polygon(
  c: Context,
  points: number[][],
  fill: string,
  stroke = "#17282a",
): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x!, y!) : c.moveTo(x!, y!)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = stroke;
  c.lineWidth = 2;
  c.stroke();
}
export function texture(
  scene: Phaser.Scene,
  key: string,
  size: number,
  draw: (c: Context) => void,
): void {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext("2d")!);
  scene.textures.addCanvas(key, canvas);
}
