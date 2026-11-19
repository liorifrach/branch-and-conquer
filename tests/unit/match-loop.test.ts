import { beforeEach, expect, test, vi } from "vitest";
import {
  createGame,
  hashState,
  restore,
} from "../../packages/simulation/src/index";
import { MatchLoop } from "../../apps/web/src/game/MatchLoop";
import { view } from "../../apps/web/src/game/session";
import { diagnosticReport } from "../../apps/web/src/diagnostics";

vi.mock("../../apps/web/src/build-info", () => ({
  BUILD_INFO: { version: "0.0.0", revision: "test", builtAt: "2026-01-01" },
  REPOSITORY_URL: "https://example.invalid/repo",
}));
vi.mock("../../apps/web/src/game/session", async () => {
  const { createGame } = await import("../../packages/simulation/src/index");
  return {
    view: { state: createGame(), started: false, paused: false, selected: [] },
  };
});
vi.mock("../../apps/web/src/diagnostics", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../apps/web/src/diagnostics")>();
  return { ...actual, recordCommand: vi.fn() };
});

beforeEach(() => {
  vi.stubGlobal("document", { hidden: false });
  view.state = createGame();
  view.started = false;
  view.paused = false;
});
test("start/pause/hidden gates and the frame cap preserve fixed simulation ticks", () => {
  const loop = new MatchLoop();
  loop.advance(1000);
  expect(view.state.tick).toBe(0);
  view.started = true;
  loop.advance(1000);
  expect(view.state.tick).toBe(5);
  view.paused = true;
  loop.advance(1000);
  expect(view.state.tick).toBe(5);
  view.paused = false;
  vi.stubGlobal("document", { hidden: true });
  expect(loop.advance(1000)).toBe(false);
  expect(view.state.tick).toBe(5);
  vi.stubGlobal("document", { hidden: false });
  loop.advance(50);
  expect(view.state.tick).toBe(6);
});
test("real frame advancement and synthetic stepping produce identical serialized state", () => {
  view.started = true;
  const realtime = new MatchLoop();
  for (let frame = 0; frame < 1000; frame++) realtime.advance(16);
  const expected = JSON.stringify(view.state),
    ticks = view.state.tick;
  view.state = createGame();
  view.paused = true;
  new MatchLoop().stepTicks(ticks);
  expect(JSON.stringify(view.state)).toBe(expected);
});
test.each([0, -1, 1.5, 12001, NaN, "10"])(
  "invalid advance %s leaves all state unchanged",
  (count) => {
    view.started = true;
    const before = JSON.stringify(view.state);
    expect(() => new MatchLoop().stepTicks(count as number)).toThrow(
      RangeError,
    );
    expect(JSON.stringify(view.state)).toBe(before);
  },
);
test("stepping observes start, works while paused, and stops at an actual match outcome", () => {
  const loop = new MatchLoop();
  expect(loop.stepTicks(10).advanced).toBe(0);
  view.started = true;
  view.paused = true;
  expect(loop.stepTicks(25)).toMatchObject({
    advanced: 25,
    tick: 25,
    outcome: "playing",
  });
  const end = loop.stepTicks(12000);
  expect(end.outcome).toBe("red");
  expect(end.advanced).toBeLessThan(12000);
  expect(loop.stepTicks(10)).toEqual({ ...end, advanced: 0 });
});

test("MatchLoop and diagnostic snapshots preserve Hard difficulty across restoration", () => {
  vi.stubGlobal("navigator", { userAgent: "vitest" });
  view.state = createGame(2026, "hard");
  view.started = true;
  view.paused = true;
  const loop = new MatchLoop();
  loop.stepTicks(900);

  const report = diagnosticReport(view.state);
  expect(report.difficulty).toBe("hard");
  expect(report.state.difficulty).toBe("hard");

  const restored = restore(JSON.stringify(report.state));
  expect(restored.difficulty).toBe("hard");

  // Advance original state through the existing loop.
  loop.stepTicks(1500);
  const originalHash = hashState(view.state);

  // Advance restored state through a brand-new MatchLoop with no external difficulty state.
  view.state = restored;
  new MatchLoop().stepTicks(1500);
  expect(hashState(view.state)).toBe(originalHash);
  expect(
    view.state.entities.filter((e) => e.owner === 1 && e.kind === "turret")
      .length,
  ).toBeGreaterThanOrEqual(1);
});
