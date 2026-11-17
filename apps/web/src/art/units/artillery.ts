import { polygon, type Context } from "../drawing";

/** Side view of a tracked carriage with its cannon raised. */
export function drawArtillery(c: Context, accent: string): void {
  c.fillStyle = "#0c161488";
  c.beginPath();
  c.ellipse(46, 66, 43, 18, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "#182323";
  c.beginPath();
  c.roundRect(7, 50, 76, 28, 12);
  c.fill();
  for (const x of [20, 32, 44, 56, 68]) {
    c.fillStyle = "#54605b";
    c.beginPath();
    c.arc(x, 64, 5, 0, Math.PI * 2);
    c.fill();
  }

  polygon(
    c,
    [
      [9, 51],
      [14, 35],
      [35, 33],
      [49, 45],
      [74, 45],
      [82, 56],
      [19, 59],
    ],
    "#65746e",
  );
  polygon(
    c,
    [
      [14, 45],
      [19, 37],
      [34, 37],
      [39, 45],
    ],
    "#172d35",
  );
  c.fillStyle = accent;
  c.fillRect(14, 48, 29, 6);
  c.fillStyle = "#333f3c";
  c.fillRect(43, 39, 25, 13);

  c.save();
  c.translate(51, 43);
  c.rotate(-0.64);
  c.fillStyle = "#1d292b";
  c.fillRect(-13, -7, 58, 14);
  c.fillStyle = "#a6b4aa";
  c.fillRect(-10, -5, 55, 4);
  c.fillStyle = "#546662";
  c.fillRect(-11, -6, 19, 12);
  c.fillStyle = "#293737";
  c.fillRect(36, -9, 10, 18);
  c.restore();
}
