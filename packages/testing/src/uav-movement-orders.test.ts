import { describe, expect, it } from "vitest";
import type { PlayerId } from "@bac/shared";
import { tileCenter } from "@bac/content";
import {
  createGame,
  distance,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";

function fixture(owner: PlayerId) {
  const state = createGame(42);
  state.entities = state.entities.filter(
    (entity) => entity.kind === "headquarters",
  );
  for (const entity of state.entities) entity.queue = [];
  state.commands = [];
  const origin = tileCenter(28, 10);
  const uav = spawnEntity(state, "uav", owner, origin);
  return { state, uav, origin };
}

describe("UAV movement orders (#838)", () => {
  it.each([0, 1] as const)(
    "completes the queued waypoint before loitering for player %i",
    (owner) => {
      const { state, uav } = fixture(owner);
      const first = tileCenter(33, 10);
      const last = tileCenter(43, 10);
      for (const [destination, queued] of [
        [first, false],
        [last, true],
      ] as const)
        expect(
          submitCommand(state, {
            type: "move",
            playerId: owner,
            tick: state.tick,
            entityIds: [uav.id],
            destination,
            queued,
          }),
        ).toEqual({ ok: true });
      step(state);
      expect(uav.waypoints).toEqual([{ type: "move", destination: last }]);
      let visitedFirst = false;
      for (let tick = 0; tick < 300 && uav.order.type !== "idle"; tick++) {
        step(state);
        visitedFirst ||= distance(uav, first) < 160;
      }
      expect(visitedFirst).toBe(true);
      expect(distance(uav, last)).toBeLessThan(160);
      expect(uav.order.type).toBe("idle");
      expect(uav.waypoints).toEqual([]);
      expect(uav.uav!.loiter).toEqual(last);
      expect(uav.uav!.munitions).toBe(15);
    },
  );

  it.each([0, 1] as const)(
    "returns to the patrol origin and keeps patrolling for player %i",
    (owner) => {
      const { state, uav, origin } = fixture(owner);
      const destination = tileCenter(38, 10);
      expect(
        submitCommand(state, {
          type: "patrol",
          playerId: owner,
          tick: state.tick,
          entityIds: [uav.id],
          destination,
        }),
      ).toEqual({ ok: true });
      let visitedFarEnd = false;
      let returned = false;
      for (let tick = 0; tick < 400 && !returned; tick++) {
        step(state);
        visitedFarEnd ||= distance(uav, destination) < 500;
        returned = visitedFarEnd && distance(uav, origin) < 500;
      }
      expect(visitedFarEnd).toBe(true);
      expect(returned).toBe(true);
      expect(uav.order.type).toBe("patrol");
      expect(uav.uav!.munitions).toBe(15);
    },
  );
});
