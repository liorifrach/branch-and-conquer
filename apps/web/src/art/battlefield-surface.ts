import type Phaser from "phaser";
import type { Battlefield } from "@bac/shared";
import meadowUrl from "./verdant-meadow.jpg";
import meadowDetailUrl from "./meadow-detail.jpg";
import { TILE_PIXELS } from "../rendering/metrics";
import { TEAM_COLORS } from "./entity-textures";
import { BATTLEFIELDS } from "@bac/content";
import {
  drawCopperSurface,
  preloadCopperSurface,
} from "./copper-spring/surface";

const MEADOW = "verdant-meadow";
const MEADOW_DETAIL = "meadow-detail";
const MEADOW_DETAIL_REPEAT = 256;

export function preloadSurface(scene: Phaser.Scene): void {
  preloadCopperSurface(scene);
  scene.load.image(MEADOW, meadowUrl);
  scene.load.image(MEADOW_DETAIL, meadowDetailUrl);
}

function createUnderlayStamp(
  radius: number,
  innerColor: string,
  outerColor: string,
) {
  const size = Math.ceil(radius * 2);
  const stamp = document.createElement("canvas");
  stamp.width = size;
  stamp.height = size;
  const sc = stamp.getContext("2d")!;
  const g = sc.createRadialGradient(radius, radius, 6, radius, radius, radius);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  sc.fillStyle = g;
  sc.fillRect(0, 0, size, size);
  return stamp;
}

/** Subtly tints the earth under mountain ridges and dense woodland groves. */
function biomeUnderlays(c: CanvasRenderingContext2D, map: Battlefield) {
  const rockRadius = TILE_PIXELS * 1.1;
  const forestRadius = TILE_PIXELS * 1.05;
  const rockStamp = createUnderlayStamp(rockRadius, "#383d3066", "#383d3000");
  const forestStamp = createUnderlayStamp(
    forestRadius,
    "#1c33185e",
    "#1c331800",
  );
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const tile = map.terrain[y * map.width + x];
      const cx = (x + 0.5) * TILE_PIXELS;
      const cy = (y + 0.5) * TILE_PIXELS;
      if (tile === 1) c.drawImage(rockStamp, cx - rockRadius, cy - rockRadius);
      else if (tile === 4)
        c.drawImage(forestStamp, cx - forestRadius, cy - forestRadius);
    }
  }
}

function strokeRoad(
  c: CanvasRenderingContext2D,
  route: Path2D,
  outerScale = 1,
) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const [width, color] of [
    [68 * outerScale, "#7a583816"],
    [54 * outerScale, "#a4895628"],
    [42 * outerScale, "#b89a6c3e"],
    [30 * outerScale, "#b1966d66"],
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(route);
  }
  for (const track of [-8 * outerScale, 8 * outerScale]) {
    c.save();
    c.translate(0, track);
    c.lineWidth = 3.6 * outerScale;
    c.strokeStyle = "#4c3b2c52";
    c.stroke(route);
    c.translate(0, 1.8);
    c.lineWidth = 1.4;
    c.strokeStyle = "#dec39266";
    c.stroke(route);
    c.restore();
  }
  c.restore();
}

