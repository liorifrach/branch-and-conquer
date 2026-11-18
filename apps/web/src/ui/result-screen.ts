import type { GameState } from "@bac/shared";
import { $ } from "./dom";
import { matchSummary, SUMMARY_ROWS } from "./match-summary";
import { personalBestsBlock, showPersonalBests } from "./personal-bests";

/**
 * The end-of-match card: outcome, match time, a You vs Red comparison and the
 * personal bests remembered in this browser.
 */
export function resultScreen(): string {
  const rows = SUMMARY_ROWS.map(
    ({ key, label }) =>
      `<tr><th scope="row">${label}</th><td id="result-you-${key}">0</td><td id="result-red-${key}">0</td></tr>`,
  ).join("");
  return `<div id="result-screen" class="screen-overlay" hidden><section class="start-card"><span class="eyebrow">SKIRMISH COMPLETE</span><h2 id="result-title">Victory.</h2><p id="result-description"></p><p class="result-time">Match time <strong id="result-time">00:00</strong></p><table class="result-summary"><caption>Match summary</caption><thead><tr><td></td><th scope="col">You (Blue)</th><th scope="col">Red</th></tr></thead><tbody>${rows}</tbody></table>${personalBestsBlock()}<button id="restart" class="primary-button">Play again <span>↗</span></button><button id="result-menu" class="secondary-button result-menu">Main menu</button></section></div>`;
}

/** Shows the card for a finished match; every value is rewritten on each call. */
export function showResult(state: GameState): void {
  $("result-screen").hidden = false;
  $("result-title").textContent =
    state.outcome === "blue"
      ? "Victory."
      : state.outcome === "draw"
        ? "Mutual destruction."
        : "Command lost.";
  $("result-description").textContent =
    state.outcome === "blue"
      ? "Red headquarters destroyed. The field is yours."
      : state.outcome === "draw"
        ? "Both headquarters were destroyed."
        : "Your headquarters was destroyed. Regroup and try another approach.";
  const summary = matchSummary(state);
  $("result-time").textContent = summary.time;
  for (const row of summary.rows) {
    $(`result-you-${row.key}`).textContent = row.you.toLocaleString();
    $(`result-red-${row.key}`).textContent = row.red.toLocaleString();
  }
  showPersonalBests(state);
}
