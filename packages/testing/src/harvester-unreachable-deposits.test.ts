import { describe, expect, it } from "vitest";
import { HARVEST_AMOUNT, HARVEST_TICKS } from "@bac/content";
import {
  createGame,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import type { GameState, PlayerId } from "@bac/shared";

function advance(state: GameState, ticks: number) {
  for (let tick = 0; tick < ticks; tick++) step(state);
}

function collectLastLocalCrystals(
  owner: PlayerId,
  otherLocalAmount = 0,
  fieldId = owner === 0 ? 1 : 2,
) {
  const state = createGame(42, "tidal-reach", "naval");
  state.entities = state.entities.filter(
    (entity) => entity.kind === "headquarters",
  );
  const field = state.map.deposits.find((deposit) => deposit.id === fieldId)!;
  // Model depleted local supply without changing the island terrain.
  for (const deposit of state.map.deposits)
    if (deposit.x === field.x)
      deposit.amount = deposit.id === field.id ? 40 : otherLocalAmount;
  const harvester = spawnEntity(state, "harvester", owner, {
    x: field.x + (owner === 0 ? 1000 : -1000),
    y: field.y,
  });
  expect(
    submitCommand(state, {
      type: "harvest",
      playerId: owner,
      tick: state.tick,
      entityIds: [harvester.id],
      depositId: field.id,
    }),
  ).toEqual({ ok: true });
  advance(state, Math.ceil(40 / HARVEST_AMOUNT) * HARVEST_TICKS);
  expect(field.amount).toBe(0);
  expect(harvester.cargo).toBe(40);
  return { state, harvester, field };
}

describe("partial cargo when remaining deposits are unreachable (#729)", () => {
  it.each([0, 1] as const)(
    "returns player %i's last local crystals even when the other island has resources",
    (owner) => {
      const { state, harvester } = collectLastLocalCrystals(owner);
      const credits = state.players[owner].credits;

      // Controls: delivery is possible, and the existing automatic partial-load
      // return already works when there are no deposits left anywhere.
      const manualReturn = restore(serialize(state));
      const allFieldsEmpty = restore(serialize(state));
      for (const deposit of allFieldsEmpty.map.deposits) deposit.amount = 0;
      expect(
        submitCommand(manualReturn, {
          type: "return-cargo",
          playerId: owner,
          tick: manualReturn.tick,
          harvesterId: harvester.id,
        }),
      ).toEqual({ ok: true });
      for (const control of [manualReturn, allFieldsEmpty]) {
        advance(control, 2400);
        expect(control.players[owner].gathered).toBe(40);
        expect(control.players[owner].credits).toBe(credits + 40);
        expect(
          control.entities.find((entity) => entity.id === harvester.id)!.cargo,
        ).toBe(0);
      }

      // Unreachable deposits across the water must not prevent this delivery.
      advance(state, 2400);
      expect(state.players[owner].gathered).toBe(40);
      expect(state.players[owner].credits).toBe(credits + 40);
      expect(harvester.cargo).toBe(0);
    },
  );

  it.each([0, 1] as const)(
    "continues collecting at another reachable field before delivering for player %i",
    (owner) => {
      const { state, harvester, field } = collectLastLocalCrystals(owner, 9000);
      const next = state.map.deposits.find(
        (deposit) => deposit.x === field.x && deposit.id !== field.id,
      )!;
      step(state);
      expect(harvester.order.type).toBe("harvest");
      if (harvester.order.type !== "harvest")
        throw new Error("Expected harvest order");
      expect(harvester.order.depositId).toBe(next.id);
      expect(harvester.order.delivery).toBeUndefined();
      expect(harvester.cargo).toBe(40);
      expect(state.players[owner].gathered).toBe(0);
      for (
        let tick = 0;
        tick < 2000 && state.players[owner].gathered === 0;
        tick++
      )
        step(state);
      expect(state.players[owner].gathered).toBe(100);
      expect(next.amount).toBeLessThan(9000);
    },
  );

  it.each([0, 1] as const)(
    "finishes a partial-load return identically after saving mid-route for player %i",
    (owner) => {
      const { state, harvester } = collectLastLocalCrystals(
        owner,
        0,
        owner === 0 ? 3 : 4,
      );
      step(state);
      expect(harvester.order.type).toBe("harvest");
      if (harvester.order.type !== "harvest")
        throw new Error("Expected harvest order");
      expect(harvester.order.delivery).toBeDefined();
      expect(harvester.cargo).toBe(40);
      expect(state.players[owner].gathered).toBe(0);
      const resumed = restore(serialize(state));
      for (let tick = 0; tick < 600; tick++) {
        step(state);
        step(resumed);
        expect(resumed).toEqual(state);
      }
      expect(harvester.cargo).toBe(0);
      expect(state.players[owner].gathered).toBe(40);
    },
  );
});
