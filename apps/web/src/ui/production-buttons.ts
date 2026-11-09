import { TICKS_PER_SECOND } from "@bac/shared";
import { DEFINITIONS, UNIT_KINDS } from "@bac/content";
import { PRESENTATION } from "../art/presentation";
import { escapeHtml } from "./dom";

export function productionButtons(): string {
  return UNIT_KINDS.map((kind) => {
    const definition = DEFINITIONS[kind];
    return `<button class="production-button" id="produce-${kind}">
      <span class="unit-symbol" aria-hidden="true">${PRESENTATION[kind].symbol}</span>
      <span><strong>${escapeHtml(definition.name)}</strong><small>${escapeHtml(definition.description)} · ${definition.buildTicks / TICKS_PER_SECOND} sec</small><small id="unavailable-${kind}" class="production-reason" hidden></small></span>
      <span class="unit-cost">◆ ${definition.cost}</span></button>`;
  }).join("");
}
