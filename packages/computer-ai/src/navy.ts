import type {
  Entity,
  GameCommand,
  GameState,
  PlayerId,
  Point,
} from "@bac/shared";
import { TILE } from "@bac/shared";
import {
  DEFINITIONS,
  PORT_RADIUS_TILES,
  MAX_SHIPS_PER_PORT,
} from "@bac/content";
import { siteCheck } from "@bac/simulation";

/** The opponent starts to think about a port from this tick (2 minutes). */
export const NAVY_FROM_TICK = 2400;
/** It needs this many ground fighters and 2 harvesters first, so the army and economy come first. */
export const NAVY_MIN_FIGHTERS = 5;
/** Only the first few candidate sites are checked, each check is a flood fill. */
const SITES_CHECKED = 6;
/** The port is placed and the ships sent at these tick multiples. */
const BUILD_EVERY = 100;
const WAVE_EVERY = 600;
const FIRST_WAVE = 1800;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * The legal site nearest to the opponent's headquarters for a port: open
 * ground on a bank within the port radius, on ground it has explored, found
 * with the same `siteCheck` the player's placement uses. Undefined when it has
 * not explored a bank yet (its scout does that).
 */
export function portSite(
  seen: GameState,
  playerId: PlayerId,
  hq: Entity,
): { tileX: number; tileY: number } | undefined {
  const { width, height, terrain } = seen.map;
  const explored = seen.explored[playerId];
  const home = { x: hq.x / TILE, y: hq.y / TILE };
  const wet = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && terrain[y * width + x] === 2;
  const banks: { x: number; y: number; reach: number }[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (terrain[y * width + x] !== 0 || explored[y * width + x] !== 1)
        continue;
      if (!SIDES.some(([dx, dy]) => wet(x + dx, y + dy))) continue;
      const reach = Math.hypot(x + 0.5 - home.x, y + 0.5 - home.y);
      if (reach <= PORT_RADIUS_TILES) banks.push({ x, y, reach });
    }
  banks.sort((a, b) => a.reach - b.reach || a.y - b.y || a.x - b.x);
  for (const { x, y } of banks.slice(0, SITES_CHECKED))
    if (siteCheck(seen, playerId, "port", x, y).ok)
      return { tileX: x, tileY: y };
  return undefined;
}

export interface NavyPlan {
  /** Hold back credits from ground units: a port or the first ship is next. */
  saving: boolean;
  commands: GameCommand[];
}

/**
 * The opponent's naval strategy, with the same commands as the player: once
 * its army and economy stand it saves for a port on the nearest legal bank,
 * trains a few Gunboats, and sends them with each attack wave towards the
 * player's headquarters (an order to land goes to the nearest water). It
 * decides only from what it has explored and seen.
 */
export function navyPlan(
  seen: GameState,
  playerId: PlayerId,
  hq: Entity,
  units: readonly Entity[],
  groundFighters: number,
  enemy: Point,
): NavyPlan {
  const base = { playerId, tick: seen.tick };
  const commands: GameCommand[] = [];
  const credits = seen.players[playerId].credits;
  const port = units.find((e) => e.kind === "port");
  const harvesters = units.filter((e) => e.kind === "harvester").length;
  if (!port) {
    const ready =
      seen.tick >= NAVY_FROM_TICK &&
      groundFighters >= NAVY_MIN_FIGHTERS &&
      harvesters >= 2;
    if (!ready || seen.tick % BUILD_EVERY !== 0)
      return { saving: ready && credits < DEFINITIONS.port.cost, commands };
    const site = portSite(seen, playerId, hq);
    if (!site) return { saving: false, commands };
    if (credits >= DEFINITIONS.port.cost)
      commands.push({ ...base, type: "build", buildingKind: "port", ...site });
    return { saving: credits < DEFINITIONS.port.cost, commands };
  }
  if (port.construction > 0) return { saving: false, commands };
  const ships = units.filter((e) => e.kind === "gunboat");
  const inYard = port.queue.length;
  if (
    ships.length + inYard < MAX_SHIPS_PER_PORT &&
    inYard === 0 &&
    credits >= DEFINITIONS.gunboat.cost
  )
    commands.push({
      ...base,
      type: "produce",
      headquartersId: port.id,
      kind: "gunboat",
    });
  // The first ship is worth saving for; later ones are bought from the surplus.
  const saving =
    ships.length + inYard === 0 && credits < DEFINITIONS.gunboat.cost;
  if (
    ships.length >= 2 &&
    seen.tick >= FIRST_WAVE &&
    seen.tick % WAVE_EVERY === 0
  )
    commands.push({
      ...base,
      type: "attack-move",
      entityIds: ships.map((e) => e.id),
      destination: { x: enemy.x, y: enemy.y },
    });
  return { saving, commands };
}
