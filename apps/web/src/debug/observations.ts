import type { BattleScene } from "../game/BattleScene";
import type { StepResult } from "../game/MatchLoop";
import { view } from "../game/session";
import { $ } from "../ui/dom";
declare global {
  interface Window {
    __BAC__?: {
      snapshot: () => { state: typeof view.state; selected: number[] };
      screenPoint: (id: number) => { x: number; y: number } | null;
      /**
       * Advances the match by exactly `ticks` simulation ticks through the
       * normal per-tick path (opponent commands, validation, systems). For
       * browser tests only; development builds only.
       */
      advance: (ticks: number) => StepResult;
    };
  }
}

export function installObservations(battle: BattleScene): void {
  window.__BAC__ = {
    snapshot: () =>
      structuredClone({ state: view.state, selected: view.selected }),
    advance: (ticks: number) => battle.stepTicks(ticks),
    screenPoint: (id: number) => {
      const e = view.state.entities.find((e) => e.id === id);
      if (!e || !battle?.cameras?.main) return null;
      const camera = battle.cameras.main,
        rect = $("game").getBoundingClientRect();
      return {
        x: rect.left + (e.x * 0.04 - camera.worldView.x) * camera.zoom,
        y: rect.top + (e.y * 0.04 - camera.worldView.y) * camera.zoom,
      };
    },
  };
}
