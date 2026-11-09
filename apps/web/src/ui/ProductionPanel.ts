import type { GameState, Entity } from "@bac/shared";
import { DEFINITIONS, POPULATION_LIMIT, QUEUE_LIMIT } from "@bac/content";
import { view } from "../game/session";
import { $ } from "./dom";
export class ProductionPanel {
  update(state: GameState, hq: Entity | undefined, units: Entity[]): void {
    const pending = state.commands.filter(
      (c) => c.playerId === 0 && c.type === "produce",
    );
    const reserved = pending.reduce(
      (sum, c) => sum + (c.type === "produce" ? DEFINITIONS[c.kind].cost : 0),
      0,
    );
    for (const kind of ["soldier", "harvester"] as const) {
      const disabled =
        !view.started ||
        view.paused ||
        state.outcome !== "playing" ||
        !hq ||
        hq.queue.length + pending.length >= QUEUE_LIMIT ||
        state.players[0].credits - reserved < DEFINITIONS[kind].cost ||
        units.length + (hq?.queue.length ?? 0) + pending.length >=
          POPULATION_LIMIT;
      $<HTMLButtonElement>(`produce-${kind}`).disabled = disabled;
      $(`produce-${kind}`).title = disabled
        ? "Requires credits, unit capacity, and an available production slot."
        : `Produce ${DEFINITIONS[kind].name}`;
    }
    $("queue-count").textContent = `${hq?.queue.length ?? 0} / ${QUEUE_LIMIT}`;
    $("queue").innerHTML = hq?.queue.length
      ? hq.queue
          .map(
            (p, i) =>
              `<div class="queue-item"><span>${String(i + 1).padStart(2, "0")}</span><strong>${DEFINITIONS[p.kind].name}</strong><small>${i === 0 ? `${Math.ceil(p.remaining / 20)}s` : "Queued"}</small><div style="width:${(1 - p.remaining / p.total) * 100}%"></div></div>`,
          )
          .join("")
      : '<p class="empty-queue">Queue a unit to reinforce your base.</p>';
    $("cancel-production").hidden = !hq?.queue.length;
    $<HTMLButtonElement>("cancel-production").disabled = view.paused;
  }
}
