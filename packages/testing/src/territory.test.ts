import { describe, expect, it } from "vitest";
import { BATTLEFIELDS, TERRITORY, validateTerritory } from "@bac/content";
import type { BattlefieldId, GameState } from "@bac/shared";
import {
  createGame,
  headquarters,
  isCoreTile,
  startTerritory,
  territoryOwner,
  tileOf,
} from "@bac/simulation";

/**
 * Territory (#365): every tile belongs to a player or nobody. These tests
 * cover the starting territory; capture and snapshots follow below.
 */

const MAPS = Object.keys(BATTLEFIELDS) as BattlefieldId[];

/** Squared tile distance from (x, y) to `owner`'s headquarters tile. */
function hqDistanceSq(state: GameState, owner: 0 | 1, x: number, y: number) {
  const hq = tileOf(headquarters(state, owner)!);
  return (x - hq.tileX) ** 2 + (y - hq.tileY) ** 2;
}

describe("start territory", () => {
  it("owns exactly the tiles within the start radius of each HQ on every shipped map", () => {
    for (const id of MAPS) {
      const state = createGame(2026, id);
      const { width, height } = state.map;
      const limit = TERRITORY.startRadiusTiles ** 2;
      const expected: number[] = [];
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const d0 = hqDistanceSq(state, 0, x, y),
            d1 = hqDistanceSq(state, 1, x, y);
          const in0 = d0 <= limit,
            in1 = d1 <= limit;
          if (in0 && in1) expected.push(d0 < d1 ? 0 : d1 < d0 ? 1 : -1);
          else expected.push(in0 ? 0 : in1 ? 1 : -1);
        }
      expect(state.territory!.owner).toEqual(expected);
      expect(state.territory!.progress.every((p) => p === 0)).toBe(true);
    }
  });

  it("start territories are disjoint and mirror each other", () => {
    for (const id of MAPS) {
      const state = createGame(2026, id);
      const owner = state.territory!.owner;
      expect(owner.filter((o) => o === 0).length).toBe(
        owner.filter((o) => o === 1).length,
      );
      const limit = TERRITORY.startRadiusTiles ** 2;
      for (let y = 0; y < state.map.height; y++)
        for (let x = 0; x < state.map.width; x++)
          expect(
            hqDistanceSq(state, 0, x, y) <= limit &&
              hqDistanceSq(state, 1, x, y) <= limit,
          ).toBe(false);
    }
  });

  it("core tiles are those within 4 tiles of an HQ", () => {
    const state = createGame();
    const hq = tileOf(headquarters(state, 0)!);
    expect(isCoreTile(state, hq.tileX, hq.tileY)).toBe(true);
    expect(isCoreTile(state, hq.tileX + 4, hq.tileY)).toBe(true);
    expect(isCoreTile(state, hq.tileX + 5, hq.tileY)).toBe(false);
  });

  it("territoryOwner returns null off the map and for neutral tiles", () => {
    const state = createGame();
    const hq = tileOf(headquarters(state, 1)!);
    expect(territoryOwner(state, hq.tileX, hq.tileY)).toBe(1);
    expect(territoryOwner(state, -1, 0)).toBeNull();
    expect(territoryOwner(state, state.map.width, 0)).toBeNull();
    const neutral = state.territory!.owner.indexOf(-1);
    expect(
      territoryOwner(
        state,
        neutral % state.map.width,
        Math.floor(neutral / state.map.width),
      ),
    ).toBeNull();
  });

  it("startTerritory reproduces the territory of a new game", () => {
    const state = createGame();
    expect(startTerritory(state)).toEqual(state.territory);
  });

  it("content rejects invalid territory rules", () => {
    expect(() => validateTerritory(TERRITORY)).not.toThrow();
    expect(() =>
      validateTerritory({ ...TERRITORY, coreRadiusTiles: 8 }),
    ).toThrow();
    expect(() =>
      validateTerritory({ ...TERRITORY, distanceStrength: 101 }),
    ).toThrow();
    expect(() =>
      validateTerritory({
        ...TERRITORY,
        presence: {
          ...TERRITORY.presence,
          aircraft: { weight: 1, radiusTiles: 3 },
        },
      }),
    ).toThrow();
  });
});
