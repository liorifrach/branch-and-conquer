import { polygon, type Context } from "../drawing";

/** A light-armored field medic: pale coat, red cross, short sidearm. */
export function drawMedic(c: Context, accent: string): void {
  c.fillStyle = "#09100e66";
  c.beginPath();
  c.ellipse(33, 40, 15, 9, 0, 0, Math.PI * 2);
  c.fill();
  // Legs.
  polygon(
    c,
    [
      [21, 34],
      [27, 33],
      [29, 46],
      [23, 49],
      [19, 43],
    ],
    "#3b4a4c",
  );
  polygon(
    c,
    [
      [34, 34],
      [40, 32],
      [44, 44],
      [39, 48],
      [34, 44],
    ],
    "#3b4a4c",
  );
  // Coat.
  polygon(
    c,
    [
      [19, 22],
      [30, 17],
      [42, 23],
      [41, 38],
      [28, 41],
      [19, 35],
    ],
    "#dfe7e4",
  );
  // Team-colored shoulder band.
  polygon(
    c,
    [
      [20, 23],
      [30, 19],
      [40, 23],
      [39, 26],
      [30, 22],
      [21, 26],
    ],
    accent,
  );
  // Red cross on the chest.
  c.fillStyle = "#d8343a";
  c.fillRect(27, 27, 8, 3);
  c.fillRect(29.5, 24.5, 3, 8);
  // Head with a pale cap.
  polygon(
    c,
    [
      [23, 14],
      [29, 10],
      [36, 13],
      [38, 20],
      [31, 24],
      [24, 20],
    ],
    "#f2f5f3",
  );
  c.fillStyle = "#d8343a";
  c.fillRect(28, 12, 4, 2);
  c.fillStyle = "#142b34";
  c.fillRect(31, 15, 6, 4);
  // Short sidearm.
  polygon(
    c,
    [
      [38, 28],
      [50, 27],
      [51, 31],
      [40, 33],
    ],
    "#192d31",
  );
  c.fillStyle = "#9df0b3";
  c.fillRect(46, 28, 4, 2);
}
