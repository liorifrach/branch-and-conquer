import { $ } from "./dom";
import type { ProductionGroupId } from "./production-groups";

export type CommandTabId =
  ProductionGroupId | "buildings" | "abilities" | "upgrades";

export function activateProductionTab(
  container: HTMLElement,
  activeToggle: HTMLButtonElement,
): void {
  for (const toggle of container.querySelectorAll<HTMLButtonElement>(
    ".production-group-toggle",
  )) {
    const section = toggle.closest<HTMLElement>(".production-group");
    if (section?.dataset.group === "ships" && section.hidden) continue;
    const isTarget = toggle === activeToggle;
    const bodyId = toggle.getAttribute("aria-controls");
    toggle.setAttribute("aria-expanded", String(isTarget));
    if (bodyId) $(bodyId).hidden = !isTarget;
  }
}

/** Reveal an action's tab without taking focus from battlefield input. */
export function showCommandTab(tab: CommandTabId): void {
  activateProductionTab(
    $("production-grid"),
    $<HTMLButtonElement>(`production-group-toggle-${tab}`),
  );
}
