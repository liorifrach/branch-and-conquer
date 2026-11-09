import { polygon, type Context } from "../drawing";
export function drawHeadquarters(c: Context, accent: string): void {
  c.fillStyle = "#06100e55";
  c.beginPath();
  c.ellipse(98, 121, 77, 45, 0, 0, Math.PI * 2);
  c.fill();
  polygon(
    c,
    [
      [19, 67],
      [54, 41],
      [135, 41],
      [168, 69],
      [168, 125],
      [134, 151],
      [51, 151],
      [19, 125],
    ],
    "#253631",
  );
  polygon(
    c,
    [
      [22, 66],
      [55, 44],
      [134, 44],
      [165, 68],
      [133, 91],
      [54, 91],
    ],
    "#8a9985",
  );
  polygon(
    c,
    [
      [22, 66],
      [54, 91],
      [54, 146],
      [22, 123],
    ],
    "#3e5146",
  );
  polygon(
    c,
    [
      [54, 91],
      [133, 91],
      [165, 68],
      [165, 123],
      [133, 147],
      [54, 147],
    ],
    "#526655",
  );
  polygon(
    c,
    [
      [60, 57],
      [81, 43],
      [123, 46],
      [144, 62],
      [121, 79],
      [80, 78],
    ],
    "#4a6259",
  );
  polygon(
    c,
    [
      [72, 53],
      [85, 45],
      [120, 49],
      [133, 59],
      [119, 68],
      [86, 65],
    ],
    accent,
  );
  polygon(
    c,
    [
      [72, 53],
      [86, 65],
      [119, 68],
      [119, 76],
      [85, 73],
      [72, 63],
    ],
    "#28505a",
  );
  polygon(
    c,
    [
      [76, 106],
      [112, 106],
      [124, 117],
      [124, 147],
      [70, 147],
      [70, 117],
    ],
    "#192d29",
  );
  c.fillStyle = "#0b1c1a";
  c.fillRect(79, 121, 36, 26);
  c.fillStyle = accent;
  c.fillRect(78, 113, 38, 4);
  c.fillStyle = "#243831";
  c.fillRect(145, 49, 7, 45);
  c.fillStyle = accent;
  c.fillRect(144, 45, 9, 6);
  c.strokeStyle = "#acc1ad";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(149, 50);
  c.lineTo(149, 25);
  c.lineTo(164, 20);
  c.stroke();
  c.fillStyle = accent;
  c.beginPath();
  c.arc(164, 20, 3, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 3; i++) {
    c.fillStyle = "#1b302a";
    c.fillRect(27, 91 + i * 9, 17, 4);
    c.fillStyle = "#a8bbb0";
    c.fillRect(132, 104 + i * 10, 17, 4);
  }
  c.strokeStyle = "#abb99e66";
  c.lineWidth = 1;
  c.strokeRect(58, 93, 69, 49);
}
