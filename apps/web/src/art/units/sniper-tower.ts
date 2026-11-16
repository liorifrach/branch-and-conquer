import { polygon, type Context } from "../drawing";

/**
 * A tall timber watchtower on a stone footing, in the headquarters' angled,
 * three-quarter style and palette. Its long rifle is drawn each frame by the
 * entity renderer from the lookout platform so it can track the tower's
 * facing; this texture stays unrotated like the other buildings.
 */
export function drawSniperTower(c: Context, accent: string): void {
  // Ground shadow, cast long to read as a tall structure.
  c.fillStyle = "#06100e55";
  c.beginPath();
  c.ellipse(70, 108, 38, 15, 0, 0, Math.PI * 2);
  c.fill();
  // Stone footing: lit top and two shaded faces.
  polygon(
    c,
    [
      [36, 98],
      [50, 90],
      [78, 90],
      [92, 98],
      [92, 108],
      [78, 116],
      [50, 116],
      [36, 108],
    ],
    "#253631",
  );
  polygon(
    c,
    [
      [39, 98],
      [51, 92],
      [77, 92],
      [89, 98],
      [77, 104],
      [51, 104],
    ],
    "#8a9985",
  );
  polygon(
    c,
    [
      [51, 104],
      [77, 104],
      [89, 98],
      [89, 107],
      [77, 113],
      [51, 113],
    ],
    "#526655",
  );
  // Four tapering timber legs from the footing up to the platform.
  c.lineCap = "round";
  c.strokeStyle = "#17282a";
  c.lineWidth = 7;
  for (const [bx, tx] of [
    [44, 52],
    [84, 76],
  ] as const) {
    c.beginPath();
    c.moveTo(bx, 100);
    c.lineTo(tx, 40);
    c.stroke();
  }
  c.strokeStyle = "#6b5a43";
  c.lineWidth = 4;
  for (const [bx, tx] of [
    [44, 52],
    [84, 76],
  ] as const) {
    c.beginPath();
    c.moveTo(bx, 100);
    c.lineTo(tx, 40);
    c.stroke();
  }
  // The rear legs, darker and narrower behind the front pair.
  c.strokeStyle = "#3d3326";
  c.lineWidth = 3;
  for (const [bx, tx] of [
    [54, 58],
    [74, 70],
  ] as const) {
    c.beginPath();
    c.moveTo(bx, 92);
    c.lineTo(tx, 38);
    c.stroke();
  }
  // Cross bracing between the front legs.
  c.strokeStyle = "#8c7756";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(46, 88);
  c.lineTo(80, 64);
  c.moveTo(82, 88);
  c.lineTo(48, 64);
  c.moveTo(49, 64);
  c.lineTo(79, 64);
  c.stroke();
  // Lookout platform: deck, plank front and a railing.
  polygon(
    c,
    [
      [40, 38],
      [52, 31],
      [76, 31],
      [88, 38],
      [76, 45],
      [52, 45],
    ],
    "#a08a63",
  );
  polygon(
    c,
    [
      [40, 38],
      [52, 45],
      [52, 50],
      [40, 43],
    ],
    "#5a4b37",
  );
  polygon(
    c,
    [
      [52, 45],
      [76, 45],
      [88, 38],
      [88, 43],
      [76, 50],
      [52, 50],
    ],
    "#75623f",
  );
  // Team stripe along the platform's front.
  c.fillStyle = accent;
  c.fillRect(54, 46, 20, 2);
  // Railing posts and rail.
  c.strokeStyle = "#3d3326";
  c.lineWidth = 2;
  c.beginPath();
  for (const [x, y] of [
    [42, 38],
    [52, 44],
    [64, 44],
    [76, 44],
    [86, 38],
  ] as const) {
    c.moveTo(x, y);
    c.lineTo(x, y - 8);
  }
  c.moveTo(42, 30);
  c.lineTo(52, 36);
  c.lineTo(76, 36);
  c.lineTo(86, 30);
  c.stroke();
  // Roof posts and a peaked, team-coloured roof.
  c.strokeStyle = "#3d3326";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(45, 36);
  c.lineTo(47, 20);
  c.moveTo(83, 36);
  c.lineTo(81, 20);
  c.stroke();
  polygon(
    c,
    [
      [36, 22],
      [64, 6],
      [92, 22],
      [64, 28],
    ],
    "#4a6259",
  );
  polygon(
    c,
    [
      [36, 22],
      [64, 28],
      [64, 31],
      [36, 25],
    ],
    "#253631",
  );
  polygon(
    c,
    [
      [64, 28],
      [92, 22],
      [92, 25],
      [64, 31],
    ],
    "#192d29",
  );
  c.fillStyle = accent;
  c.beginPath();
  c.moveTo(64, 9);
  c.lineTo(76, 16);
  c.lineTo(64, 19);
  c.lineTo(52, 16);
  c.closePath();
  c.fill();
}
