import { TICKS_PER_SECOND } from "@bac/shared";
import { DEFINITIONS, UNIT_KINDS } from "@bac/content";
import { escapeHtml } from "./dom";

/**
 * Production as a grid of tiles: portrait, name, cost and build time. A
 * unit's description and the reason it cannot be produced are shown in one
 * detail line under the grid (production-detail.ts), not on every tile.
 */
export function productionButtons(): string {
  const tiles = UNIT_KINDS.map((kind) => {
    const definition = DEFINITIONS[kind];
    return `<button class="production-button" id="produce-${kind}">
      <span class="unit-symbol" aria-hidden="true"><canvas id="produce-portrait-${kind}"></canvas></span>
      <strong>${escapeHtml(definition.name)}</strong>
      <span class="unit-meta"><span class="unit-cost">◆ ${definition.cost}</span><span class="unit-time">${definition.buildTicks / TICKS_PER_SECOND} sec</span></span>
      <small id="unavailable-${kind}" class="production-reason" hidden></small></button>`;
  }).join("");
  return `<div id="production-grid" class="production-grid">${tiles}</div>
    <p id="production-detail" class="production-detail"></p>`;
}
