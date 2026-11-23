import { describe, expect, it } from "vitest";
import { SkirmishOpponent, SurvivalOpponent } from "@bac/computer-ai";
import type {
  BattlefieldId,
  Difficulty,
  GameCommand,
  GameMode,
  GameState,
} from "@bac/shared";
import { createGame, hashState, step, submitCommand } from "@bac/simulation";

/** Everything a replay would store: the start, the accepted inputs, the end. */
interface Record {
  seed: number;
  battlefield: BattlefieldId;
  mode: GameMode;
  difficulty: Difficulty;
  /** Accepted commands in the order they were accepted, with their tick. */
  commands: { tick: number; command: GameCommand }[];
  endTick: number;
  outcome: GameState["outcome"];
  endHash: string;
  /** State hash before the step of every 500th tick. */
  checkpoints: Map<number, string>;
}

const EVERY = 500;
const TIMEOUT = 300_000;

/** Plays a match the way the app does and records what a replay needs. */
function record(
  seed: number,
  battlefield: BattlefieldId,
  mode: GameMode,
  difficulty: Difficulty,
  maxTicks: number,
): Record {
  const state = createGame(seed, battlefield, mode, difficulty);
  const blue = new SkirmishOpponent();
  const red = mode === "survival" ? new SurvivalOpponent() : new SkirmishOpponent();
  const commands: Record["commands"] = [];
  const checkpoints = new Map<number, string>();
  while (state.outcome === "playing" && state.tick < maxTicks) {
    if (state.tick % EVERY === 0) checkpoints.set(state.tick, hashState(state));
    // The player's side stands in for the human; red is the opponent.
    for (const command of [
      ...blue.commands(state, 0),
      ...red.commands(state, 1),
    ]) {
      if (submitCommand(state, command).ok)
        commands.push({ tick: state.tick, command: structuredClone(command) });
    }
    step(state);
  }
  return {
    seed,
    battlefield,
    mode,
    difficulty,
    commands,
    endTick: state.tick,
    outcome: state.outcome,
    endHash: hashState(state),
    checkpoints,
  };
}

/** Rebuilds the match from the record alone, with no opponent at all. */
function replay(rec: Record, untilTick = rec.endTick): GameState {
  const state = createGame(rec.seed, rec.battlefield, rec.mode, rec.difficulty);
  let next = 0;
  while (state.outcome === "playing" && state.tick < untilTick) {
    while (next < rec.commands.length && rec.commands[next]!.tick === state.tick)
      submitCommand(state, structuredClone(rec.commands[next++]!.command));
    step(state);
  }
  return state;
}

const CASES: [string, number, BattlefieldId, GameMode, Difficulty, number][] = [
  ["Verdant Divide", 2026, "verdant-divide", "skirmish", "normal", 9000],
  ["Copper Spring (hard)", 7, "copper-spring", "skirmish", "hard", 9000],
  ["Survival", 11, "verdant-divide", "survival", "normal", 6000],
];

describe("a recorded match replays from the record alone", () => {
  for (const [name, seed, battlefield, mode, difficulty, max] of CASES) {
    describe(name, () => {
      const rec = record(seed, battlefield, mode, difficulty, max);

      it("recorded something worth replaying", () => {
        expect(rec.commands.length).toBeGreaterThan(50);
        expect(rec.endTick).toBeGreaterThan(3000);
        console.log(
          `${name}: ${rec.commands.length} commands, ${rec.endTick} ticks, ` +
            `outcome ${rec.outcome}, ${
              JSON.stringify(rec.commands).length
            } bytes as JSON`,
        );
      });

      it("ends on the same tick, outcome and hash", () => {
        const end = replay(rec);
        expect(end.tick).toBe(rec.endTick);
        expect(end.outcome).toBe(rec.outcome);
        expect(hashState(end)).toBe(rec.endHash);
      }, TIMEOUT);

      it("seeking to a tick equals playing to it", () => {
        const ticks = [...rec.checkpoints.keys()].filter(
          (t) => t > 0 && t <= rec.endTick,
        );
        for (const tick of [ticks[0]!, ticks[Math.floor(ticks.length / 2)]!])
          expect(hashState(replay(rec, tick))).toBe(rec.checkpoints.get(tick));
      }, TIMEOUT);

      it("control: an edited or truncated record does not reproduce the end", () => {
        const edited = structuredClone(rec);
        edited.commands.splice(Math.floor(edited.commands.length / 2), 1);
        expect(hashState(replay(edited))).not.toBe(rec.endHash);
        const truncated = structuredClone(rec);
        truncated.commands.length = Math.floor(truncated.commands.length * 0.6);
        expect(hashState(replay(truncated))).not.toBe(rec.endHash);
      }, TIMEOUT);
    });
  }
});
