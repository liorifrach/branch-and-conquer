import type { GameState, Entity } from "@bac/shared";
import { TICKS_PER_SECOND } from "@bac/shared";
import { DEFINITIONS, POPULATION_LIMIT } from "@bac/content";
import { view } from "../game/session";
import { $ } from "./dom";
const formatTime = (tick: number) => {
  const seconds = Math.floor(tick / TICKS_PER_SECOND);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};
export class MatchPanel {
  update(state: GameState, units: Entity[]): void {
    $("credits").textContent = state.players[0].credits.toLocaleString();
    $("match-time").textContent = formatTime(state.tick);
    $("population").textContent = `${units.length} / ${POPULATION_LIMIT}`;
    $("army-count").textContent = String(
      units.filter((e) => DEFINITIONS[e.kind].damage > 0).length,
    ).padStart(2, "0");

    $("paused-banner").hidden =
      !view.paused || !view.started || state.outcome !== "playing";
    $("pause").innerHTML =
      `${view.paused ? "Resume" : "Pause"} <kbd>SPACE</kbd>`;
    $("message").textContent = view.attackMode
      ? "Attack move: click a destination on the battlefield."
      : view.message;
    if (state.outcome !== "playing") {
      const resultScreen = $("result-screen");
      resultScreen.hidden = false;
      resultScreen.dataset.outcome =
        state.outcome === "blue"
          ? "victory"
          : state.outcome === "draw"
            ? "draw"
            : "defeat";
      $("result-kicker").textContent =
        state.outcome === "blue"
          ? "MISSION ACCOMPLISHED"
          : state.outcome === "draw"
            ? "MUTUAL DESTRUCTION"
            : "COMMAND LOST";
      $("result-title").textContent =
        state.outcome === "blue"
          ? "VICTORY"
          : state.outcome === "draw"
            ? "DRAW"
            : "DEFEAT";
      $("result-description").textContent =
        state.outcome === "blue"
          ? "Red headquarters destroyed. The field is yours."
          : state.outcome === "draw"
            ? "Both headquarters were destroyed."
            : "Your headquarters was destroyed. Regroup and try another approach.";
      $("result-gathered").textContent =
        state.players[0].gathered.toLocaleString();
      $("result-produced").textContent = String(state.players[0].produced);
    }
  }
}
