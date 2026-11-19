import { describe, expect, it } from "vitest";
import { SUPPLY_DROP, tileCenter } from "../../packages/content/src/index";
import type { SupplyDrop } from "../../packages/shared/src/index";
import {
  createGame,
  spawnEntity,
  step,
  supplyDropSite,
} from "../../packages/simulation/src/index";
import {
  OUTCOME_TICKS,
  SupplyDropOutcomes,
} from "../../apps/web/src/game/supply-drop-outcome";

/**
 * How the client learns the end of a crate (#239): the match loop calls
 * `observe` with the crate before and after every tick. These cover the two
 * outcomes the browser spec does not reach through a full capture by Blue:
 * Red's capture and expiry.
 */

const LAND = SUPPLY_DROP.firstLandTick;
const EXPIRY = LAND + SUPPLY_DROP.lifetimeTicks;

const crate = (patch: Partial<SupplyDrop> = {}): SupplyDrop => ({
  ...supplyDropSite(2026, 0),
  landTick: LAND,
  holder: null,
  progress: 0,
  ...patch,
});

describe("SupplyDropOutcomes", () => {
  it("reports Red's capture when Red's held crate disappears before expiry", () => {
    const outcomes = new SupplyDropOutcomes();
    const before = crate({ holder: 1, progress: SUPPLY_DROP.captureTicks - 1 });
    outcomes.observe(before, null, LAND + 200);
    expect(outcomes.active(LAND + 200)).toEqual({
      kind: "captured",
      owner: 1,
      tick: LAND + 200,
    });
  });

  it("reports Blue's capture with Blue as the owner", () => {
    const outcomes = new SupplyDropOutcomes();
    outcomes.observe(crate({ holder: 0, progress: 99 }), null, LAND + 150);
    expect(outcomes.active(LAND + 150)).toMatchObject({
      kind: "captured",
      owner: 0,
    });
  });

  it("reports expiry when an unheld crate reaches the end of its lifetime", () => {
    const outcomes = new SupplyDropOutcomes();
    // The step processing tick EXPIRY clears the crate; the loop then
    // observes with the next tick.
    outcomes.observe(crate(), null, EXPIRY + 1);
    expect(outcomes.active(EXPIRY + 1)).toEqual({
      kind: "expired",
      tick: EXPIRY + 1,
    });
  });

  it("reports expiry, not a capture, for a crate held when it expired", () => {
    const outcomes = new SupplyDropOutcomes();
    outcomes.observe(crate({ holder: 1, progress: 40 }), null, EXPIRY + 1);
    expect(outcomes.active(EXPIRY + 1)).toMatchObject({ kind: "expired" });
  });

  it("reports nothing while the crate stays, or when there was none", () => {
    const outcomes = new SupplyDropOutcomes();
    outcomes.observe(null, null, LAND);
    outcomes.observe(crate(), crate({ holder: 1, progress: 1 }), LAND + 2);
    outcomes.observe(null, crate(), LAND - 299);
    // An unheld crate gone before its lifetime ended is no capture.
    outcomes.observe(crate(), null, LAND + 10);
    expect(outcomes.active(LAND + 10)).toBeNull();
  });

  it("shows an outcome for OUTCOME_TICKS and resets for a new match", () => {
    expect(OUTCOME_TICKS).toBe(100);
    const outcomes = new SupplyDropOutcomes();
    outcomes.observe(crate(), null, EXPIRY + 1);
    expect(outcomes.active(EXPIRY)).toBeNull();
    expect(outcomes.active(EXPIRY + OUTCOME_TICKS)).not.toBeNull();
    expect(outcomes.active(EXPIRY + 1 + OUTCOME_TICKS)).toBeNull();
    outcomes.observe(crate({ holder: 1, progress: 99 }), null, LAND + 200);
    outcomes.reset();
    expect(outcomes.active(LAND + 200)).toBeNull();
  });

  it.each([
    [0, 2026, { tileX: 20, tileY: 13 }],
    [1, 2026, { tileX: 20, tileY: 13 }],
    [0, 7, { tileX: 19, tileY: 14 }],
    [1, 7, { tileX: 19, tileY: 14 }],
  ] as const)(
    "follows a real simulated capture by player %i (seed %i) and a real expiry",
    (owner, seed, centre) => {
      const state = createGame(seed);
      state.entities = state.entities.filter((e) => e.kind === "headquarters");
      const outcomes = new SupplyDropOutcomes();
      const tick = () => {
        const before = state.supplyDrop;
        step(state);
        outcomes.observe(before, state.supplyDrop, state.tick);
      };
      while (state.tick <= LAND) tick();
      const { tileX, tileY } = state.supplyDrop!;
      // The first crate sits on the centre tile of the seed's parity.
      expect({ tileX, tileY }).toEqual(centre);
      const unit = spawnEntity(
        state,
        "soldier",
        owner,
        tileCenter(tileX, tileY),
      );
      unit.nextAttack = Number.MAX_SAFE_INTEGER;
      while (state.supplyDrop) tick();
      expect(outcomes.active(state.tick)).toEqual({
        kind: "captured",
        owner,
        tick: state.tick,
      });
      // The next crate: nobody goes there, so it expires.
      state.entities = state.entities.filter((e) => e.id !== unit.id);
      const next = LAND + SUPPLY_DROP.intervalTicks;
      while (state.tick <= next) tick();
      expect(state.supplyDrop).not.toBeNull();
      while (state.supplyDrop) tick();
      expect(state.tick).toBe(next + SUPPLY_DROP.lifetimeTicks + 1);
      expect(outcomes.active(state.tick)).toEqual({
        kind: "expired",
        tick: state.tick,
      });
    },
  );
});
