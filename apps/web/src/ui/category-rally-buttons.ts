import { RALLY_CATEGORIES } from "@bac/content";
import type { Entity, RallyCategory } from "@bac/shared";
import {
  RALLY_LABELS,
  clearCategoryRally,
  targetingCategoryRally,
  toggleCategoryRally,
} from "../input/category-rally";
import { view } from "../game/session";
import { $ } from "./dom";

/**
 * The headquarters' per-category rally buttons (#544): one to aim each
 * category's point and one to clear it.
 */
export function categoryRallyButtons(): string {
  return RALLY_CATEGORIES.map(
    (category) =>
      `<button id="rally-${category}" class="production-button" type="button" aria-pressed="false" hidden><strong>${RALLY_LABELS[category]} rally</strong><span class="unit-meta"><span id="rally-${category}-state" class="unit-time"></span></span></button>` +
      `<button id="clear-rally-${category}" class="production-button" type="button" hidden><strong>Clear ${RALLY_LABELS[category].toLowerCase()} rally</strong></button>`,
  ).join("");
}

export function bindCategoryRallyButtons(): void {
  for (const category of RALLY_CATEGORIES) {
    $(`rally-${category}`).addEventListener("click", () =>
      toggleCategoryRally(category),
    );
    $(`clear-rally-${category}`).addEventListener("click", () =>
      clearCategoryRally(category),
    );
  }
}

const DESCRIPTIONS: Record<RallyCategory, string> = {
  infantry: "Sentinels and other foot soldiers",
  vehicles: "Tanks, Artillery and Flak Trucks",
};

export function updateCategoryRallyButtons(selected: readonly Entity[]): void {
  const hq = selected[0];
  const shown =
    selected.length === 1 && hq?.kind === "headquarters" && hq.owner === 0;
  const aiming = targetingCategoryRally();
  const playing =
    view.started && !view.paused && view.state.outcome === "playing";
  for (const category of RALLY_CATEGORIES) {
    const button = $<HTMLButtonElement>(`rally-${category}`);
    const clear = $<HTMLButtonElement>(`clear-rally-${category}`);
    button.hidden = clear.hidden = !shown;
    if (!shown) continue;
    const set = !!hq.rallyOverrides?.[category];
    const active = aiming === category;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("active", active);
    button.disabled = !playing && !active;
    const state = set ? "Own point" : "Default";
    const label = $(`rally-${category}-state`);
    if (label.textContent !== state) label.textContent = state;
    button.title = `${DESCRIPTIONS[category]} gather here. ${
      set
        ? "Click to move the point."
        : "They use the default rally until you set one."
    }`;
    clear.disabled = !set || !playing;
    clear.title = set
      ? `${DESCRIPTIONS[category]} go to the default rally again.`
      : "No point is set.";
  }
}
