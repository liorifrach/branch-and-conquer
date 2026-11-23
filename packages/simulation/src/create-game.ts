import {
  DEFAULT_DIFFICULTY,
  isDifficulty,
  isOpeningKind,
  type OpeningKind,
  type BattlefieldId,
  type Difficulty,
  type GameMode,
  type GameState,
} from "@bac/shared";
import {
  BATTLEFIELDS,
  OPENINGS,
  openingCredits,
  DEFAULT_BATTLEFIELD,
  DRONE_RENEW_TICKS,
  DRONE_START_STOCK,
  isBattlefieldId,
  tileCenter,
} from "@bac/content";
import { spawnEntity } from "./entities";
import { revealVision, unexplored } from "./systems/vision";

/**
 * A new match on the chosen battlefield. In Survival (issue #230) red keeps
 * only its headquarters, with no harvester, army or credits: its waves are
 * funded by the wave schedule instead.
 */
export function createGame(
  seed = 2026,
  battlefield: BattlefieldId = DEFAULT_BATTLEFIELD,
  mode: GameMode = "skirmish",
  difficulty: Difficulty = DEFAULT_DIFFICULTY,
  opening: OpeningKind = "standard",
): GameState {
  if (!isBattlefieldId(battlefield))
    throw new Error(`Unknown battlefield: ${String(battlefield)}`);
  if (!isDifficulty(difficulty))
    throw new RangeError("Unsupported opponent difficulty");
  if (!isOpeningKind(opening))
    throw new RangeError("Unsupported Skirmish opening");
  if (mode !== "skirmish" && opening !== "standard")
    throw new RangeError("Custom openings require Skirmish");
  const player = () => ({
    credits: openingCredits(opening),
    gathered: 0,
    lost: 0,
    produced: 0,
    nextBuildTick: 0,
    drones: DRONE_START_STOCK,
    nextDroneTick: DRONE_RENEW_TICKS,
    upgrades: {},
  });
  const normalizedSeed = seed >>> 0;
  const layout = BATTLEFIELDS[battlefield];
  const map = layout.create(normalizedSeed);
  map.elevation ??= Array<number>(map.width * map.height).fill(0);
  map.vantagePoints ??= [];
  const state: GameState = {
    version: 1,
    seed: normalizedSeed,
    difficulty,
    randomState: normalizedSeed || 1,
    tick: 0,
    nextId: 1,
    nextProductionId: 1,
    map,
    entities: [],
    players: [player(), player()],
    commands: [],
    events: [],
    outcome: "playing",
    mines: [],
    trenches: [],
    airstrikes: [],
    wrecks: [],
    tunnels: [],
    drones: [],
    explored: unexplored(map),
    baseBlasts: [],
    supplyDrop: null,
  };
  if (opening !== "standard") state.opening = opening;
  const survival = mode === "survival";
  if (survival) {
    state.mode = "survival";
    state.survival = { credited: [], units: [] };
    state.players[1].credits = 0;
  }
  for (const owner of [0, 1] as const) {
    const [x, y] = layout.headquarters[owner];
    const facing = owner === 0 ? 1 : -1;
    const base = spawnEntity(state, "headquarters", owner, tileCenter(x, y));
    const [rallyX, rallyY] = layout.rally[owner];
    base.rally = tileCenter(rallyX, rallyY);
    if (survival && owner === 1) continue;
    // Reuse the four existing clear deployment slots, mirrored by owner.
    // Standard retains its original entity IDs, order and exact positions.
    for (const [index, kind] of OPENINGS[opening].units.entries())
      spawnEntity(
        state,
        kind,
        owner,
        index === 0
          ? tileCenter(x + facing * 2, y - facing * 2)
          : tileCenter(x + facing * 3, y + facing * (index - 2)),
      );
  }
  revealVision(state);
  return state;
}
