import { polygon, type Context } from "../drawing";
export function drawHarvester(c: Context, accent: string): void {
  c.fillStyle = "#08100d66";
  c.beginPath();
  c.ellipse(50, 62, 36, 20, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#182725";
  c.fillRect(18, 24, 56, 14);
  c.fillRect(18, 60, 56, 14);
  for (let i = 0; i < 7; i++) {
    c.fillStyle = "#4c5d59";
    c.fillRect(20 + i * 8, 25, 4, 11);
    c.fillRect(20 + i * 8, 61, 4, 11);
  }
  polygon(
    c,
    [
      [19, 38],
      [37, 27],
      [70, 33],
      [81, 45],
      [75, 62],
      [36, 68],
      [19, 57],
    ],
    "#7d8973",
  );
  polygon(
    c,
    [
      [25, 40],
      [40, 33],
      [55, 36],
      [53, 57],
      [36, 60],
      [25, 53],
    ],
    "#364943",
  );
  c.fillStyle = "#d9b66b";
  c.fillRect(30, 39, 17, 14);
  c.strokeStyle = "#715f37";
  c.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(31 + i * 6, 39);
    c.lineTo(36 + i * 6, 53);
    c.stroke();
  }
  polygon(
    c,
    [
      [57, 36],
      [70, 39],
      [75, 46],
      [70, 56],
      [56, 58],
    ],
    accent,
  );
  polygon(
    c,
    [
      [63, 39],
      [69, 41],
      [72, 46],
      [68, 48],
      [62, 46],
    ],
    "#152e35",
  );
  c.fillStyle = "#dbece4";
  c.fillRect(75, 45, 7, 4);
}
