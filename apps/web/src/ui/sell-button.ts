import type { Entity } from "@bac/shared";
import { BUILD_RADIUS_TILES, SELL_REFUND_RATIO } from "@bac/content";
import { sellSummary } from "@bac/simulation";
import { issue, view } from "../game/session";
import { $ } from "./dom";

/** Sells the sellable part of the selection; the second line warns about lost cargo. */
export function sellButton(): string {
  return `<button id="sell" hidden><span id="sell-label"></span><span id="sell-cargo" hidden></span></button>`;
}

export function bindSellButton(): void {
  $("sell").addEventListener("click", () => {
    // Recomputed from the live state, so only what is sellable now is sent.
    const summary = sellSummary(view.state, 0, view.selected);
    if (!summary.ids.length) {
      view.message = summary.reason ?? "Nothing to sell.";
      return;
    }
    if (issue({ type: "sell", entityIds: summary.ids }))
      view.message = `Sold ${summary.ids.length} for ◆${summary.refund}`;
  });
}

export function updateSellButton(selected: Entity[]): void {
  const button = $<HTMLButtonElement>("sell");
  // Construction sites alone offer Cancel construction instead.
  button.hidden = !selected.some(
    (e) => e.owner === 0 && e.kind !== "headquarters" && e.construction === 0,
  );
  if (button.hidden) return;
  const summary = sellSummary(
    view.state,
    0,
    selected.map((e) => e.id),
  );
  const active =
    view.started && !view.paused && view.state.outcome === "playing";
  button.disabled = !active || !summary.ids.length;
  $("sell-label").textContent =
    `Sell ${summary.ids.length} · +◆ ${summary.refund}`;
  const cargo = $("sell-cargo");
  cargo.hidden = summary.cargoLost <= 0;
  cargo.textContent = `${summary.cargoLost} crystals lost`;
  button.title = !summary.ids.length
    ? (summary.reason ?? "Nothing to sell.")
    : view.paused
      ? "Resume the match to sell."
      : `Return ${SELL_REFUND_RATIO * 100}% of the price, scaled by remaining health and shield. Only units and buildings within ${BUILD_RADIUS_TILES} tiles of your headquarters can be sold.`;
  button.setAttribute("aria-description", button.title);
}
