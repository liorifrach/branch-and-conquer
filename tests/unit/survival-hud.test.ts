import { describe, expect, test } from "vitest";
import {
  SURVIVAL_WAVES,
  survivalUnitsThrough,
} from "../../packages/content/src/index";
import { createGame, step } from "../../packages/simulation/src/index";
import {
  survivalLabel,
  survivalProgress,
  survivalResult,
} from "../../apps/web/src/ui/survival";

describe("survival interface", () => {
  test("is absent in a skirmish", () => {
    const state = createGame();
    expect(survivalProgress(state)).toBeNull();
    expect(survivalResult(state)).toBeNull();
  });

  test("counts down to the next wave and then shows the final wave", () => {
    const state = createGame(2026, undefined, "survival");
    expect(survivalLabel(survivalProgress(state)!)).toBe("Wave 1/3 in 1:00");
    for (let i = 0; i < 20 * 18; i++) step(state);
    expect(survivalLabel(survivalProgress(state)!)).toBe("Wave 1/3 in 0:42");
    while (state.tick <= SURVIVAL_WAVES[0]!.tick) step(state);
    expect(survivalLabel(survivalProgress(state)!)).toBe("Wave 2/3 in 1:00");
    while (state.tick <= SURVIVAL_WAVES[2]!.tick) step(state);
    expect(survivalLabel(survivalProgress(state)!)).toBe("Wave 3/3 · final");
  });

  test("reports cleared waves from red's wave losses", () => {
    const state = createGame(2026, undefined, "survival");
    while (state.tick <= SURVIVAL_WAVES[1]!.tick) step(state);
    state.players[1].lost = survivalUnitsThrough(1);
    expect(survivalProgress(state)!.cleared).toBe(1);
    state.outcome = "red";
    expect(survivalResult(state)).toBe(
      "Waves survived: 1/3. Your headquarters was destroyed.",
    );
    state.outcome = "blue";
    expect(survivalResult(state)).toBe(
      "You survived all 3 waves. The field is yours.",
    );
  });
});