function roadNetwork(
  c: CanvasRenderingContext2D,
  random: () => number,
  map: Battlefield,
) {
  const pt = (tx: number, ty: number) => ({
    x: tx * TILE_PIXELS,
    y: ty * TILE_PIXELS,
  });
  const blue = pt(8.5, 37.5);
  const westBridge = pt(27.5, 24.5);
  const midCenter = pt(35.5, 23.5);
  const eastBridge = pt(43.5, 23.0);
  const red = pt(63.5, 10.5);

  // Main armored highway passing through the two Mid-Island bridges
  const mainHighway = new Path2D();
  mainHighway.moveTo(blue.x, blue.y);
  mainHighway.quadraticCurveTo(
    18 * TILE_PIXELS,
    31 * TILE_PIXELS,
    westBridge.x,
    westBridge.y,
  );
  mainHighway.lineTo(midCenter.x, midCenter.y);
  mainHighway.lineTo(eastBridge.x, eastBridge.y);
  mainHighway.quadraticCurveTo(
    53 * TILE_PIXELS,
    16 * TILE_PIXELS,
    red.x,
    red.y,
  );
  strokeRoad(c, mainHighway, 1);

  // Secondary flank trails routing cleanly over the canal & flank bridges
  const northFlank = new Path2D();
  northFlank.moveTo(blue.x, blue.y);
  northFlank.quadraticCurveTo(
    13 * TILE_PIXELS,
    27 * TILE_PIXELS,
    11 * TILE_PIXELS,
    17 * TILE_PIXELS,
  );
  northFlank.quadraticCurveTo(
    9.5 * TILE_PIXELS,
    11 * TILE_PIXELS,
    15 * TILE_PIXELS,
    9.5 * TILE_PIXELS,
  );
  northFlank.lineTo(25.5 * TILE_PIXELS, 8 * TILE_PIXELS);
  northFlank.quadraticCurveTo(41 * TILE_PIXELS, 6 * TILE_PIXELS, red.x, red.y);
  strokeRoad(c, northFlank, 0.72);

  const southFlank = new Path2D();
  southFlank.moveTo(red.x, red.y);
  southFlank.quadraticCurveTo(
    58 * TILE_PIXELS,
    20 * TILE_PIXELS,
    60 * TILE_PIXELS,
    31 * TILE_PIXELS,
  );
  southFlank.quadraticCurveTo(
    62 * TILE_PIXELS,
    37 * TILE_PIXELS,
    56 * TILE_PIXELS,
    38.5 * TILE_PIXELS,
  );
  southFlank.lineTo(46.5 * TILE_PIXELS, 40 * TILE_PIXELS);
  southFlank.quadraticCurveTo(
    30 * TILE_PIXELS,
    41.5 * TILE_PIXELS,
    blue.x,
    blue.y,
  );
  strokeRoad(c, southFlank, 0.72);

  // Grit & gravel speckles along the main axis
  c.save();
  for (let i = 0; i < 2800; i++) {
    const t = random();
    const x =
      blue.x + (red.x - blue.x) * t + (random() - 0.5) * TILE_PIXELS * 3.2;
    const y =
      blue.y +
      (red.y - blue.y) * t +
      (random() - 0.5) * TILE_PIXELS * 2.4 +
      Math.sin(t * Math.PI * 2) * 18;
    if (
      x < 0 ||
      y < 0 ||
      x >= map.width * TILE_PIXELS ||
      y >= map.height * TILE_PIXELS
    )
      continue;
    c.fillStyle = random() < 0.5 ? "#4a3b2a3c" : "#ebd4a03a";
    c.fillRect(x, y, 0.8 + random() * 2.8, 1);
  }
  c.restore();
}

