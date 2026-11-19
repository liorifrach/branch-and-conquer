import type { Entity } from "@bac/shared";
import { DRONE_MAX_STOCK, DRONE_RENEW_TICKS } from "@bac/content";
import { droneAvailability, dronesReady } from "@bac/simulation";
import { TICKS_PER_SECOND } from "@bac/shared";
import { targetingDrone } from "../input/drone";
import { view } from "../game/session";
import { $ } from "./dom";

/** Shows the Strike drone button with the stock, for the headquarters. */
export function updateDroneButton(selected: Entity[]): void {
  const button = $<HTMLButtonElement>("strike-drone");
  const first = selected[0];
  button.hidden = selected.length !== 1 || first?.kind !== "headquarters";
  const targeting = targetingDrone();
  button.setAttribute("aria-pressed", String(targeting));
  button.classList.toggle("active", targeting);
  if (button.hidden || !first) return;
  const player = view.state.players[0];
  const ready = Math.max(0, dronesReady(view.state, 0));
  const stock = `${ready} / ${DRONE_MAX_STOCK}`;
  const stockLabel = $("drone-stock");
  if (stockLabel.textContent !== stock) stockLabel.textContent = stock;
  const result = droneAvailability(view.state, 0, first.id);
  button.disabled =
    !view.started ||
    view.paused ||
    view.state.outcome !== "playing" ||
    (!targeting && !result.ok);
  const next =
    player.drones < DRONE_MAX_STOCK
      ? ` Next in ${Math.max(0, Math.ceil((player.nextDroneTick - view.state.tick) / TICKS_PER_SECOND))} s.`
      : "";
  const seconds = DRONE_RENEW_TICKS / TICKS_PER_SECOND / 60;
  button.title = result.ok
    ? `Launch at a tile: heavy damage there and around it (not headquarters). ${stock} ready; one more every ${seconds} minutes.${next}`
    : `${result.reason}${next}`;
  button.setAttribute("aria-description", button.title);
}
