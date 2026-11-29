import { describe, expect, it } from "vitest";
import { tileCenter } from "@bac/content";
import {
  createGame,
  spawnEntity,
  step,
  submitCommand,
  tileOf,
  walkable,
} from "@bac/simulation";

describe("trench digging inside strongpoints (#818)", () => {
  it.each([0, 1] as const)(
    "refuses the occupied centre tile without charging player %i or using a trench slot",
    (owner) => {
      const state = createGame(42);
      state.entities = state.entities.filter(
        (entity) => entity.kind === "headquarters",
      );
      for (const entity of state.entities) entity.queue = [];
      state.commands = [];
      state.players[owner].credits = 1000;
      const building = state.garrisons![0]!;
      const { tileX, tileY } = tileOf(building);
      // The doorway is two tiles from the centre: within digging range,
      // on actual open ground outside the intact 3-by-3 shell.
      const sentinel = spawnEntity(
        state,
        "soldier",
        owner,
        tileCenter(tileX + 2, tileY),
      );
      step(state);
      expect(walkable(state, tileX + 2, tileY, sentinel)).toBe(true);
      expect(walkable(state, tileX, tileY, sentinel)).toBe(false);
      const credits = state.players[owner].credits;
      const trenches = structuredClone(state.trenches);
      const health = building.health;
      const result = submitCommand(state, {
        type: "dig-trench",
        playerId: owner,
        tick: state.tick,
        sentinelId: sentinel.id,
        tileX,
        tileY,
      });
      step(state);
      expect(result.ok).toBe(false);
      expect(state.players[owner].credits).toBe(credits);
      expect(state.trenches).toEqual(trenches);
      expect(building.health).toBe(health);
    },
  );
});
