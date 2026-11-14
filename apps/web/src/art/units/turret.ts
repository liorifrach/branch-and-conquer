import { polygon, type Context } from "../drawing";

/**
 * Turret base and housing in the headquarters' angled, three-quarter style
 * and palette. The barrel is drawn each frame by the entity renderer so it
 * can track the turret's facing; this texture stays unrotated like the
 * headquarters.
 */
export function drawTurret(c: Context, accent: string): void {
  // Ground shadow.
  c.fillStyle = "#06100e55";
  c.beginPath();
  c.ellipse(49, 66, 38, 22, 0, 0, Math.PI * 2);
  c.fill();
  // Octagonal concrete pad: dark rim, lit top face, shaded front faces.
  polygon(
    c,
    [
      [14, 46],
      [30, 34],
      [66, 34],
      [82, 46],
      [82, 66],
      [66, 78],
      [30, 78],
      [14, 66],
    ],
    "#253631",
  );
  polygon(
    c,
    [
      [17, 46],
      [31, 37],
      [65, 37],
      [79, 46],
      [65, 56],
      [31, 56],
    ],
    "#8a9985",
  );
  polygon(
    c,
    [
      [17, 46],
      [31, 56],
      [31, 75],
      [17, 65],
    ],
    "#3e5146",
  );
  polygon(
    c,
    [
      [31, 56],
      [65, 56],
      [79, 46],
      [79, 65],
      [65, 75],
      [31, 75],
    ],
    "#526655",
  );
  // Team stripe along the front face.
  c.fillStyle = accent;
  c.fillRect(33, 66, 30, 3);
  // Rotating housing: a squat drum with a team-coloured cap.
  c.fillStyle = "#192d29";
  c.beginPath();
  c.ellipse(48, 47, 17, 10, 0, 0, Math.PI);
  c.lineTo(31, 38);
  c.ellipse(48, 38, 17, 10, 0, Math.PI, 0, false);
  c.closePath();
  c.fill();
  c.fillStyle = "#4a6259";
  c.beginPath();
  c.ellipse(48, 38, 17, 10, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#17282a";
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = accent;
  c.beginPath();
  c.ellipse(48, 37, 9, 5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#28505a";
  c.beginPath();
  c.ellipse(48, 37, 4, 2.5, 0, 0, Math.PI * 2);
  c.fill();
  // Vent slats on the lit side.
  c.fillStyle = "#a8bbb0";
  for (let i = 0; i < 3; i++) c.fillRect(66, 49 + i * 5, 9, 2);
}
