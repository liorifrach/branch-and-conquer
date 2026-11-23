import { test, vi } from "vitest";
import { SkirmishOpponent } from "../../packages/computer-ai/src/index";
import { createGame, step, submitCommand } from "../../packages/simulation/src/index";

vi.mock("../../apps/web/src/build-info", () => ({
  BUILD_INFO: { version: "0.0.0", revision: "test", builtAt: "2026-01-01" },
  REPOSITORY_URL: "x",
}));

test("timing", () => {
  const state = createGame(2026, "verdant-divide", "skirmish", "normal");
  const a = new SkirmishOpponent();
  const b = new SkirmishOpponent();
  const cmds: { tick: number; c: never }[] = [];
  const ts = performance.now();
  while (state.tick < 6000) {
    for (const c of [...a.commands(state, 0), ...b.commands(state, 1)])
      if (submitCommand(state, c).ok) cmds.push({ tick: state.tick, c: c as never });
    step(state);
  }
  const live = performance.now() - ts;
  const s2 = createGame(2026, "verdant-divide", "skirmish", "normal");
  let i = 0;
  const t0 = performance.now();
  while (s2.tick < 6000) {
    while (cmds[i] && cmds[i]!.tick === s2.tick) submitCommand(s2, cmds[i++]!.c);
    step(s2);
  }
  const replay = performance.now() - t0;
  console.log(`TIMING live(with AI) ${live.toFixed(0)} ms, replay only ${replay.toFixed(0)} ms for 6000 ticks = ${(replay / 6000).toFixed(2)} ms/tick`);
}, 300000);
