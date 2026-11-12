import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, headquarters, step, submitCommand } from "@bac/simulation";
import { sound } from "../../../apps/web/src/audio";
import { view } from "../../../apps/web/src/game/session";
import { EffectsRenderer } from "../../../apps/web/src/rendering/EffectsRenderer";

vi.mock("../../../apps/web/src/audio", () => ({ sound: vi.fn() }));
vi.mock("../../../apps/web/src/game/session", () => ({
  view: { started: true, paused: false },
}));

// Production and delivery events have no drawing operations.
const graphics = {} as Parameters<EffectsRenderer["render"]>[1];

function produceSentinels() {
  const state = createGame();
  for (const playerId of [0, 1] as const) {
    const hq = headquarters(state, playerId)!;
    expect(
      submitCommand(state, {
        type: "produce",
        kind: "soldier",
        playerId,
        headquartersId: hq.id,
        tick: state.tick,
      }).ok,
    ).toBe(true);
  }
  while (!state.players[0].produced && state.tick < 1000) step(state);
  expect(state.players[1].produced).toBe(1);
  return state;
}

describe("match event audio", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    vi.mocked(sound).mockClear();
    view.paused = false;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("plays simultaneous completions once even when several ticks precede the frame", () => {
    const effects = new EffectsRenderer();
    const state = produceSentinels();
    step(state);
    step(state);
    effects.render(state, graphics);
    effects.render(state, graphics);
    step(state);
    effects.render(state, graphics);
    expect(vi.mocked(sound).mock.calls).toEqual([["produced"], ["produced"]]);
  });

  it("discards paused cues and plays fresh events after restarting", () => {
    const effects = new EffectsRenderer();
    const state = produceSentinels();
    view.paused = true;
    effects.render(state, graphics);
    view.paused = false;
    effects.render(state, graphics);
    expect(sound).not.toHaveBeenCalled();

    effects.reset();
    effects.render(produceSentinels(), graphics);
    expect(vi.mocked(sound).mock.calls).toEqual([["produced"], ["produced"]]);
  });
});
