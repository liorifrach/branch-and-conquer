import { describe, expect, it } from "vitest";
import { DIFFICULTY_PROFILES, SkirmishOpponent } from "@bac/computer-ai";
import {
  createGame,
  hashState,
  restore,
  serialize,
  step,
  submitCommand,
} from "@bac/simulation";
import type {
  BattlefieldId,
  Difficulty,
  GameCommand,
  GameState,
  PlayerId,
} from "@bac/shared";

// The computer opponent's camouflage over whole matches (#600): Hard only,
// only where forest is near home, and deterministic.

/**
 * The opponent playing `owner` against an idle side for up to `ticks`,
 * every command accepted. Returns its commands and the highest stock seen.
 */
function play(
  state: GameState,
  owner: PlayerId,
  ticks: number,
  opponent = new SkirmishOpponent(),
) {
  const commands: GameCommand[] = [];
  let peak = 0;
  for (let i = 0; i < ticks && state.outcome === "playing"; i++) {
    for (const command of opponent.commands(state, owner)) {
      expect(submitCommand(state, command)).toEqual({ ok: true });
      commands.push(command);
    }
    peak = Math.max(peak, state.players[owner].camouflage);
    step(state);
  }
  return { commands, peak };
}

const match = (battlefield: BattlefieldId, difficulty: Difficulty) =>
  createGame(2026, battlefield, "skirmish", difficulty);

describe("the opponent's camouflage in a match (#600)", () => {
  it("is Hard only: on Verdant Divide Hard gathers and spends it, Normal never does", () => {
    expect(DIFFICULTY_PROFILES.hard.useCamouflage).toBe(true);
    expect(DIFFICULTY_PROFILES.normal.useCamouflage).toBe(false);
    const hard = play(match("verdant-divide", "hard"), 1, 3000);
    expect(hard.peak).toBeGreaterThan(0);
    expect(hard.commands.some((c) => c.type === "camouflage")).toBe(true);
    const normal = match("verdant-divide", "normal");
    const played = play(normal, 1, 3000);
    expect(played.peak).toBe(0);
    expect(played.commands.some((c) => c.type === "camouflage")).toBe(false);
  });

  it("never gathers on Copper Spring, which has no forest", () => {
    const played = play(match("copper-spring", "hard"), 1, 3000);
    expect(played.peak).toBe(0);
    expect(played.commands.some((c) => c.type === "camouflage")).toBe(false);
  });

  it("replays to the same state and continues identically from a snapshot", () => {
    const run = () => {
      const state = match("verdant-divide", "hard");
      play(state, 1, 2600);
      return state;
    };
    const first = run();
    expect(hashState(first)).toBe(hashState(run()));
    const resumed = restore(serialize(first));
    const original = first;
    play(original, 1, 300);
    play(resumed, 1, 300);
    expect(hashState(resumed)).toBe(hashState(original));
  });
});
