import type { BattlefieldId, GameState } from "@bac/shared";
import {
  BATTLEFIELDS,
  DEFAULT_BATTLEFIELD,
  isBattlefieldId,
  tileCenter,
} from "@bac/content";
import { spawnEntity } from "./entities";
import { revealVision, unexplored } from "./systems/vision";

export function createGame(
  seed = 2026,
  battlefield: BattlefieldId = DEFAULT_BATTLEFIELD,
): GameState {
  if (!isBattlefieldId(battlefield))
    throw new Error(`Unknown battlefield: ${String(battlefield)}`);
  const player = () => ({
    credits: 360,
    gathered: 0,
    lost: 0,
    produced: 0,
    nextBuildTick: 0,
    upgrades: {},
  });
  const normalizedSeed = seed >>> 0;
  const layout = BATTLEFIELDS[battlefield];
  const map = layout.create(normalizedSeed);
  const state: GameState = {
    version: 1,
    seed: normalizedSeed,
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
    airstrikes: [],
    explored: unexplored(map),
  };
  for (const owner of [0, 1] as const) {
    const [x, y] = layout.headquarters[owner];
    const base = spawnEntity(state, "headquarters", owner, tileCenter(x, y));
    const [rallyX, rallyY] = layout.rally[owner];
    base.rally = tileCenter(rallyX, rallyY);
    spawnEntity(
      state,
      "harvester",
      owner,
      tileCenter(x + (owner === 0 ? 2 : -2), owner === 0 ? y - 2 : y + 2),
    );
    for (let i = 0; i < 3; i++)
      spawnEntity(
        state,
        "soldier",
        owner,
        tileCenter(x + (owner === 0 ? 3 : -3), y - 1 + i),
      );
  }
  revealVision(state);
  return state;
}
