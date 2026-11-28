import { polygon, type Context } from "../drawing";

/** Open cab and rear gun platform, with the nose facing right. */
export function drawAttackJeep(c: Context, accent: string): void {
  c.fillStyle = "#08100d66";
  c.beginPath();
  c.ellipse(49, 56, 40, 20, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "#151c20";
  for (const axle of [20, 63]) {
    c.fillRect(axle, 25, 15, 10);
    c.fillRect(axle, 61, 15, 10);
  }

  polygon(
    c,
    [
      [12, 34],
      [70, 33],
      [87, 39],
      [87, 57],
      [70, 63],
      [12, 62],
    ],
    "#65747a",
  );
  c.fillStyle = "#26323a";
  c.fillRect(17, 37, 44, 22);
  c.fillStyle = accent;
  c.fillRect(67, 42, 16, 12);

  // Driver in the front seat and gunner at the rear mount.
  for (const [x, y] of [
    [51, 52],
    [25, 44],
  ] as const) {
    c.fillStyle = accent;
    c.fillRect(x - 5, y - 5, 10, 10);
    c.fillStyle = "#d6b18b";
    c.beginPath();
    c.arc(x + 2, y, 3, 0, Math.PI * 2);
    c.fill();
  }

  c.fillStyle = "#a2bdc2";
  c.fillRect(59, 38, 4, 20);
  c.fillStyle = "#151c20";
  c.fillRect(31, 40, 11, 8);
  c.fillRect(39, 42, 16, 3);
}