function waterAndBridges(
  c: CanvasRenderingContext2D,
  random: () => number,
  map: Battlefield,
) {
  const tileAt = (tx: number, ty: number) =>
    tx < 0 || ty < 0 || tx >= map.width || ty >= map.height
      ? -1
      : map.terrain[ty * map.width + tx]!;

  const isAquatic = (tx: number, ty: number) => {
    const t = tileAt(tx, ty);
    return t === 2 || t === 3;
  };

  c.save();

  // Pass 1: Continuous organic shoreline dry bank + wet bank (batched into 2 path fills)
  const dryR = TILE_PIXELS * 0.76;
  const wetR = TILE_PIXELS * 0.65;
  c.fillStyle = "#6c6445";
  c.beginPath();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!isAquatic(x, y)) continue;
      if (
        isAquatic(x, y - 1) &&
        isAquatic(x, y + 1) &&
        isAquatic(x - 1, y) &&
        isAquatic(x + 1, y)
      )
        continue;
      const cx = (x + 0.5) * TILE_PIXELS,
        cy = (y + 0.5) * TILE_PIXELS;
      c.moveTo(cx + dryR, cy);
      c.arc(cx, cy, dryR, 0, Math.PI * 2);
    }
  }
  c.fill();

  c.fillStyle = "#3f4630";
  c.beginPath();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!isAquatic(x, y)) continue;
      if (
        isAquatic(x, y - 1) &&
        isAquatic(x, y + 1) &&
        isAquatic(x - 1, y) &&
        isAquatic(x + 1, y)
      )
        continue;
      const cx = (x + 0.5) * TILE_PIXELS,
        cy = (y + 0.5) * TILE_PIXELS;
      c.moveTo(cx + wetR, cy);
      c.arc(cx, cy, wetR, 0, Math.PI * 2);
    }
  }
  c.fill();

  // Pass 2: Seamless deep teal water fill (+1px overlap eliminates grid lines completely)
  c.fillStyle = "#194f68";
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!isAquatic(x, y)) continue;
      c.fillRect(
        x * TILE_PIXELS - 1,
        y * TILE_PIXELS - 1,
        TILE_PIXELS + 2,
        TILE_PIXELS + 2,
      );
    }
  }

  // Pass 3: Deep channel center + shallow coastal highlight ONLY against dry land
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!isAquatic(x, y)) continue;
      const px = x * TILE_PIXELS,
        py = y * TILE_PIXELS;
      const n = isAquatic(x, y - 1),
        s = isAquatic(x, y + 1),
        w = isAquatic(x - 1, y),
        e = isAquatic(x + 1, y);

      if (n && s && w && e) {
        c.fillStyle = "#123c5299";
        c.fillRect(px - 1, py - 1, TILE_PIXELS + 2, TILE_PIXELS + 2);
      }

      // Coastal shallows along land borders only
      c.fillStyle = "#2d7c9988";
      if (!n) c.fillRect(px, py, TILE_PIXELS, 8);
      if (!s) c.fillRect(px, py + TILE_PIXELS - 8, TILE_PIXELS, 8);
      if (!w) c.fillRect(px, py, 8, TILE_PIXELS);
      if (!e) c.fillRect(px + TILE_PIXELS - 8, py, 8, TILE_PIXELS);

      c.fillStyle = "#91b8ad66";
      if (!n) c.fillRect(px, py, TILE_PIXELS, 2);
      if (!s) c.fillRect(px, py + TILE_PIXELS - 2, TILE_PIXELS, 2);
      if (!w) c.fillRect(px, py, 2, TILE_PIXELS);
      if (!e) c.fillRect(px + TILE_PIXELS - 2, py, 2, TILE_PIXELS);

      // Diagonal cel-shaded river flow shimmer & ripples on water tiles
      if (tileAt(x, y) === 2) {
        c.fillStyle = "#7ed0ed34";
        const rx = px + 6 + random() * 18;
        const ry = py + 8 + random() * 24;
        c.fillRect(rx, ry, 10 + random() * 14, 2);
        if (random() < 0.55) {
          c.fillStyle = "#0b2a3b44";
          c.fillRect(px + 8 + random() * 16, py + 14 + random() * 18, 12, 2);
        }
      }
    }
  }

  // Pass 4: Water cast shadows under bridges
  c.fillStyle = "#081c2866";
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (tileAt(x, y) !== 3) continue;
      c.fillRect(
        x * TILE_PIXELS + 5,
        y * TILE_PIXELS + 6,
        TILE_PIXELS,
        TILE_PIXELS,
      );
    }
  }

  // Pass 5: the bridge decks. They are also drawn again over the ships that
  // sail under them (see `bridgeDeckPatches`).
  drawBridgeDecks(c, map);
  c.restore();
}

