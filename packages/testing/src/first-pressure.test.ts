import { describe, expect, it } from "vitest";
import {
  DIFFICULTY_PROFILES,
  FIRST_PRESSURE,
  FIRST_PRESSURE_OFFSETS,
  FIRST_WAVE_TICK,
  firstPressureOffset,
  firstPressureTick,
  SkirmishOpponent,
} from "@bac/computer-ai";
import { DEFAULT_BATTLEFIELD } from "@bac/content";
import type { Difficulty, GameCommand, GameState, PlayerId } from "@bac/shared";
import {
  createGame,
  hashState,
  restore,
  serialize,
  step,
  submitCommand,
} from "@bac/simulation";

const SEEDS = [1, 2, 3, 7, 11, 42, 77, 2026] as const;

const fresh = (seed: number, difficulty: Difficulty): GameState =>
  createGame(seed, DEFAULT_BATTLEFIELD, "skirmish", difficulty);

const baseTick = (difficulty: Difficulty): number =>
  difficulty === "normal"
    ? FIRST_PRESSURE
    : DIFFICULTY_PROFILES.hard.firstAttackTick;

interface Run {
  commands: GameCommand[];
  state: GameState;
}

/** Runs one opponent from `state` to `untilTick`, checking every order it sends. */
function runFrom(state: GameState, untilTick: number, owner: PlayerId): Run {
  const ai = new SkirmishOpponent();
  const commands: GameCommand[] = [];
  for (; state.tick < untilTick && state.outcome === "playing";) {
    for (const command of ai.commands(state, owner)) {
      const result = submitCommand(state, command);
      expect(result.ok).toBe(true);
      commands.push(command);
    }
    step(state);
  }
  return { commands, state };
}

describe("seeded first pressure (issue #344)", () => {
  it("chooses only fixed variants, with the other owner's mirrored offset", () => {
    // 31337 supplies the third owner-0 variant that the fixed ordering seeds
    // do not reach; 0 and 0xffffffff cover the hash boundaries.
    for (const seed of [...SEEDS, 31337, 0, 0xffffffff]) {
      const blue = firstPressureOffset(seed, 0);
      const red = firstPressureOffset(seed, 1);
      expect(FIRST_PRESSURE_OFFSETS).toContain(blue);
      expect(FIRST_PRESSURE_OFFSETS).toContain(red);
      // The pair is a reflection: no owner gets an independent extra draw.
      // Sum, rather than `-blue`, so the centre variant's +0 matches 0.
      expect(red + blue).toBe(0);
    }
    const variants = new Set(
      [...SEEDS, 31337].map((seed) => firstPressureOffset(seed, 0)),
    );
    expect([...variants].sort((a, b) => a - b)).toEqual([
      ...FIRST_PRESSURE_OFFSETS,
    ]);
  });

  it("gives the mirrored tick when the owner role is swapped", () => {
    for (const seed of SEEDS) {
      for (const difficulty of ["normal", "hard"] as const) {
        const state = fresh(seed, difficulty);
        const base = baseTick(difficulty);
        const blue = firstPressureTick(state, 0, base);
        const red = firstPressureTick(state, 1, base);
        expect(blue + red).toBe(base * 2);
        expect(Math.max(blue, red) - base).toBe(
          Math.abs(firstPressureOffset(seed, 0)),
        );
      }
    }
  });

  it.each(
    SEEDS.flatMap((seed) =>
      ([0, 1] as const).map((owner) => ({ seed, owner })),
    ),
  )(
    "seed $seed, owner $owner: Hard's first attack precedes Normal's first base push",
    ({ seed, owner }) => {
      const state = fresh(seed, "hard");
      const hardFirst = firstPressureTick(
        state,
        owner,
        DIFFICULTY_PROFILES.hard.firstAttackTick,
      );
      // Normal's first base push is the regular FIRST_WAVE_TICK. The seeded
      // variants stay inside the 100-tick gap, so this is strict for every
      // seed and owner (issue #344).
      expect(hardFirst).toBeLessThan(FIRST_WAVE_TICK);
    },
  );

  it.each(["normal", "hard"] as const)(
    "%s: a fixed seed reproduces the whole command stream",
    (difficulty) => {
      const first = runFrom(fresh(31337, difficulty), 2200, 1);
      const second = runFrom(fresh(31337, difficulty), 2200, 1);
      expect(second.commands).toEqual(first.commands);
      expect(hashState(second.state)).toBe(hashState(first.state));
    },
  );

  it.each(["normal", "hard"] as const)(
    "%s: snapshot continuation keeps the seeded timing",
    (difficulty) => {
      const started = fresh(2026, difficulty);
      const resumedFrom = runFrom(started, 600, 1).state;
      const expected = firstPressureTick(resumedFrom, 1, baseTick(difficulty));
      expect(expected).toBe(
        firstPressureTick(started, 1, baseTick(difficulty)),
      );

      const restored = restore(serialize(resumedFrom));
      const original = runFrom(resumedFrom, 1800, 1);
      const continued = runFrom(restored, 1800, 1);
      expect(continued.commands).toEqual(original.commands);
      expect(hashState(continued.state)).toBe(hashState(original.state));
    },
  );

  it.each(["normal", "hard"] as const)(
    "%s: a small fixed seed set changes the first-pressure tick",
    (difficulty) => {
      const ticks = SEEDS.map((seed) =>
        firstPressureTick(fresh(seed, difficulty), 1, baseTick(difficulty)),
      );
      expect(new Set(ticks).size).toBeGreaterThan(1);
      // The configured ticks are the comparison; later army readiness is
      // governed by the existing unchanged opponent rules, not by this slice.
      expect(ticks).toEqual(
        SEEDS.map(
          (seed) => baseTick(difficulty) + firstPressureOffset(seed, 1),
        ),
      );
    },
  );
});
