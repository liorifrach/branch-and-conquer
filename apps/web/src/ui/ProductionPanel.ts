import { TICKS_PER_SECOND, type GameState, type Entity } from "@bac/shared";
import { productionRefund, validateCommand } from "@bac/simulation";
import { DEFINITIONS, UNIT_KINDS, QUEUE_LIMIT } from "@bac/content";
import { view } from "../game/session";
import { $, escapeHtml } from "./dom";
import { updateProductionDetail } from "./production-detail";
export class ProductionPanel {
  update(state: GameState, hq: Entity | undefined): void {
    const reasons: Record<string, string> = {};
    for (const kind of UNIT_KINDS) {
      const validation = validateCommand(state, {
        type: "produce",
        playerId: 0,
        tick: state.tick,
        headquartersId: hq?.id,
        kind,
      });
      const reason = !view.started
        ? "Start the match to produce units."
        : view.paused
          ? "Resume the match to produce units."
          : validation.ok
            ? ""
            : validation.reason;
      const button = $<HTMLButtonElement>(`produce-${kind}`);
      button.disabled = !!reason;
      button.title = reason || `Produce ${DEFINITIONS[kind].name}`;
      // The tile shows no description, so assistive technology gets it here.
      const description = DEFINITIONS[kind].description;
      button.setAttribute(
        "aria-description",
        reason ? `${description}. ${reason}` : description,
      );
      reasons[kind] = reason;
      const feedback = $(`unavailable-${kind}`);
      feedback.textContent = reason;
      feedback.hidden = !reason;
    }
    updateProductionDetail(reasons);
    $("queue-count").textContent = `${hq?.queue.length ?? 0} / ${QUEUE_LIMIT}`;
    $("queue").innerHTML = hq?.queue.length
      ? hq.queue
          .map(
            (p, i) =>
              `<div class="queue-item"><span>${String(i + 1).padStart(2, "0")}</span><strong>${escapeHtml(DEFINITIONS[p.kind].name)}</strong><small>${i === 0 ? (p.remaining === 0 ? "Exit blocked" : `${Math.ceil(p.remaining / TICKS_PER_SECOND)}s`) : "Queued"}</small><div style="width:${(1 - p.remaining / p.total) * 100}%"></div></div>`,
          )
          .join("")
      : '<p class="empty-queue">Queue a unit to reinforce your base.</p>';
    const last = hq?.queue.at(-1);
    const cancel = $<HTMLButtonElement>("cancel-production");
    cancel.hidden = !last;
    cancel.disabled = view.paused;
    if (last)
      cancel.textContent = `Cancel ${DEFINITIONS[last.kind].name} · Refund ${productionRefund(last)} credits`;
  }
}
