import { describe, expect, it } from "vitest";
import { DEFINITIONS, tileCenter } from "@bac/content";
import {
  createGame,
  headquarters,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { advance } from "./index";

const gun = DEFINITIONS.artillery;

describe("Artillery", () => {
  it("requires 2,500 credits and charges exactly that amount when produced", () => {
    const state = createGame();
    const order = {
      type: "produce",
      kind: "artillery",
      headquartersId: headquarters(state, 0)!.id,
      playerId: 0,
      tick: state.tick,
    } as const;
    state.players[0].credits = 2499;
    expect(submitCommand(state, order).ok).toBe(false);
    state.players[0].credits = 2500;
    expect(submitCommand(state, order).ok).toBe(true);
    step(state);
    expect(state.players[0].credits).toBe(0);
    advance(state, gun.buildTicks);
    expect(state.entities.filter((e) => e.kind === "artillery")).toHaveLength(
      1,
    );
  });

  it.each([0, 1] as const)(
    "shells the opposing headquarters from forward range without moving for owner %i",
    (owner) => {
      const state = createGame();
      const target = headquarters(state, owner === 0 ? 1 : 0)!;
      state.entities = state.entities.filter((e) => e.kind === "headquarters");
      // Within 32-tile Artillery range of the target HQ (~27 tiles across mid-map).
      const position = owner === 0 ? tileCenter(38, 22) : tileCenter(33, 25);
      const artillery = spawnEntity(state, "artillery", owner, position);
      expect(
        submitCommand(state, {
          type: "attack",
          targetId: target.id,
          entityIds: [artillery.id],
          playerId: owner,
          tick: state.tick,
        }).ok,
      ).toBe(true);
      step(state);
      expect(target.health).toBe(target.maxHealth - gun.damage);
      expect(artillery).toMatchObject(position);
      advance(state, gun.cooldown - 1);
      expect(target.health).toBe(target.maxHealth - gun.damage);
      step(state);
      expect(target.health).toBe(target.maxHealth - 2 * gun.damage);
      expect(artillery).toMatchObject(position);
    },
  );
});
