import { polygon, type Context } from "../drawing";
/** Flat top-down tank facing right; used when no baked sheet is available. */
export function drawTank(c: Context, accent: string): void {
  c.fillStyle = "#08100d66";
  c.beginPath();
  c.ellipse(50, 52, 38, 26, 0, 0, Math.PI * 2);
  c.fill();
  // Tracks.
  c.fillStyle = "#182725";
  c.fillRect(16, 20, 64, 15);
  c.fillRect(16, 61, 64, 15);
  c.fillStyle = "#4c5d59";
  for (let i = 0; i < 8; i++) {
    c.fillRect(18 + i * 8, 22, 4, 11);
    c.fillRect(18 + i * 8, 63, 4, 11);
  }
  // Hull.
  polygon(
    c,
    [
      [20, 34],
      [74, 34],
      [82, 42],
      [82, 54],
      [74, 62],
      [20, 62],
    ],
    "#5f6d5c",
  );
  // Turret in the team color, then the barrel.
  c.fillStyle = "#24302d";
  c.fillRect(56, 45, 34, 6);
  polygon(
    c,
    [
      [32, 38],
      [52, 36],
      [62, 42],
      [62, 54],
      [52, 60],
      [32, 58],
    ],
    accent,
  );
  c.fillStyle = "#152e35";
  c.beginPath();
  c.arc(44, 48, 6, 0, Math.PI * 2);
  c.fill();
}
