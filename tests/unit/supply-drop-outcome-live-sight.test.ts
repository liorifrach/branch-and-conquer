/**
 * The scenarios of supply-drop-outcome.test.ts that differ with live sight
 * (#358), every game created with it on (`createLiveGame`); supply-drop-
 * outcome.test.ts keeps the permanent shroud's, unchanged. The ones live
 * sight does not change run there only.
 */
import { describe, expect, it } from "vitest";
import { SUPPLY_DROP, tileCenter } from "../../packages/content/src/index";
import type { SupplyDrop } from "../../packages/shared/src/index";
import {
  isExplored,
  isVisible,
  observe,
  spawnEntity,
  step,
  supplyDropSite,
} from "../../packages/simulation/src/index";
import {
  SupplyDropOutcomes,
  supplyOutcomeText,
} from "../../apps/web/src/game/supply-drop-outcome";
import { createLiveGame } from "../../packages/testing/src/explore";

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

describe("SupplyDropOutcomes, with live sight", () => {
  it("reports Red's capture when Red's held crate disappears before expiry", () => {
    const outcomes = new SupplyDropOutcomes();
    const before = crate({ holder: 1, progress: SUPPLY_DROP.captureTicks - 1 });
    outcomes.observe(before, null, LAND + 200);
    // The outcome keeps the crate's tile: under fog of war the message
    // depends on whether Blue sees it.
    expect(outcomes.active(LAND + 200)).toEqual({
      kind: "captured",
      owner: 1,
      tick: LAND + 200,
      tileX: before.tileX,
      tileY: before.tileY,
    });
  });

  it.each([
    [0, 2026, { tileX: 36, tileY: 23 }],
    [1, 2026, { tileX: 36, tileY: 23 }],
    [0, 7, { tileX: 35, tileY: 24 }],
    [1, 7, { tileX: 35, tileY: 24 }],
  ] as const)(
    "follows a real simulated capture by player %i (seed %i) and a real expiry",
    (owner, seed, centre) => {
      const state = createLiveGame(seed);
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
        tileX,
        tileY,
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

/**
 * The message for an outcome, from Blue's observation (fog of war, #103):
 * Blue's own capture names the reward; Red's capture names Red only if Blue
 * sees the crate's tile (#358), otherwise the crate was just "claimed".
 * Expected API: `supplyOutcomeText(outcome, observed)` in
 * `apps/web/src/game/supply-drop-outcome.ts`, where `observed` is
 * `observe(state, 0)`.
 */
describe("supplyOutcomeText, with live sight", () => {
  const site = supplyDropSite(7, 0);
  const captured = (owner: 0 | 1) =>
    ({ kind: "captured", owner, tick: LAND + 150, ...site }) as const;

  it("names Red only when Blue sees the crate's tile", () => {
    const state = createLiveGame(7);
    const tile = site.tileY * state.map.width + site.tileX;
    expect(isVisible(state, 0, site.tileX, site.tileY)).toBe(false);
    expect(supplyOutcomeText(captured(1), observe(state, 0))).toBe(
      "Supply crate claimed",
    );
    // Explored alone is not enough any more.
    state.explored[0][tile] = 1;
    expect(supplyOutcomeText(captured(1), observe(state, 0))).toBe(
      "Supply crate claimed",
    );
    state.visible[0][tile] = 1;
    expect(supplyOutcomeText(captured(1), observe(state, 0))).toBe(
      "Red captured the supply crate",
    );
  });

  it("reports Blue's own capture and expiry whatever Blue sees", () => {
    const state = createLiveGame(7);
    expect(supplyOutcomeText(captured(0), observe(state, 0))).toBe(
      `Supply captured: +${SUPPLY_DROP.reward}`,
    );
    expect(
      supplyOutcomeText(
        { kind: "expired", tick: EXPIRY + 1 },
        observe(state, 0),
      ),
    ).toBe("Supply crate expired");
    state.visible[0][site.tileY * state.map.width + site.tileX] = 1;
    expect(supplyOutcomeText(captured(0), observe(state, 0))).toBe(
      `Supply captured: +${SUPPLY_DROP.reward}`,
    );
  });

  it.each([
    ["never", "Supply crate claimed"],
    ["earlier, then left", "Supply crate claimed"],
    ["until the capture", "Red captured the supply crate"],
  ] as const)(
    "follows a real Red capture (Blue watched the site: %s)",
    (watched, text) => {
      const state = createLiveGame(7);
      state.entities = state.entities.filter((e) => e.kind === "headquarters");
      const outcomes = new SupplyDropOutcomes();
      while (state.tick <= LAND) {
        const before = state.supplyDrop;
        step(state);
        outcomes.observe(before, state.supplyDrop, state.tick);
      }
      const { tileX, tileY } = state.supplyDrop!;
      const red = spawnEntity(state, "soldier", 1, tileCenter(tileX, tileY));
      red.nextAttack = Number.MAX_SAFE_INTEGER;
      if (watched !== "never") {
        // A Blue Sentinel four tiles away, outside the capture ring, sees
        // the site. It leaves after one tick, or stays to the end.
        const blue = spawnEntity(state, "soldier", 0, {
          x: tileCenter(tileX, tileY).x - 4000,
          y: tileCenter(tileX, tileY).y,
        });
        blue.nextAttack = Number.MAX_SAFE_INTEGER;
        step(state);
        if (watched === "earlier, then left")
          state.entities = state.entities.filter((e) => e.id !== blue.id);
      }
      // Exploration is permanent; sight lasts only while Blue is there.
      expect(isExplored(state, 0, tileX, tileY)).toBe(watched !== "never");
      // The outcome follows the authoritative crate, so Red's capture is
      // recorded even when Blue never saw who held it.
      while (state.supplyDrop) {
        const before = state.supplyDrop;
        step(state);
        outcomes.observe(before, state.supplyDrop, state.tick);
      }
      const outcome = outcomes.active(state.tick)!;
      expect(outcome).toMatchObject({ kind: "captured", owner: 1 });
      expect(supplyOutcomeText(outcome, observe(state, 0))).toBe(text);
    },
  );
});
