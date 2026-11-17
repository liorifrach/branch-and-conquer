import type { GameState } from "@bac/shared";
import { TICKS_PER_SECOND } from "@bac/shared";

/** Match clock as mm:ss, the convention of the HUD header (minutes are not capped). */
export const formatMatchTime = (tick: number) => {
  const seconds = Math.floor(tick / TICKS_PER_SECOND);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

export interface SummaryRow {
  key: "gathered" | "produced" | "lost";
  label: string;
  /** Blue, the human player (`players[0]`). */
  you: number;
  /** Red, the computer opponent (`players[1]`). */
  red: number;
}

export interface MatchSummary {
  tick: number;
  time: string;
  rows: SummaryRow[];
}

/**
 * Row order and labels of the result-screen comparison. The `lost` counter
 * counts every destroyed entity of a player (units, buildings and the
 * headquarters), hence "Units and buildings lost".
 */
export const SUMMARY_ROWS: readonly Pick<SummaryRow, "key" | "label">[] = [
  { key: "gathered", label: "Credits gathered" },
  { key: "produced", label: "Units produced" },
  { key: "lost", label: "Units and buildings lost" },
];

/** Read-only You vs Red comparison of the final player counters. */
export function matchSummary(state: GameState): MatchSummary {
  const [you, red] = state.players;
  return {
    tick: state.tick,
    time: formatMatchTime(state.tick),
    rows: SUMMARY_ROWS.map(({ key, label }) => ({
      key,
      label,
      you: you[key],
      red: red[key],
    })),
  };
}
