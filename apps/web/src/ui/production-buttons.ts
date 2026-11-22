import { TICKS_PER_SECOND } from "@bac/shared";
import { DEFINITIONS } from "@bac/content";
import { PRODUCTION_SHORTCUTS } from "../input/action-shortcuts";
import { $, escapeHtml } from "./dom";
import {
  groupProductionUnits,
  type ProductionGroupId,
} from "./production-groups";

const GROUP_ICONS: Record<ProductionGroupId, string> = {
  infantry: `<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor"><circle cx="10" cy="4.2" r="2.6"/><path d="M6.2 8.2c0-1.1 1.7-2 3.8-2s3.8.9 3.8 2v4.3h-1.8v5.3H8v-5.3H6.2V8.2z"/></svg>`,
  vehicles: `<svg viewBox="0 0 22 20" width="15" height="14" fill="currentColor"><path d="M7 5h6l1.5 3H20v2h-5.2l.7 1.5H19c1.1 0 2 .9 2 2v2.5c0 1.1-.9 2-2 2H3c-1.1 0-2-.9-2-2v-2.5c0-1.1.9-2 2-2h3.5L7 5zm-3.5 9.2a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6zm6.5 0a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6zm6.5 0a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6z"/></svg>`,
  support: `<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor"><path d="M15.7 12.9l-4.2-4.2c.5-1.6.1-3.4-1.2-4.7-1.4-1.4-3.6-1.7-5.3-.8l2.8 2.8-2 2-2.8-2.8c-.9 1.7-.6 3.9.8 5.3 1.3 1.3 3.1 1.7 4.7 1.2l4.2 4.2c.6.6 1.5.6 2.1 0l.9-.9c.6-.6.6-1.5 0-2.1z"/></svg>`,
  ships: `<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor"><path d="M10 2v3h3l1 4h3l-2.2 6H5.2L3 9h3l1-4h3V2zm-7 14c1.5 0 2.5-.8 3.5-.8s2 .8 3.5.8 2.5-.8 3.5-.8 2 .8 3.5.8v2c-1.5 0-2.5-.8-3.5-.8s-2 .8-3.5.8-2.5-.8-3.5-.8-2 .8-3.5.8v-2z"/></svg>`,
};

const GROUP_TAB_LABELS: Record<ProductionGroupId, string> = {
  infantry: "Infantry",
  vehicles: "Vehicles",
  support: "Support",
  ships: "Ships",
};

/**
 * Production grouped into horizontal unit category tabs (portrait, name, cost
 * and build time per tile). Only the Sentinel category starts active at the
 * headquarters; selecting another tab switches the visible unit grid in place
 * so the command panel keeps a compact, scroll-free height.
 */
export function productionButtons(): string {
  const groups = groupProductionUnits()
    .map((group) => {
      const tiles = group.kinds
        .map((kind) => {
          const definition = DEFINITIONS[kind];
          const shortcut = PRODUCTION_SHORTCUTS[kind];
          const hint = shortcut
            ? `<kbd class="unit-hotkey" title="Headquarters selected">${shortcut}</kbd>`
            : "";
          return `<button class="production-button" id="produce-${kind}">
      ${hint}<span class="unit-symbol" aria-hidden="true"><canvas id="produce-portrait-${kind}"></canvas></span>
      <strong>${escapeHtml(definition.name)}</strong>
      <span class="unit-meta"><span class="unit-cost">◆ ${definition.cost}</span><span class="unit-time">${definition.buildTicks / TICKS_PER_SECOND} sec</span></span>
      <small id="unavailable-${kind}" class="production-reason" hidden></small></button>`;
        })
        .join("");
      const expanded = group.defaultExpanded;
      const icon = GROUP_ICONS[group.id];
      const tabLabel = GROUP_TAB_LABELS[group.id];
      return `<section class="production-group" data-group="${group.id}">
        <button type="button" id="production-group-toggle-${group.id}" class="production-group-toggle" aria-expanded="${expanded}" aria-controls="production-group-body-${group.id}" aria-label="${escapeHtml(group.label)}" title="${escapeHtml(group.label)} (${group.kinds.length})">
          <span class="production-group-icon" aria-hidden="true">${icon}</span>
          <span class="production-group-label">${escapeHtml(tabLabel)}</span>
          <span class="production-group-meta"><span class="production-group-count">${group.kinds.length}</span></span>
        </button>
        <div id="production-group-body-${group.id}" class="production-group-grid"${expanded ? "" : " hidden"}>${tiles}</div>
      </section>`;
    })
    .join("");
  return `<div id="production-grid" class="production-groups">${groups}</div>
    <p id="production-detail" class="production-detail"></p>`;
}

function activateProductionTab(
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

/** Wires horizontal tab switching and arrow-key navigation on category headers. */
export function bindProductionGroups(): void {
  const container = $("production-grid");
  const toggles = [
    ...container.querySelectorAll<HTMLButtonElement>(
      ".production-group-toggle",
    ),
  ];
  for (const toggle of toggles) {
    toggle.addEventListener("click", () => {
      activateProductionTab(container, toggle);
    });
    toggle.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const visible = toggles.filter((btn) => {
        const section = btn.closest<HTMLElement>(".production-group");
        return section && !section.hidden;
      });
      const index = visible.indexOf(toggle);
      if (index < 0 || visible.length < 2) return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      const next = visible[(index + step + visible.length) % visible.length]!;
      next.focus();
      activateProductionTab(container, next);
    });
  }
}
