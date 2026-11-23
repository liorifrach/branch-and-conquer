import { pieceStatsText } from "./piece-stats";
import {
  TICKS_PER_SECOND,
  type Production,
  type GameState,
  type Entity,
} from "@bac/shared";
import {
  productionDuration,
  productionHasStarted,
  productionRefund,
  validateCommand,
} from "@bac/simulation";
import { DEFINITIONS, UNIT_KINDS, QUEUE_LIMIT } from "@bac/content";
import { view } from "../game/session";
import { $ } from "./dom";
import { updateProductionDetail } from "./production-detail";
import { productionQueueStatuses } from "./production-queue-eta";
import { productionGroupOf } from "./production-groups";
function createQueueRow(id: number) {
  const element = document.createElement("div");
  element.className = "queue-item";
  element.innerHTML =
    '<span></span><strong></strong><small></small><span class="queue-order-actions"><button type="button" class="queue-up" aria-label="Move queued unit earlier">↑</button><button type="button" class="queue-down" aria-label="Move queued unit later">↓</button></span><button type="button" class="queue-cancel"></button><div aria-hidden="true"></div>';
  const [number, name, status, actions, cancel, progress] = [
    ...element.children,
  ] as [
    HTMLElement,
    HTMLElement,
    HTMLElement,
    HTMLElement,
    HTMLButtonElement,
    HTMLElement,
  ];
  const up = actions.querySelector<HTMLButtonElement>(".queue-up")!;
  const down = actions.querySelector<HTMLButtonElement>(".queue-down")!;
  up.dataset.productionId = String(id);
  down.dataset.productionId = String(id);
  cancel.dataset.productionId = String(id);
  cancel.title =
    "The refund is based on progress when the cancellation is processed.";
  return { element, number, name, status, actions, up, down, cancel, progress };
}

export class ProductionPanel {
  private readonly rows = new Map<number, ReturnType<typeof createQueueRow>>();

  /**
   * `hq` is the building that trains units now: the headquarters, or the
   * Port that is selected. A port lists only ships, the headquarters
   * everything else.
   */
  update(state: GameState, hq: Entity | undefined): void {
    const atPort = hq?.kind === "port";
    for (const section of document.querySelectorAll<HTMLElement>(
      ".production-group",
    ))
      section.hidden = (section.dataset.group === "ships") !== atPort;
    $("production-title").textContent = atPort
      ? "Port production"
      : "Base production";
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
      const duration = productionDuration(state, hq, kind) / TICKS_PER_SECOND;
      button.querySelector<HTMLElement>(".unit-time")!.textContent =
        `${duration} sec`;
      const description = DEFINITIONS[kind].description;
      const stats = pieceStatsText(kind);
      const timing = `${duration} sec training`;
      button.title =
        reason || `Produce ${DEFINITIONS[kind].name} · ${timing} · ${stats}`;
      button.setAttribute(
        "aria-description",
        reason
          ? `${description}. ${reason}`
          : `${description}. ${timing}. ${stats}`,
      );
      // The detail line speaks only for the tiles shown: ships at a port,
      // everything else at the headquarters (#347).
      if ((productionGroupOf(kind) === "ships") === atPort)
        reasons[kind] = reason;
      const feedback = $(`unavailable-${kind}`);
      feedback.textContent = reason;
      feedback.hidden = !reason;
    }
    updateProductionDetail(reasons);
    $("queue-count").textContent = `${hq?.queue.length ?? 0} / ${QUEUE_LIMIT}`;
    this.updateQueue(
      (hq?.queue ?? []).map((item) => {
        if (productionHasStarted(item)) return item;
        const total = productionDuration(state, hq, item.kind, item.total);
        return { ...item, total, remaining: total };
      }),
      view.paused || !view.started || state.outcome !== "playing",
      !atPort,
    );
  }

  private updateQueue(
    items: Production[],
    disabled: boolean,
    canReorder: boolean,
  ): void {
    const queue = $("queue");
    const ids = new Set(items.map((item) => item.id));
    for (const [id, row] of this.rows) {
      if (!ids.has(id)) {
        row.element.remove();
        this.rows.delete(id);
      }
    }
    if (!items.length) {
      if (!queue.firstElementChild)
        queue.innerHTML =
          '<p class="empty-queue">Queue a unit to reinforce your base.</p>';
      return;
    }
    queue.querySelector(".empty-queue")?.remove();
    const statuses = productionQueueStatuses(items);
    items.forEach((item, index) => {
      let row = this.rows.get(item.id);
      if (!row) {
        row = createQueueRow(item.id);
        this.rows.set(item.id, row);
      }
      // Preserve queue order without moving unchanged DOM rows every frame.
      if (queue.children[index] !== row.element)
        queue.insertBefore(row.element, queue.children[index] ?? null);
      const name = DEFINITIONS[item.kind].name;
      const refund = productionRefund(item);
      row.number.textContent = String(index + 1).padStart(2, "0");
      row.name.textContent = name;
      row.status.textContent = statuses[index]!;
      row.cancel.textContent = `Cancel · Refund ${refund}`;
      row.cancel.setAttribute(
        "aria-label",
        `Cancel ${name} · Refund ${refund} credits`,
      );
      row.actions.hidden = !canReorder;
      const earlier = canReorder && index > 1 ? items[index - 1] : undefined;
      const later = canReorder && index >= 1 ? items[index + 1] : undefined;
      row.up.disabled = disabled || !earlier;
      row.down.disabled = disabled || !later;
      row.up.dataset.adjacentId = earlier ? String(earlier.id) : "";
      row.down.dataset.adjacentId = later ? String(later.id) : "";
      row.up.setAttribute("aria-label", `Move ${name} earlier in queue`);
      row.down.setAttribute("aria-label", `Move ${name} later in queue`);
      row.cancel.disabled = disabled;
      row.progress.style.width = `${(1 - item.remaining / item.total) * 100}%`;
    });
  }
}
