import { MINE_COST, TRENCH_COST } from "@bac/content";
import { ambushButtons } from "./ambush-panel";
import { buildingSelectionButtons } from "./build-buttons";
import { camouflageButton } from "./camouflage-button";
import { clearObstacleButton } from "./clear-obstacle-button";
import { $ } from "./dom";
import { keyShortcuts } from "./key-hint";
import {
  ATTACK_MOVE_ART,
  DEPLOY_LINE_ART,
  DIG_TRENCH_ART,
  FALL_BACK_ART,
  FILL_TRENCH_ART,
  FREEZE_ART,
  HOLD_ART,
  MINE_ART,
  orderHotkey,
  orderSymbol,
  PATROL_ART,
  STOP_ART,
} from "./order-art";
import { pontoonButton } from "./pontoon-button";
import { rearmButton } from "./rearm-button";
import { returnCargoButton } from "./return-cargo-button";
import { sellButton } from "./sell-button";
import { stormButton } from "./storm-status";
import { unitUpgradeButtons } from "./unit-upgrade-button";
import { unloadButton } from "./unload-button";

/** Opens or closes the secondary-order tray between selection and production. */
export function setMoreOrdersOpen(open: boolean): void {
  const panel = $("more-orders-panel");
  const toggle = $<HTMLButtonElement>("more-orders-toggle");
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
}

export function closeMoreOrders(): void {
  setMoreOrdersOpen(false);
}

export function bindMoreOrders(): void {
  const toggle = $<HTMLButtonElement>("more-orders-toggle");
  toggle.addEventListener("click", () => {
    setMoreOrdersOpen($("more-orders-panel").hidden);
  });
  $("more-orders-close").addEventListener("click", closeMoreOrders);
}

/** Primary combat orders in the selection card (Attack move / Patrol / Fall back). */
export function primaryOrdersMarkup(): string {
  return `<div class="primary-unit-orders"><button id="attack-move" class="production-button order-tile" type="button"${keyShortcuts("E")}>${orderHotkey("E")}${orderSymbol(ATTACK_MOVE_ART)}<strong>Attack move</strong><span class="unit-meta" aria-hidden="true"><span class="unit-time">Engage</span></span></button><button id="patrol" class="production-button order-tile" type="button" aria-pressed="false">${orderSymbol(PATROL_ART)}<strong>Patrol</strong><span class="unit-meta" aria-hidden="true"><span class="unit-time">Loop</span></span></button><button id="fall-back" class="production-button order-tile" type="button" disabled>${orderSymbol(FALL_BACK_ART)}<strong>Fall back</strong><span class="unit-meta" aria-hidden="true"><span class="unit-time">Retreat</span></span></button></div>`;
}

/** Production-style order tiles for the secondary tray under the selection card. */
export function moreOrdersMarkup(): string {
  return `<section id="more-orders-panel" class="more-orders-panel" hidden>
        <div class="more-orders-heading"><span>More orders</span><button id="more-orders-close" type="button" class="icon-button" aria-label="Close more orders">×</button></div>
        <div class="more-orders-grid">${coreOrderTiles()}${camouflageButton()}<button id="dig-trench" class="production-button order-tile" type="button" aria-pressed="false" hidden>${orderSymbol(DIG_TRENCH_ART)}<strong>Dig trench</strong><span class="unit-meta"><span class="unit-cost">◆ ${TRENCH_COST}</span><span class="unit-time">Fortify</span></span></button><button id="fill-trench" class="production-button order-tile" type="button" aria-pressed="false" hidden>${orderSymbol(FILL_TRENCH_ART)}<strong>Fill trench</strong><span class="unit-meta"><span class="unit-time">Clear</span></span></button>${buildingSelectionButtons()}${stormButton()}${returnCargoButton()}${rearmButton()}${unloadButton()}${clearObstacleButton()}${pontoonButton()}${unitUpgradeButtons()}${sellButton()}${ambushButtons()}<button id="freeze-shot" class="production-button order-tile" type="button" aria-pressed="false" hidden>${orderSymbol(FREEZE_ART)}<strong>Freeze Shot</strong><span class="unit-meta"><span class="unit-time">Disable</span></span></button></div>
      </section>`;
}

function coreOrderTiles(): string {
  return (
    `<button id="stop" class="production-button order-tile" type="button"${keyShortcuts("X")}>${orderHotkey("X")}${orderSymbol(STOP_ART)}<strong>Stop</strong><span class="unit-meta"><span class="unit-time">Halt</span></span></button>` +
    `<button id="hold-position" class="production-button order-tile" type="button" aria-pressed="false"${keyShortcuts("Shift+X")} title="Hold position (Shift+X): stay anchored and fire only at enemies in range.">${orderHotkey("⇧X")}${orderSymbol(HOLD_ART)}<strong>Hold</strong><span class="unit-meta"><span class="unit-time">Anchor</span></span></button>` +
    `<button id="deploy-line" class="production-button order-tile" type="button" aria-pressed="false"${keyShortcuts("L")} title="Deploy Line (L) or Right-Drag: spread selected units along a line.">${orderHotkey("L")}${orderSymbol(DEPLOY_LINE_ART)}<strong>Deploy Line</strong><span class="unit-meta"><span class="unit-time">Form up</span></span></button>` +
    `<button id="place-mine" class="production-button order-tile" type="button" hidden>${orderSymbol(MINE_ART)}<strong>Place mine</strong><span class="unit-meta"><span class="unit-cost">◆ ${MINE_COST}</span><span class="unit-time">Trap</span></span></button>`
  );
}
