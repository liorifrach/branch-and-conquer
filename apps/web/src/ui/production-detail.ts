import type { UnitKind } from "@bac/shared";
import { DEFINITIONS, isUnitKind } from "@bac/content";
import { $, escapeHtml } from "./dom";

/**
 * The detail line under the production grid: the name and description of
 * the tile under the pointer or with keyboard focus, and why it cannot be
 * produced right now, if it cannot.
 */

const IDLE = "Point at a unit for details.";
/** The tile the pointer is over, and the tile with keyboard focus. */
let pointed: UnitKind | null = null;
let focused: UnitKind | null = null;
let drawn = "";

function kindOf(target: Element | null): UnitKind | null {
  const kind = target
    ?.closest(".production-button")
    ?.id.replace("produce-", "");
  return kind && isUnitKind(kind) ? kind : null;
}

/** The tile whose details are shown: the pointer wins over focus. */
export function detailedKind(): UnitKind | null {
  return pointed ?? focused;
}

/** What the detail line says for `kind` with its current blocking `reason`. */
export function detailMarkup(kind: UnitKind | null, reason: string): string {
  if (!kind) return IDLE;
  const definition = DEFINITIONS[kind];
  return `<strong>${escapeHtml(definition.name)}</strong> ${escapeHtml(definition.description)}${reason ? `<em>${escapeHtml(reason)}</em>` : ""}`;
}

let latest: Readonly<Record<string, string>> = {};

/** Redraws the line; called with each tile's current reason ("" when free). */
export function updateProductionDetail(
  reasons: Readonly<Record<string, string>> = latest,
): void {
  latest = reasons;
  const kind = detailedKind();
  const markup = detailMarkup(kind, kind ? (reasons[kind] ?? "") : "");
  if (markup === drawn) return;
  drawn = markup;
  $("production-detail").innerHTML = markup;
}

export function bindProductionDetail(): void {
  const grid = $("production-grid");
  // A disabled button receives no pointer events of its own, so the grid
  // watches the pointer and asks which tile lies under it.
  grid.addEventListener("pointermove", (event) => {
    pointed = kindOf(document.elementFromPoint(event.clientX, event.clientY));
    updateProductionDetail();
  });
  grid.addEventListener("pointerleave", () => {
    pointed = null;
    updateProductionDetail();
  });
  grid.addEventListener("focusin", (event) => {
    focused = kindOf(event.target as Element);
    updateProductionDetail();
  });
  grid.addEventListener("focusout", () => {
    focused = null;
    updateProductionDetail();
  });
  $("production-detail").textContent = IDLE;
  drawn = IDLE;
}
