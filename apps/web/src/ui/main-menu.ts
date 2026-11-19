import { mapName } from "@bac/content";
import { DEFAULT_MAP_ID, type MapId } from "@bac/shared";
import type { BattleScene } from "../game/BattleScene";
import { $ } from "./dom";
import { bindFullscreen, fullscreenButton } from "./fullscreen";
import { openPausingDialog } from "./settings-dialog";
import { bindAlmanac } from "./almanac";

/** The title screen shown on load and when returning from a match. */
export function mainMenu(): string {
  return `<div id="start-screen" class="screen-overlay">
    <section class="start-card" aria-labelledby="start-title"><span class="eyebrow">BRANCH & CONQUER</span><h2 id="start-title">Take the field.</h2><p class="start-intro">A small base. A growing army.<br>One enemy headquarters standing in your way.</p><div class="briefing"><p><span>01</span> Harvest crystals to fund your army.</p><p><span>02</span> Produce Sentinels and Tanks at your headquarters.</p><p><span>03</span> Advance together. Destroy red command.</p></div><nav class="menu-actions" aria-label="Main menu">
      <label class="map-choice" for="skirmish-map">Map
        <select id="skirmish-map">
          <option value="${DEFAULT_MAP_ID}">${mapName(DEFAULT_MAP_ID)}</option>
          <option value="alpine-spring">${mapName("alpine-spring")}</option>
        </select>
      </label>
      <button id="start" class="primary-button" disabled>Start skirmish <span>↗</span></button><div class="menu-secondary"><button id="menu-settings" class="secondary-button">Settings</button><button id="menu-help" class="secondary-button">How to play</button><button id="menu-almanac" class="secondary-button">Almanac</button>${fullscreenButton("menu-fullscreen", "secondary-button")}</div></nav><p class="start-footnote">Single-player skirmish</p></section>
  </div>`;
}

export function bindMainMenu(battle: BattleScene): void {
  const menu = $("start-screen");
  const map = $<HTMLSelectElement>("skirmish-map");
  // Phaser captures arrows on window. Preserve native map selection.
  map.addEventListener("keydown", (event) => event.stopPropagation());
  bindFullscreen();
  $("start").addEventListener("click", () => {
    menu.hidden = true;
    battle.start(map.value as MapId);
  });
  $("menu-settings").addEventListener("click", () =>
    openPausingDialog("settings-dialog"),
  );
  bindAlmanac(battle);
  $("pause-settings").addEventListener("click", () =>
    openPausingDialog("settings-dialog"),
  );
  const toMenu = () => {
    $("result-screen").hidden = true;
    battle.returnToMenu();
    menu.hidden = false;
    $("start").focus();
  };
  $("pause-menu").addEventListener("click", toMenu);
  $("result-menu").addEventListener("click", toMenu);
}
