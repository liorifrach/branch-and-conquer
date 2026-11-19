import { describe, expect, it } from "vitest";
import {
  TERRAIN_FOREST,
  TERRAIN_LAKE,
  TERRAIN_MUD,
  TERRAIN_OPEN,
} from "@bac/shared";
import { tileCenter } from "@bac/content";
import {
  createGame,
  findPath,
  placementCheck,
  spawnEntity,
  step,
  submitCommand,
  tileOf,
  walkable,
} from "@bac/simulation";

describe("new terrain types (lakes, forests, mud)", () => {
  it("keeps Verdant Divide terrain symmetrically mirrored across both teams", () => {
    const state = createGame(1);
    const { width, height, terrain } = state.map;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        expect(terrain[y * width + x]).toBe(
          terrain[(height - 1 - y) * width + (width - 1 - x)],
        );
      }
    }
    expect(terrain.includes(TERRAIN_LAKE)).toBe(true);
    expect(terrain.includes(TERRAIN_FOREST)).toBe(true);
    expect(terrain.includes(TERRAIN_MUD)).toBe(true);
  });

  it("blocks ground movement on lakes while letting units route around and shoot across", () => {
    const state = createGame(2);
    // Lake at (11..13, 2..3)
    expect(state.map.terrain[2 * state.map.width + 12]).toBe(TERRAIN_LAKE);
    expect(walkable(state, 12, 2)).toBe(false);

    const path = findPath(state, tileCenter(10, 2), tileCenter(14, 2));
    expect(path.length).toBeGreaterThan(4);
    expect(
      path.some((p) => {
        const t = tileOf(p);
        return (
          state.map.terrain[t.tileY * state.map.width + t.tileX] ===
          TERRAIN_LAKE
        );
      }),
    ).toBe(false);

    // Units can still fire across a 1-tile lake strip.
    const blue = spawnEntity(state, "soldier", 0, tileCenter(11, 4));
    const red = spawnEntity(state, "soldier", 1, tileCenter(13, 4));
    const hpBefore = red.health;
    for (let i = 0; i < 20; i++) step(state);
    expect(red.health).toBeLessThan(hpBefore);
    expect(blue.health).toBeGreaterThan(0);
  });

  it("slows ground movement deterministically on forest (70%) and mud (55%) tiles", () => {
    const measureDistance = (tileKind: number) => {
      const state = createGame(3);
      for (let x = 10; x <= 20; x++) {
        state.map.terrain[14 * state.map.width + x] = tileKind;
      }
      const unit = spawnEntity(state, "soldier", 0, tileCenter(10, 14));
      const startX = unit.x;
      submitCommand(state, {
        type: "move",
        playerId: 0,
        tick: state.tick,
        entityIds: [unit.id],
        destination: tileCenter(20, 14),
      });
      for (let i = 0; i < 25; i++) step(state);
      return unit.x - startX;
    };

    const openDist = measureDistance(TERRAIN_OPEN);
    const forestDist = measureDistance(TERRAIN_FOREST);
    const mudDist = measureDistance(TERRAIN_MUD);

    expect(forestDist).toBeLessThan(openDist);
    expect(mudDist).toBeLessThan(forestDist);
    expect(mudDist).toBeGreaterThan(0);
  });

  it("forbids building placement on lakes, forests, and mud", () => {
    const state = createGame(4);
    state.players[0].credits = 2000;
    // Place test tiles within 8 tiles of Blue HQ (5, 13)
    const samples: [number, number, number][] = [
      [10, 11, TERRAIN_LAKE],
      [10, 12, TERRAIN_FOREST],
      [10, 13, TERRAIN_MUD],
    ];
    for (const [x, y, kind] of samples) {
      state.map.terrain[y * state.map.width + x] = kind;
      const result = placementCheck(state, 0, "turret", x, y);
      expect(result.ok).toBe(false);
    }
  });
});
