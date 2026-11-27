import { describe, expect, it } from "vitest";
import {
  PONTOON_BUILD_TICKS,
  PONTOON_HEALTH,
  TERRAIN_OPEN,
  TERRAIN_WATER,
} from "@bac/content";
import { createGame, hashState, restore, serialize } from "@bac/simulation";

describe("PontoonBridge state & serialization (#684)", () => {
  it("restores legacy snapshots without pontoons or pontoonVersion", () => {
    const state = createGame(11);
    const saved = serialize(state);
    const restored = restore(saved);
    expect(restored.pontoons).toBeUndefined();
    expect(hashState(restored)).toBe(hashState(state));
  });

  it("round-trips building and active pontoons deterministically", () => {
    const state = createGame(11);
    const y = 20;
    for (let x = 15; x <= 17; x++)
      state.map.terrain[y * state.map.width + x] = TERRAIN_WATER;
    state.map.terrain[y * state.map.width + 14] = TERRAIN_OPEN;
    state.map.terrain[y * state.map.width + 18] = TERRAIN_OPEN;
    state.pontoonVersion = 2;
    state.pontoons = [
      {
        id: 1,
        owner: 0,
        tiles: [
          { tileX: 15, tileY: y },
          { tileX: 16, tileY: y },
          { tileX: 17, tileY: y },
        ],
        nearBank: { tileX: 14, tileY: y },
        farBank: { tileX: 18, tileY: y },
        status: "active",
        progress: PONTOON_BUILD_TICKS,
        buildTicks: PONTOON_BUILD_TICKS,
        health: PONTOON_HEALTH,
        maxHealth: PONTOON_HEALTH,
        builderId: 99,
      },
    ];
    const restored = restore(serialize(state));
    expect(hashState(restored)).toBe(hashState(state));
    expect(restored.pontoons).toHaveLength(1);
    expect(restored.pontoonVersion).toBe(2);
  });

  it("rejects invalid pontoon snapshots", () => {
    const state = createGame(11);
    state.map.terrain[20 * state.map.width + 15] = TERRAIN_OPEN;
    state.pontoons = [
      {
        id: 1,
        owner: 0,
        tiles: [{ tileX: 15, tileY: 20 }],
        nearBank: { tileX: 14, tileY: 20 },
        farBank: { tileX: 16, tileY: 20 },
        status: "active",
        progress: PONTOON_BUILD_TICKS,
        buildTicks: PONTOON_BUILD_TICKS,
        health: PONTOON_HEALTH,
        maxHealth: PONTOON_HEALTH,
        builderId: 1,
      },
    ];
    expect(() => restore(serialize(state))).toThrow(
      "Pontoon tile must sit on water",
    );
  });
});
