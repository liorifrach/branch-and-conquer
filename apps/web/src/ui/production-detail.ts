import type { UnitKind } from "@bac/shared";
import { DEFINITIONS, isUnitKind } from "@bac/content";
import { $, escapeHtml } from "./dom";

/**
 * The detail line under the production grid: the name and description of
 * the tile under the pointer or with keyboard focus, and why it cannot be
 * produced right now, if it cannot. With no tile pointed at or focused, it
 * lists the blocked units and why, so a reason never depends on hovering
 * (a disabled button cannot take keyboard focus).
 */

const IDLE = "Point or tab to a unit for details.";
/** The tile the pointer is over, and the tile with keyboard focus. */
let pointed: UnitKind | null = null;
let focused: UnitKind | null = null;
/** Which of the two the player used last; that one is shown. */
let lastInput: "pointer" | "focus" = "pointer";
let drawn = "";

function kindOf(target: Element | null): UnitKind | null {
  const kind = target
    ?.closest(".production-button")
    ?.id.replace("produce-", "");
  return kind && isUnitKind(kind) ? kind : null;
}

/**
 * The tile whose details are shown: whichever input the player used last,
 * so tabbing to a tile shows it even while the pointer rests on another
 * one, and moving the pointer again takes the line back.
 */
export function chooseDetail(
  pointed: UnitKind | null,
  focused: UnitKind | null,
  lastInput: "pointer" | "focus",
): UnitKind | null {
  if (lastInput === "focus" && focused) return focused;
  return pointed ?? focused;
}

export function detailedKind(): UnitKind | null {
  return chooseDetail(pointed, focused, lastInput);
}

/** The idle line: every blocked unit, grouped by reason, or a prompt. */
export function idleMarkup(reasons: Readonly<Record<string, string>>): string {
  const byReason = new Map<string, string[]>();
  for (const [kind, reason] of Object.entries(reasons))
    if (reason && isUnitKind(kind))
      byReason.set(reason, [
        ...(byReason.get(reason) ?? []),
        DEFINITIONS[kind].name,
      ]);
  if (byReason.size === 0) return IDLE;
  const all = Object.keys(reasons).length;
  return [...byReason]
    .map(([reason, names]) =>
      names.length === all
        ? `<em>${escapeHtml(reason)}</em>`
        : `<em>${escapeHtml(names.join(", "))}: ${escapeHtml(reason)}</em>`,
    )
    .join("");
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
  const markup = kind
    ? detailMarkup(kind, reasons[kind] ?? "")
    : idleMarkup(reasons);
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
    lastInput = "pointer";
    updateProductionDetail();
  });
  grid.addEventListener("pointerleave", () => {
    pointed = null;
    updateProductionDetail();
  });
  grid.addEventListener("focusin", (event) => {
    focused = kindOf(event.target as Element);
    lastInput = "focus";
    updateProductionDetail();
  });
  grid.addEventListener("focusout", () => {
    focused = null;
    updateProductionDetail();
  });
  $("production-detail").textContent = IDLE;
  drawn = IDLE;
}
