import { afterEach, expect, test, vi } from "vitest";
import type { BattleEvent, EntityKind } from "../../packages/shared/src";
import { sound } from "../../apps/web/src/audio";
import { playFiringSound } from "../../apps/web/src/soundscape/weapon-player";
import { playObservedEventSound } from "../../apps/web/src/soundscape/event-sound";

vi.mock("../../apps/web/src/audio", () => ({ sound: vi.fn() }));
vi.mock("../../apps/web/src/soundscape/weapon-player", () => ({
  playFiringSound: vi.fn(),
}));
afterEach(() => vi.clearAllMocks());

const known = new Map<number, EntityKind>([
  [42, "iron-dome"],
  [0, "tank"],
]);
const event = (type: BattleEvent["type"]): BattleEvent => ({
  type,
  tick: 10,
  entityId: 42,
  owner: 0,
  from: { x: 1000, y: 1000 },
  to: { x: 2000, y: 1000 },
});

test.each(["shot", "intercept", "airstrike-intercepted"] as const)(
  "%s uses the observed firing kind, including the Iron Dome plane interception",
  (type) => {
    playObservedEventSound(event(type), known);
    expect(playFiringSound).toHaveBeenCalledExactlyOnceWith("iron-dome");
    expect(sound).not.toHaveBeenCalled();
  },
);

test("redacted interception stays neutral despite a stale cached source", () => {
  playObservedEventSound(
    { ...event("airstrike-intercepted"), entityId: 0 },
    known,
  );
  expect(playFiringSound).toHaveBeenCalledExactlyOnceWith(undefined);
});

test.each(["wreck-impact", "strike-drone-impact", "destroyed"] as const)(
  "%s preserves the destruction cue",
  (type) => {
    playObservedEventSound(event(type), known);
    expect(sound).toHaveBeenCalledExactlyOnceWith("destroyed");
    expect(playFiringSound).not.toHaveBeenCalled();
  },
);

test("underground events remain silent on the surface", () => {
  playObservedEventSound({ ...event("shot"), tunnelId: 1 }, known);
  expect(sound).not.toHaveBeenCalled();
  expect(playFiringSound).not.toHaveBeenCalled();
});

test("produced keeps the interface cue", () => {
  playObservedEventSound(event("produced"), known);
  expect(sound).toHaveBeenCalledExactlyOnceWith("produced");
});
