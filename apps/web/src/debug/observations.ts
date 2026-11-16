import type { BattleScene } from "../game/BattleScene";
import type { StepResult } from "../game/MatchLoop";
import { view } from "../game/session";
import { $ } from "../ui/dom";
declare global {
  interface Window {
    __BAC__?: {
      snapshot: () => { state: typeof view.state; selected: number[] };
      screenPoint: (id: number) => { x: number; y: number } | null;
      /** Whether the current camera transform has completed a rendered frame. */
      viewDrawn: () => boolean;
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
  // worldView alone can still describe the previous frame after native input
  // changes scroll/zoom. Observe completion; never force a camera preRender.
  const transform = () => {
    const c = battle.cameras.main;
    return [
      c.scrollX,
      c.scrollY,
      c.zoomX,
      c.zoomY,
      c.rotation,
      c.x,
      c.y,
      c.width,
      c.height,
      c.originX,
      c.originY,
      c.worldView.x,
      c.worldView.y,
      c.worldView.width,
      c.worldView.height,
    ];
  };
  let drawn: number[] | null = null;
  const recordDraw = () => {
    drawn = transform();
  };
  battle.game.events.on("postrender", recordDraw);
  battle.events.once("shutdown", () =>
    battle.game.events.off("postrender", recordDraw),
  );
  window.__BAC__ = {
    viewDrawn: () => {
      const current = transform();
      return drawn !== null && current.every((value, i) => value === drawn![i]);
    },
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
