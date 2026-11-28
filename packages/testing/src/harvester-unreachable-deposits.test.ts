import { describe, expect, it } from "vitest";
import { HARVEST_AMOUNT, HARVEST_TICKS, tileCenter } from "@bac/content";
import {
  createGame,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import type { GameState } from "@bac/shared";

function advance(state: GameState, ticks: number) {
  for (let tick = 0; tick < ticks; tick++) step(state);
}

describe("partial cargo when remaining deposits are unreachable (#729)", () => {
  it.each([0, 1] as const)(
    "returns player %i's last local crystals even when the other island has resources",
    (owner) => {
      const state = createGame(42, "tidal-reach", "naval");
      state.entities = state.entities.filter(
        (entity) => entity.kind === "headquarters",
      );
      const field = state.map.deposits.find(
        (deposit) => deposit.id === (owner === 0 ? 1 : 2),
      )!;
      // Model the end of the local supply without changing the island terrain.
      for (const deposit of state.map.deposits)
        if (deposit.x === field.x)
          deposit.amount = deposit.id === field.id ? 40 : 0;
      const harvester = spawnEntity(
        state,
        "harvester",
        owner,
        tileCenter(owner === 0 ? 11 : 60, owner === 0 ? 22 : 25),
      );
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
});
