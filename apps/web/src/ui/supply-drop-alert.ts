import { TICKS_PER_SECOND, type GameState } from "@bac/shared";
import { SUPPLY_DROP } from "@bac/content";
import { supplyDropOutcomes } from "../game/supply-drop-outcome";
import { supplyDropDisplay } from "../game/supply-drop-display";

const TEAM_NAMES = ["Blue", "Red"] as const;
const TEAM_STATES = ["blue", "red"] as const;

const clock = (ticks: number): string => {
  const seconds = Math.ceil(ticks / TICKS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * The supply status line above the minimap. It owns its `role="status"`
 * element, whose text names the crate's state and its countdown, so the
 * state reads without colour; `data-state` is `announced`, `neutral`,
 * `contested`, `blue`, `red` or empty when there is no crate.
 *
 * Screen readers hear each state change once, including the time at that
 * moment. The countdown then refreshes every second while the region is
 * `aria-live="off"`, so it is not announced again each second but stays in
 * the text for anyone who reads the status.
 */
export class SupplyDropAlert {
  private readonly element: HTMLElement;
  /** `data-state|data-phase` of the text shown; empty status at first. */
  private key = "|";

  constructor() {
    this.element = document.createElement("span");
    this.element.id = "supply-alert";
    this.element.setAttribute("role", "status");
    this.element.setAttribute("aria-atomic", "true");
    this.element.setAttribute("aria-live", "polite");
    this.element.dataset.state = "";
    this.element.dataset.phase = "";
    const panel = document.querySelector(".minimap-panel");
    panel?.insertBefore(this.element, panel.firstChild);
  }

  update(state: Readonly<GameState>): void {
    // The result screen and the final battlefield show no crate status,
    // even when a crate was still out when the match ended.
    if (state.outcome !== "playing") {
      this.show("", "", "");
      return;
    }
    const display = supplyDropDisplay(state);
    switch (display.kind) {
      case "announced":
        this.show(
          "announced",
          "announced",
          `Supply drop in ${clock(display.ticksRemaining)}`,
        );
        return;
      case "neutral":
        this.show(
          "neutral",
          "landed",
          `Supply crate open · expires ${clock(display.ticksRemaining)}`,
        );
        return;
      case "contested":
        this.show(
          "contested",
          "landed",
          `Supply crate contested · expires ${clock(display.ticksRemaining)}`,
        );
        return;
      case "held": {
        const seconds = Math.ceil(
          (SUPPLY_DROP.captureTicks - display.progress) / TICKS_PER_SECOND,
        );
        this.show(
          TEAM_STATES[display.holder],
          "landed",
          `${TEAM_NAMES[display.holder]} holding the crate · ${seconds} s`,
        );
        return;
      }
    }
    const outcome = supplyDropOutcomes.active(state.tick);
    if (!outcome) this.show("", "", "");
    else if (outcome.kind === "expired")
      this.show("", "expired", "Supply crate expired");
    else if (outcome.owner === 0)
      this.show("", "captured", `Supply captured: +${SUPPLY_DROP.reward}`);
    else this.show("", "lost", "Red captured the supply crate");
  }

  /**
   * Writes the text when it changes. A new state or phase is announced; a
   * countdown step within the same state is written with the live region
   * off.
   */
  private show(dataState: string, phase: string, text: string): void {
    const key = `${dataState}|${phase}`;
    const changed = key !== this.key;
    if (!changed && this.element.textContent === text) return;
    this.element.setAttribute("aria-live", changed ? "polite" : "off");
    this.key = key;
    this.element.textContent = text;
    this.element.dataset.state = dataState;
    this.element.dataset.phase = phase;
  }
}
