import { polygon, type Context } from "../drawing";

export function drawShieldedSentinel(c: Context, accent: string): void {
  // Ground shadow
  c.fillStyle = "#09100e77";
  c.beginPath();
  c.ellipse(32, 41, 18, 11, 0, 0, Math.PI * 2);
  c.fill();

  // Outer octagonal energy emitter ring (distinct silhouette from regular Sentinel)
  c.strokeStyle = "#5bc0ebaa";
  c.lineWidth = 2;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + Math.PI / 8;
    const rx = 32 + Math.cos(angle) * 24;
    const ry = 30 + Math.sin(angle) * 20;
    if (i === 0) c.moveTo(rx, ry);
    else c.lineTo(rx, ry);
  }
  c.closePath();
  c.stroke();

  // Legs / heavy greaves
  polygon(
    c,
    [
      [19, 34],
      [27, 33],
      [29, 49],
      [22, 52],
      [17, 45],
    ],
    "#23373b",
  );
  polygon(
    c,
    [
      [34, 34],
      [42, 32],
      [46, 47],
      [40, 51],
      [34, 46],
    ],
    "#23373b",
  );

  // Heavy torso & broad shoulder pauldrons
  polygon(
    c,
    [
      [14, 21],
      [30, 15],
      [46, 21],
      [44, 39],
      [28, 43],
      [15, 36],
    ],
    "#546c70",
  );
  polygon(
    c,
    [
      [18, 22],
      [31, 18],
      [41, 23],
      [38, 33],
      [24, 34],
    ],
    accent,
  );

  // Reinforced helmet with cyan shield-projector crest
  polygon(
    c,
    [
      [21, 13],
      [30, 8],
      [39, 12],
      [40, 21],
      [31, 25],
      [22, 21],
    ],
    "#d0dcdc",
  );
  c.fillStyle = "#122831";
  c.fillRect(30, 12, 9, 6);
  c.fillStyle = "#5bc0eb";
  c.fillRect(33, 13, 5, 4);

  // Heavy rifle + forward physical/energy barrier vane
  polygon(
    c,
    [
      [38, 26],
      [57, 25],
      [59, 31],
      [40, 34],
    ],
    "#182c30",
  );
  c.fillStyle = "#5bc0eb";
  c.fillRect(45, 26, 11, 2);
  polygon(
    c,
    [
      [43, 17],
      [49, 20],
      [49, 39],
      [43, 42],
      [40, 36],
      [40, 23],
    ],
    "#5bc0ebcc",
  );
}
