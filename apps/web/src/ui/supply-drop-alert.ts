import { TICKS_PER_SECOND, type GameState } from "@bac/shared";
import { SUPPLY_DROP } from "@bac/content";
import { supplyDropPhase } from "@bac/simulation";
import { supplyDropOutcomes } from "../game/supply-drop-outcome";

const HOLD_SECONDS = SUPPLY_DROP.captureTicks / TICKS_PER_SECOND;

const clock = (ticks: number): string => {
  const seconds = Math.ceil(ticks / TICKS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * The supply status line above the minimap. It owns its `role="status"`
 * element. Screen readers hear each phase change once; the countdown is
 * hidden from them so it does not repeat every second.
 */
export class SupplyDropAlert {
  private readonly element: HTMLElement;
  private readonly countdown: HTMLElement;
  private phase = "";

  constructor() {
    this.element = document.createElement("span");
    this.element.id = "supply-alert";
    this.element.setAttribute("role", "status");
    this.element.setAttribute("aria-atomic", "true");
    this.countdown = document.createElement("span");
    this.countdown.setAttribute("aria-hidden", "true");
    const panel = document.querySelector(".minimap-panel");
    panel?.insertBefore(this.element, panel.firstChild);
  }

  update(state: Readonly<GameState>): void {
    // The result screen and the final battlefield show no crate status,
    // even when a crate was still out when the match ended.
    if (state.outcome !== "playing") {
      this.show("", "");
      return;
    }
    const current = supplyDropPhase(state);
    if (current.phase === "announced") {
      if (this.show("announced", "Supply drop in "))
        this.element.append(this.countdown);
      const text = clock(current.ticksRemaining);
      if (this.countdown.textContent !== text)
        this.countdown.textContent = text;
      return;
    }
    if (current.phase === "landed") {
      this.show(
        "landed",
        `Supply crate landed — hold it for ${HOLD_SECONDS} s`,
      );
      return;
    }
    const outcome = supplyDropOutcomes.active(state.tick);
    if (!outcome) this.show("", "");
    else if (outcome.kind === "expired")
      this.show("expired", "Supply crate expired");
    else if (outcome.owner === 0)
      this.show("captured", `Supply captured: +${SUPPLY_DROP.reward}`);
    else this.show("lost", "Red captured the supply crate");
  }

  /** Replaces the text only when the phase changes; returns whether it did. */
  private show(phase: string, text: string): boolean {
    if (phase === this.phase) return false;
    this.phase = phase;
    this.element.textContent = text;
    this.element.dataset.phase = phase;
    return true;
  }
}
