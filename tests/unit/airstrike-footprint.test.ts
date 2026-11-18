import { describe, expect, it } from "vitest";
import { TILE, type PlayerId } from "../../packages/shared/src/index";
import {
  createGame,
  headquarters,
  step,
  submitCommand,
} from "../../packages/simulation/src/index";
import { airstrikeFootprint } from "../../apps/web/src/input/airstrike-footprint";

const MAP = createGame().map;
const LAST = MAP.width - 1;

/** Fires a real airstrike through the engine and returns the tiles its missiles hit. */
function impacts(owner: PlayerId, tileX: number, tileY: number) {
  const state = createGame();
  const hq = headquarters(state, owner)!;
  expect(
    submitCommand(state, {
      type: "airstrike",
      playerId: owner,
      tick: state.tick,
      headquartersId: hq.id,
      tileX,
      tileY,
    }).ok,
  ).toBe(true);
  const hits = new Map<string, { tileX: number; tileY: number }>();
  for (let i = 0; i < 2000; i++) {
    step(state);
    for (const e of state.events)
      if (e.type === "airstrike-impact" && e.owner === owner)
        hits.set(`${e.tick}:${e.to.x}:${e.to.y}`, {
          tileX: Math.floor(e.to.x / TILE),
          tileY: Math.floor(e.to.y / TILE),
        });
    if (!state.airstrikes.length && !state.commands.length) break;
  }
  return [...hits.values()].sort((a, b) => a.tileX - b.tileX);
}

describe("airstrike aiming footprint", () => {
  it("outlines the aimed tile and its two horizontal neighbours", () => {
    for (const owner of [0, 1] as PlayerId[])
      expect(airstrikeFootprint(owner, 17, 9, MAP)).toEqual([
        { tileX: 16, tileY: 9 },
        { tileX: 17, tileY: 9 },
        { tileX: 18, tileY: 9 },
      ]);
  });

  it("keeps only the in-bounds tiles at either map edge", () => {
    for (const owner of [0, 1] as PlayerId[]) {
      expect(airstrikeFootprint(owner, 0, 0, MAP)).toEqual([
        { tileX: 0, tileY: 0 },
        { tileX: 1, tileY: 0 },
      ]);
      expect(airstrikeFootprint(owner, LAST, MAP.height - 1, MAP)).toEqual([
        { tileX: LAST - 1, tileY: MAP.height - 1 },
        { tileX: LAST, tileY: MAP.height - 1 },
      ]);
    }
  });

  it("shows nothing off the map or between tiles, where the command is refused", () => {
    for (const [x, y] of [
      [-1, 5],
      [MAP.width, 5],
      [5, -1],
      [5, MAP.height],
      [5.5, 5],
    ])
      expect(airstrikeFootprint(0, x!, y!, MAP)).toEqual([]);
  });

  it("matches the tiles a real airstrike hits, for both players, inside and at both edges", () => {
    for (const owner of [0, 1] as PlayerId[])
      for (const [x, y] of [
        [17, 9],
        [0, 3],
        [LAST, MAP.height - 1],
      ]) {
        const real = impacts(owner, x!, y!);
        expect(real.length, `owner ${owner} at ${x},${y}`).toBeGreaterThan(0);
        expect(airstrikeFootprint(owner, x!, y!, MAP)).toEqual(real);
      }
  });
});