/** A rectangle of tiles, both ends included. */
export interface TileRegion {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Red Alert style heavy concrete and steel bridges (terrain 3) inside
 * `region` (the whole map by default). Used for the ground texture and, again,
 * for the decks drawn above ships that sail under a bridge.
 */
export function drawBridgeDecks(
  c: CanvasRenderingContext2D,
  map: Battlefield,
  region: TileRegion = { x0: 0, y0: 0, x1: map.width - 1, y1: map.height - 1 },
) {
  const tileAt = (tx: number, ty: number) =>
    tx < 0 || ty < 0 || tx >= map.width || ty >= map.height
      ? -1
      : map.terrain[ty * map.width + tx]!;
  const isAquatic = (tx: number, ty: number) => {
    const t = tileAt(tx, ty);
    return t === 2 || t === 3;
  };
  c.save();
  for (let y = region.y0; y <= region.y1; y++) {
    for (let x = region.x0; x <= region.x1; x++) {
      if (tileAt(x, y) !== 3) continue;
      const px = x * TILE_PIXELS,
        py = y * TILE_PIXELS;
      const nBridge = tileAt(x, y - 1) === 3;
      const sBridge = tileAt(x, y + 1) === 3;
      const wBridge = tileAt(x - 1, y) === 3;
      const eBridge = tileAt(x + 1, y) === 3;
      const horizontalSpan = wBridge || eBridge || (!nBridge && !sBridge);

      // Approach ramps / stone abutments where bridge meets land
      c.fillStyle = "#52554c";
      if (!isAquatic(x - 1, y)) c.fillRect(px - 8, py + 2, 10, TILE_PIXELS - 4);
      if (!isAquatic(x + 1, y))
        c.fillRect(px + TILE_PIXELS - 2, py + 2, 10, TILE_PIXELS - 4);
      if (!isAquatic(x, y - 1)) c.fillRect(px + 2, py - 8, TILE_PIXELS - 4, 10);
      if (!isAquatic(x, y + 1))
        c.fillRect(px + 2, py + TILE_PIXELS - 2, TILE_PIXELS - 4, 10);

      // Continuous armored deck base (seamless between adjacent bridge tiles)
      c.fillStyle = "#484c45";
      c.fillRect(px - 0.5, py - 0.5, TILE_PIXELS + 1, TILE_PIXELS + 1);
      c.fillStyle = "#7a7d72";
      c.fillRect(
        px + (wBridge ? 0 : 2),
        py + (nBridge ? 0 : 2),
        TILE_PIXELS - (wBridge ? 0 : 2) - (eBridge ? 0 : 2),
        TILE_PIXELS - (nBridge ? 0 : 2) - (sBridge ? 0 : 2),
      );

      // Steel expansion joints & subtle surface treads
      c.fillStyle = "#3a3d3755";
      if (horizontalSpan) {
        c.fillRect(px, py + 4, TILE_PIXELS, 1.5);
        c.fillRect(px, py + TILE_PIXELS - 5.5, TILE_PIXELS, 1.5);
        for (let sx = 10; sx < TILE_PIXELS; sx += 16)
          c.fillRect(px + sx, py + 5, 1.5, TILE_PIXELS - 10);
      } else {
        c.fillRect(px + 4, py, 1.5, TILE_PIXELS);
        c.fillRect(px + TILE_PIXELS - 5.5, py, 1.5, TILE_PIXELS);
        for (let sy = 10; sy < TILE_PIXELS; sy += 16)
          c.fillRect(px + 5, py + sy, TILE_PIXELS - 10, 1.5);
      }

      // Roadway yellow-ivory lane divider markings down the middle of 2- or 3-tile bridges
      c.fillStyle = "#dcd09c7a";
      if (horizontalSpan && nBridge && sBridge) {
        c.fillRect(px + 6, py + TILE_PIXELS / 2 - 1.5, 12, 3);
        c.fillRect(px + 26, py + TILE_PIXELS / 2 - 1.5, 12, 3);
      } else if (sBridge && tileAt(x, y - 1) !== 3 && tileAt(x, y + 2) !== 3) {
        c.fillRect(px + 6, py + TILE_PIXELS - 2, 12, 3);
        c.fillRect(px + 26, py + TILE_PIXELS - 2, 12, 3);
      } else if (eBridge && tileAt(x - 1, y) !== 3 && tileAt(x + 2, y) !== 3) {
        c.fillRect(px + TILE_PIXELS - 2, py + 6, 3, 12);
        c.fillRect(px + TILE_PIXELS - 2, py + 26, 3, 12);
      }

      // Steel guardrails & warning trim strictly along water-facing edges (tile === 2)
      const drawRail = (
        rx: number,
        ry: number,
        rw: number,
        rh: number,
        horiz: boolean,
      ) => {
        c.fillStyle = "#242c2a";
        c.fillRect(rx, ry, rw, rh);
        c.fillStyle = "#cfc397";
        c.fillRect(
          rx + (horiz ? 2 : 1.5),
          ry + (horiz ? 1.5 : 2),
          rw - (horiz ? 4 : 3),
          rh - (horiz ? 3 : 4),
        );
      };
      if (tileAt(x, y - 1) === 2) drawRail(px, py, TILE_PIXELS, 5, true);
      if (tileAt(x, y + 1) === 2)
        drawRail(px, py + TILE_PIXELS - 5, TILE_PIXELS, 5, true);
      if (tileAt(x - 1, y) === 2) drawRail(px, py, 5, TILE_PIXELS, false);
      if (tileAt(x + 1, y) === 2)
        drawRail(px + TILE_PIXELS - 5, py, 5, TILE_PIXELS, false);
    }
  }
  c.restore();
}

/**
 * The bridges of the map, one rectangle per connected bridge, grown by a tile
 * so the ramps and rails around its edge are included. Each one gets its own
 * small deck image above the ships, so a ship sails visibly under it.
 */
export function bridgeDeckPatches(map: Battlefield): TileRegion[] {
  const seen = new Set<number>();
  const patches: TileRegion[] = [];
  for (let start = 0; start < map.terrain.length; start++) {
    if (map.terrain[start] !== 3 || seen.has(start)) continue;
    const patch = { x0: map.width, y0: map.height, x1: 0, y1: 0 };
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const tile = stack.pop()!;
      const x = tile % map.width,
        y = Math.floor(tile / map.width);
      patch.x0 = Math.min(patch.x0, x);
      patch.y0 = Math.min(patch.y0, y);
      patch.x1 = Math.max(patch.x1, x);
      patch.y1 = Math.max(patch.y1, y);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
        const next = ny * map.width + nx;
        if (map.terrain[next] === 3 && !seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    patches.push({
      x0: Math.max(0, patch.x0 - 1),
      y0: Math.max(0, patch.y0 - 1),
      x1: Math.min(map.width - 1, patch.x1 + 1),
      y1: Math.min(map.height - 1, patch.y1 + 1),
    });
  }
  return patches;
}

/**
 * The ground of a headquarters (#316): a sandy army yard with tonal
 * variation, wind ripples, grain, mud, tire tracks and a painted launch lane
 * on the side its new units leave from. It is drawn on its own
 * canvas and cut out with a blurred, irregular mask, so its edge fades into
 * the grass instead of ending at a hard border. It stays inside the
 * headquarters' clearance ring. Deterministic: every variation comes from a
 * fixed hash, not the surface's random generator.
 */
function armyYard(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  team: 0 | 1,
) {
  const R = 110,
    margin = 40,
    size = (R + margin) * 2;
  const hash = (n: number) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.translate(size / 2, size / 2);
  // New units leave a headquarters on its enemy-facing side (east for blue,
  // west for red; see productionExits), so red's yard is drawn mirrored and
  // its launch lane faces west.
  g.scale(team === 0 ? 1 : -1, 1);
  const blob = (
    bx: number,
    by: number,
    radius: number,
    color: string,
    alpha: number,
  ) => {
    const gradient = g.createRadialGradient(bx, by, 0, bx, by, radius);
    gradient.addColorStop(0, color + alpha.toString(16).padStart(2, "0"));
    gradient.addColorStop(1, color + "00");
    g.fillStyle = gradient;
    g.fillRect(bx - radius, by - radius, radius * 2, radius * 2);
  };
  const span = R + margin;
  g.fillStyle = "#b39c6c";
  g.fillRect(-span, -span, span * 2, span * 2);
  // Broad tonal variation: sun-bleached and darker, damper sand.
  for (let i = 0; i < 90; i++) {
    const bx = (hash(i) * 2 - 1) * span,
      by = (hash(i + 700) * 2 - 1) * span,
      light = hash(i + 1400) < 0.5;
    blob(
      bx,
      by,
      16 + hash(i + 2100) * 34,
      light ? "#d2bc8c" : "#8e7a52",
      light ? 0x55 : 0x40,
    );
  }
  // Wind ripples: short wavy crests with a lit side and a shaded side.
  g.lineWidth = 1;
  for (let i = 0; i < 52; i++) {
    const rx = (hash(i + 3000) * 2 - 1) * R,
      ry = (hash(i + 3100) * 2 - 1) * R,
      length = 14 + hash(i + 3200) * 22;
    for (const [dy, color] of [
      [0, "#e0cfa255"],
      [1.2, "#7c6a4655"],
    ] as const) {
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(rx, ry + dy);
      g.quadraticCurveTo(rx + length / 2, ry + dy - 3, rx + length, ry + dy);
      g.stroke();
    }
  }
  // Fine grain: single light and dark sand grains.
  for (let i = 0; i < 3400; i++) {
    const gx = (hash(i + 5000) * 2 - 1) * span,
      gy = (hash(i + 9000) * 2 - 1) * span,
      tone = hash(i + 13000);
    g.fillStyle =
      tone < 0.4 ? "#7d6a4677" : tone < 0.75 ? "#d8c595aa" : "#a28b5e99";
    g.fillRect(gx, gy, tone > 0.92 ? 2 : 1, tone > 0.92 ? 2 : 1);
  }
  // Mud where vehicles churn the ground: wet dark centres, drier rims.
  for (const [mx, my, rx, ry] of [
    [-58, 62, 28, 15],
    [40, 72, 30, 12],
    [74, -6, 15, 24],
  ] as const) {
    g.fillStyle = "#7d65408c";
    g.beginPath();
    g.ellipse(mx, my, rx, ry, 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#5a4529b0";
    g.beginPath();
    g.ellipse(mx + 2, my + 1, rx * 0.6, ry * 0.55, 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c9b48a66";
    g.beginPath();
    g.ellipse(
      mx - rx * 0.2,
      my - ry * 0.25,
      rx * 0.25,
      ry * 0.15,
      0.3,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  // Tire tracks running out through the front of the yard, with treads.
  for (const offset of [-9, 9]) {
    g.lineWidth = 4;
    g.strokeStyle = "#7a664488";
    g.beginPath();
    g.moveTo(span, 40 + offset);
    g.bezierCurveTo(60, 40 + offset, 30, 70 + offset, -20 + offset, span);
    g.stroke();
    g.lineWidth = 1;
    g.setLineDash([2, 3]);
    g.strokeStyle = "#5f4f3399";
    g.stroke();
    g.setLineDash([]);
  }
  // The launch lane on the side new units leave from: two dashed edge lines
  // and team-colored chevrons pointing out, readable when units gather there.
  g.lineWidth = 2;
  g.setLineDash([6, 5]);
  g.strokeStyle = "#ece2c0aa";
  for (const ly of [-34, 34]) {
    g.beginPath();
    g.moveTo(58, ly);
    g.lineTo(R + 6, ly);
    g.stroke();
  }
  g.setLineDash([]);
  g.fillStyle = TEAM_COLORS[team];
  for (const cx of [66, 82, 98]) {
    g.beginPath();
    g.moveTo(cx, -16);
    g.lineTo(cx + 9, 0);
    g.lineTo(cx, 16);
    g.lineTo(cx - 5, 16);
    g.lineTo(cx + 4, 0);
    g.lineTo(cx - 5, -16);
    g.closePath();
    g.fill();
  }
  // Cut the yard out with an irregular, blurred mask: a rounded square whose
  // edge wanders, softened so the sand fades into the grass.
  const edge = new Path2D();
  const points = 96;
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2,
      cos = Math.cos(a),
      sin = Math.sin(a);
    // A superellipse: square-ish with rounded corners.
    const square = Math.pow(
      Math.pow(Math.abs(cos), 5) + Math.pow(Math.abs(sin), 5),
      -1 / 5,
    );
    const radius =
      R * square * 0.97 +
      (hash(i + 20000) - 0.5) * 18 +
      Math.sin(a * 7 + team) * 5;
    if (i === 0) edge.moveTo(cos * radius, sin * radius);
    else edge.lineTo(cos * radius, sin * radius);
  }
  edge.closePath();
  g.globalCompositeOperation = "destination-in";
  g.filter = "blur(9px)";
  g.fillStyle = "#000";
  g.fill(edge);
  g.filter = "none";
  g.globalCompositeOperation = "source-over";
  c.drawImage(canvas, x - size / 2, y - size / 2);
}

export function drawSurface(
  scene: Phaser.Scene,
  c: CanvasRenderingContext2D,
  random: () => number,
  map: Battlefield,
): void {
  if (map.id === "copper-spring") {
    drawCopperSurface(scene, c, random, map);
    for (const team of [0, 1] as const) {
      const [x, y] = BATTLEFIELDS[map.id].headquarters[team];
      armyYard(c, (x + 0.5) * TILE_PIXELS, (y + 0.5) * TILE_PIXELS, team);
    }
    return;
  }
  const width = map.width * TILE_PIXELS;
  const height = map.height * TILE_PIXELS;
  c.fillStyle = "#566341";
  c.fillRect(0, 0, width, height);
  if (scene.textures.exists(MEADOW)) {
    c.drawImage(
      scene.textures.get(MEADOW).getSourceImage() as HTMLImageElement,
      0,
      0,
      width,
      height,
    );
    c.fillStyle = "#233d3530";
    c.fillRect(0, 0, width, height);
  }
  if (scene.textures.exists(MEADOW_DETAIL)) {
    const detail = scene.textures
      .get(MEADOW_DETAIL)
      .getSourceImage() as HTMLImageElement;
    const pattern = c.createPattern(detail, "repeat");
    if (pattern) {
      const scale = MEADOW_DETAIL_REPEAT / detail.width;
      pattern.setTransform(new DOMMatrix().scale(scale));
      c.save();
      c.globalCompositeOperation = "soft-light";
      c.globalAlpha = 0.56;
      c.fillStyle = pattern;
      c.fillRect(0, 0, width, height);
      c.restore();
    }
  }
  biomeUnderlays(c, map);
  roadNetwork(c, random, map);
  waterAndBridges(c, random, map);
  armyYard(c, 8.5 * TILE_PIXELS, 37.5 * TILE_PIXELS, 0);
  armyYard(c, 63.5 * TILE_PIXELS, 10.5 * TILE_PIXELS, 1);
}
