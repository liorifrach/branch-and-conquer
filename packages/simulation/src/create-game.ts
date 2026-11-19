import { DEFAULT_MAP_ID, type GameState, type MapId } from "@bac/shared";
import {
  alpineHeadquarters,
  createAlpineSpring,
  createBattlefield,
  tileCenter,
} from "@bac/content";
import { spawnEntity } from "./entities";
import { revealVision, unexplored } from "./systems/vision";

export function createGame(
  seed = 2026,
  mapId: MapId = DEFAULT_MAP_ID,
): GameState {
  const player = () => ({
    credits: 360,
    gathered: 0,
    lost: 0,
    produced: 0,
    nextBuildTick: 0,
    upgrades: {},
  });
  const alpine = mapId === "alpine-spring";
  const map = alpine ? createAlpineSpring() : createBattlefield();
  const state: GameState = {
    version: 1,
    seed: seed >>> 0,
    randomState: seed >>> 0 || 1,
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
    const { x, y } = alpine
      ? alpineHeadquarters(owner)
      : owner === 0
        ? { x: 8, y: 37 }
        : { x: 63, y: 10 };
    const facing = owner === 0 ? 1 : -1;
    const headquarters = spawnEntity(
      state,
      "headquarters",
      owner,
      tileCenter(x, y),
    );
    if (alpine) headquarters.rally = tileCenter(x + facing * 4, y);
    spawnEntity(
      state,
      "harvester",
      owner,
      tileCenter(x + facing * 2, y - facing * 2),
    );
    for (let i = 0; i < 3; i++)
      spawnEntity(
        state,
        "soldier",
        owner,
        tileCenter(x + facing * 3, y - 1 + i),
      );
  }
  revealVision(state);
  return state;
}
