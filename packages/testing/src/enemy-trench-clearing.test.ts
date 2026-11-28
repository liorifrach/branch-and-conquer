import { describe, expect, it } from "vitest";
import { OBSTACLE_CLEAR_TICKS, tileCenter } from "@bac/content";
import {
  createGame,
  spawnEntity,
  step,
  submitCommand,
  walkable,
} from "@bac/simulation";

describe("Bulldozer enemy-trench clearing", () => {
  it.each([0, 1] as const)(
    "clears an enemy trench after the full work time for player %i",
    (owner) => {
      const state = createGame(42);
      state.entities = state.entities.filter(
        (entity) => entity.kind === "headquarters",
      );
      const dozer = spawnEntity(state, "bulldozer", owner, tileCenter(12, 13));
      state.trenches.push({
        owner: owner === 0 ? 1 : 0,
        tileX: 13,
        tileY: 13,
      });
      step(state);

      expect(walkable(state, 13, 13, dozer)).toBe(false);
      expect(
        submitCommand(state, {
          type: "clear-obstacle",
          playerId: owner,
          tick: state.tick,
          entityIds: [dozer.id],
          tileX: 13,
          tileY: 13,
        }),
      ).toEqual({ ok: true });

      for (let tick = 0; tick < OBSTACLE_CLEAR_TICKS - 1; tick++) step(state);
      expect(state.trenches).toHaveLength(1);
      expect(walkable(state, 13, 13, dozer)).toBe(false);

      step(state);
      expect(state.trenches).toHaveLength(0);
      expect(walkable(state, 13, 13, dozer)).toBe(true);
    },
  );
});
