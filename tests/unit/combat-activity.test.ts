import { expect, test } from "vitest";
import { CombatActivity } from "../../apps/web/src/soundscape/combat-activity";
import { createGame, observe } from "../../packages/simulation/src/index";

test.each([
  "shot",
  "intercept",
  "airstrike-impact",
  "strike-drone-impact",
  "drone-impact",
  "base-blast",
])(
  "observed %s raises combat intensity, including attacks without a firing event",
  (type) => {
    const activity = new CombatActivity();
    activity.update([], 0, true, 0);
    expect(activity.update([{ tick: 0, type }], 1, true, 900)).toBe(1);
  },
);

test("combat rises, retained events do not renew it, and quiet returns to the same theme", () => {
  const activity = new CombatActivity();
  expect(activity.update([], 0, true, 0)).toBe(0);
  const shot = { tick: 0, type: "shot" };
  expect(activity.update([shot], 1, true, 100)).toBeCloseTo(1 / 9);
  expect(activity.update([shot], 1, true, 1000)).toBe(1);
  expect(activity.update([shot], 2, true, 6100)).toBe(1);
  expect(activity.update([shot], 3, true, 7600)).toBeCloseTo(0.5);
  expect(activity.update([shot], 4, true, 9100)).toBe(0);
});

test("new combat extends the quiet grace period, even across a long frame", () => {
  const activity = new CombatActivity();
  activity.update([], 0, true, 0);
  activity.update([{ tick: 0, type: "intercept" }], 1, true, 900);
  activity.update([{ tick: 1, type: "airstrike-impact" }], 2, true, 5900);
  expect(activity.update([], 3, true, 11900)).toBe(1);
  expect(activity.update([], 4, true, 14900)).toBe(0);
});

test.each(["produced", "heal", "destroyed", "delivery"])(
  "%s alone does not imply a firefight",
  (type) => {
    const activity = new CombatActivity();
    activity.update([], 0, true, 0);
    expect(activity.update([{ tick: 0, type }], 1, true, 1000)).toBe(0);
  },
);

test("pause, visibility suspension, snapshot rewind and restart discard stale combat", () => {
  const activity = new CombatActivity();
  activity.update([], 10, true, 0);
  expect(activity.update([{ tick: 10, type: "shot" }], 11, true, 900)).toBe(1);
  expect(activity.update([], 11, false, 1000)).toBe(0);
  expect(activity.update([{ tick: 10, type: "shot" }], 11, true, 2000)).toBe(0);
  activity.update([{ tick: 11, type: "shot" }], 12, true, 2900);
  expect(activity.update([{ tick: 0, type: "shot" }], 1, true, 3000)).toBe(0);
  activity.reset();
  expect(activity.update([{ tick: 1, type: "shot" }], 2, true, 4000)).toBe(0);
});

test("underground events cannot raise the surface score", () => {
  const activity = new CombatActivity();
  activity.update([], 0, true, 0);
  expect(
    activity.update([{ tick: 0, type: "shot", tunnelId: 9 }], 1, true, 1000),
  ).toBe(0);
});

test("an actual observation filters a distant enemy firefight before music sees it", () => {
  const state = createGame();
  state.tick = 1;
  state.events = [
    {
      type: "shot",
      tick: 0,
      entityId: 999,
      owner: 1,
      from: { x: 55000, y: 35000 },
      to: { x: 56000, y: 35000 },
    },
  ];
  state.explored[0].fill(0);
  const activity = new CombatActivity();
  activity.update([], 0, true, 0);
  expect(activity.update(observe(state, 0).events, 1, true, 900)).toBe(0);
  expect(activity.update(state.events, 2, true, 1000)).toBe(0); // old tick cannot replay
});
