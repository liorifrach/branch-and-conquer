import type { GameState } from "@bac/shared";
import { NextStepCue, nextSteps } from "../game/next-steps";
import { view } from "../game/session";
import { settings, updateSettings } from "../settings";
import { $ } from "./dom";

/**
 * The "Next step" cue (#607) in the battlefield's upper-left overlay, between
 * the objective and the event feed. It shows one concise action at a time
 * and stays out of the way when there is nothing to suggest. Ordinary
 * skirmishes only: the tutorial has its own director, and replays, survival,
 * naval and the laboratory have different goals.
 */
export function nextStepsPanel(): string {
  return `<section id="next-steps" class="next-steps" aria-labelledby="next-steps-heading" hidden><div class="next-steps-heading"><h2 id="next-steps-heading">NEXT STEP</h2><span id="next-steps-progress" class="next-steps-progress"></span><button id="hide-next-steps" type="button" class="next-steps-hide" title="Hide next steps (turn back on in Settings)" aria-label="Hide next steps">×</button></div><p id="next-steps-cue" class="next-steps-cue" aria-live="polite"><strong id="next-steps-label"></strong> <span id="next-steps-detail"></span></p></section>`;
}

export function bindNextStepsPanel(): void {
  $("hide-next-steps").addEventListener("click", () =>
    updateSettings({ showNextSteps: false }),
  );
}

/** Whether the cue belongs in the current match at all. */
export function nextStepsApply(): boolean {
  return (
    view.started &&
    !view.practice &&
    !view.replay &&
    view.state.mode === undefined &&
    view.state.outcome === "playing"
  );
}

const cue = new NextStepCue();
let shown = "";

/** Touches the DOM only when the cue's text changes. */
export function updateNextStepsPanel(observed: Readonly<GameState>): void {
  const panel = $("next-steps");
  if (!nextStepsApply() || !settings().showNextSteps) {
    cue.reset();
    panel.hidden = true;
    shown = "";
    return;
  }
  const steps = nextSteps(observed);
  const current = cue.update(observed.tick, steps);
  panel.hidden = !current;
  if (!current) {
    shown = "";
    return;
  }
  const done = steps.filter((step) => step.done).length;
  const progress = `${done}/${steps.length} done`;
  const key = `${current.id}|${current.detail}|${progress}`;
  if (key === shown) return;
  shown = key;
  panel.dataset.step = current.id;
  $("next-steps-label").textContent = current.label;
  $("next-steps-detail").textContent = current.detail;
  $("next-steps-progress").textContent = progress;
}
