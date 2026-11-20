import type Phaser from "phaser";
import type { Battlefield, GameState } from "@bac/shared";
import { TILE_PIXELS } from "./metrics";

/**
 * Battlefield scenery (issue #315): a few craters and burnt-out tank wrecks
 * from earlier fighting. Presentation only: they are not entities, so they
 * cannot be selected or targeted, never block movement or building, and the
 * simulation never sees them. They are drawn on the ground layer, under
 * units, crystals, markers and selection.
 */
export type SceneryKind = "crater" | "wreck";

export interface SceneryPiece {
  kind: SceneryKind;
  tileX: number;
  tileY: number;
  /** Facing of a wreck, in radians; craters ignore it. */
  angle: number;
}

/**
 * Blue's half of Verdant Divide, near the two routes out of the base: east
 * toward the lower bridge and north toward the upper-left bridge. Red's half
 * is the point mirror, so neither side looks different.
 */
const VERDANT_DIVIDE_BLUE: readonly SceneryPiece[] = [
  { kind: "crater", tileX: 36, tileY: 40, angle: 0 },
  { kind: "wreck", tileX: 40, tileY: 38, angle: 0.5 },
  { kind: "crater", tileX: 12, tileY: 22, angle: 0 },
  { kind: "wreck", tileX: 14, tileY: 20, angle: -1.1 },
];

const OPEN = 0;

/** The mirrored scenery for a battlefield; only Verdant Divide has any yet. */
export function sceneryLayout(
  map: Pick<Battlefield, "width" | "height" | "terrain"> & { id?: string },
): SceneryPiece[] {
  if (map.id !== undefined && map.id !== "verdant-divide") return [];
  const mirrored = VERDANT_DIVIDE_BLUE.map((piece) => ({
    ...piece,
    tileX: map.width - 1 - piece.tileX,
    tileY: map.height - 1 - piece.tileY,
    angle: piece.angle + Math.PI,
  }));
  // Only open ground: never on rock, water, forest or a bridge.
  return [...VERDANT_DIVIDE_BLUE, ...mirrored].filter(
    (piece) => map.terrain[piece.tileY * map.width + piece.tileX] === OPEN,
  );
}

/** Scenery on tiles the player has explored; fog hides the rest. */
export function visibleScenery(
  state: Pick<GameState, "map" | "explored">,
): SceneryPiece[] {
  const explored = state.explored[0];
  return sceneryLayout(state.map).filter(
    (piece) => explored[piece.tileY * state.map.width + piece.tileX] === 1,
  );
}

let drawn: readonly SceneryPiece[] = [];
/** The scenery drawn on the last frame, for development checks and tests. */
export const drawnScenery = (): readonly SceneryPiece[] => drawn;

/** Rotates a local point around a centre. */
const turn = (cx: number, cy: number, angle: number, x: number, y: number) => ({
  x: cx + x * Math.cos(angle) - y * Math.sin(angle),
  y: cy + x * Math.sin(angle) + y * Math.cos(angle),
});

/** Fills a closed polygon given as plain points. */
function fillPolygon(
  g: Phaser.GameObjects.Graphics,
  points: readonly { x: number; y: number }[],
) {
  g.beginPath();
  points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  g.fillPath();
}

function drawCrater(g: Phaser.GameObjects.Graphics, x: number, y: number) {
  const r = TILE_PIXELS * 0.7;
  // Scorched earth, a raised light rim and a dark bowl.
  g.fillStyle(0x2a2418, 0.4);
  g.fillEllipse(x, y, r * 2.6, r * 1.9);
  g.fillStyle(0x8a7754, 0.45);
  g.fillEllipse(x, y - 1, r * 1.9, r * 1.35);
  g.fillStyle(0x1a160f, 0.75);
  g.fillEllipse(x, y + 1, r * 1.5, r * 1.0);
  g.fillStyle(0x0d0b08, 0.6);
  g.fillEllipse(x + 2, y + 3, r * 0.8, r * 0.5);
}

function drawWreck(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  angle: number,
) {
  const k = 1.35; // a little larger than a live Tank's hull, but flat
  const box = (w: number, h: number, dx = 0, dy = 0) =>
    [
      [-w / 2 + dx, -h / 2 + dy],
      [w / 2 + dx, -h / 2 + dy],
      [w / 2 + dx, h / 2 + dy],
      [-w / 2 + dx, h / 2 + dy],
    ].map(([px, py]) => turn(x, y, angle, px! * k, py! * k));
  // Scorch mark, tracks, a blackened hull and a knocked-askew turret, with a
  // dull outline so it reads as a dead tank: no team colour, no health bar.
  g.fillStyle(0x15130f, 0.55);
  g.fillEllipse(x, y + 3, TILE_PIXELS * 2, TILE_PIXELS * 1.3);
  g.fillStyle(0x161514, 0.95);
  fillPolygon(g, box(36, 6, 0, -11));
  fillPolygon(g, box(36, 6, 0, 11));
  g.fillStyle(0x34322e, 0.95);
  fillPolygon(g, box(32, 18));
  g.lineStyle(1.5, 0x57534b, 0.8);
  g.beginPath();
  box(32, 18).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  g.strokePath();
  const turret = angle + 0.6;
  const top = [-7, 7].flatMap((px) =>
    [-6, 6].map((py) => turn(x - 2, y, turret, px * k, py * k)),
  );
  g.fillStyle(0x1f1e1b, 1);
  fillPolygon(g, [top[0]!, top[2]!, top[3]!, top[1]!]);
  const muzzle = turn(x - 2, y, turret, 20 * k, 0),
    breech = turn(x - 2, y, turret, 6 * k, 0);
  g.lineStyle(3, 0x1f1e1b, 1);
  g.lineBetween(breech.x, breech.y, muzzle.x, muzzle.y);
}

/** Draws the explored scenery on the ground layer. */
export function drawScenery(
  g: Phaser.GameObjects.Graphics,
  state: Pick<GameState, "map" | "explored">,
): void {
  drawn = visibleScenery(state);
  for (const piece of drawn) {
    const x = (piece.tileX + 0.5) * TILE_PIXELS,
      y = (piece.tileY + 0.5) * TILE_PIXELS;
    if (piece.kind === "crater") drawCrater(g, x, y);
    else drawWreck(g, x, y, piece.angle);
  }
}
