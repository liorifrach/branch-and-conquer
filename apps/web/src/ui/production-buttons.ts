import { TICKS_PER_SECOND } from "@bac/shared";
import { DEFINITIONS, UNIT_KINDS } from "@bac/content";
import { PRODUCTION_SHORTCUTS } from "../input/action-shortcuts";
import { escapeHtml } from "./dom";

export function productionButtons(): string {
  return UNIT_KINDS.map((kind) => {
    const definition = DEFINITIONS[kind];
    const shortcut = PRODUCTION_SHORTCUTS[kind];
    const hint = shortcut
      ? ` <kbd title="Headquarters selected">${shortcut}</kbd>`
      : "";
    return `<button class="production-button" id="produce-${kind}">
      <span class="unit-symbol" aria-hidden="true"><canvas id="produce-portrait-${kind}"></canvas></span>
      <span><strong>${escapeHtml(definition.name)}${hint}</strong><small>${escapeHtml(definition.description)} · ${definition.buildTicks / TICKS_PER_SECOND} sec</small><small id="unavailable-${kind}" class="production-reason" hidden></small></span>
      <span class="unit-cost">◆ ${definition.cost}</span></button>`;
  }).join("");
}
