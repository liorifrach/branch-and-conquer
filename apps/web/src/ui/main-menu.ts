import type { BattleScene } from "../game/BattleScene";
import { $ } from "./dom";
import { bindFullscreen, fullscreenButton } from "./fullscreen";
import { openPausingDialog } from "./settings-dialog";
import { bindAlmanac } from "./almanac";

/** The title screen shown on load and when returning from a match. */
export function mainMenu(): string {
  return `<div id="start-screen" class="screen-overlay">
    <section class="start-card" aria-labelledby="start-title"><span class="eyebrow">BRANCH & CONQUER</span><h2 id="start-title">Take the field.</h2><p class="start-intro">A small base. A growing army.<br>One enemy headquarters standing in your way.</p><div class="briefing"><p><span>01</span> Harvest crystals to fund your army.</p><p><span>02</span> Produce Sentinels and Tanks at your headquarters.</p><p><span>03</span> Advance together. Destroy red command.</p></div><nav class="menu-actions" aria-label="Main menu"><button id="start" class="primary-button" disabled>Start skirmish <span>↗</span></button><button id="start-tutorial" class="secondary-button tutorial-button" disabled>New here? Play the tutorial</button><div class="menu-secondary"><button id="menu-settings" class="secondary-button">Settings</button><button id="menu-help" class="secondary-button">How to play</button><button id="menu-almanac" class="secondary-button">Almanac</button>${fullscreenButton("menu-fullscreen", "secondary-button")}</div></nav><p class="start-footnote">Single-player skirmish · Verdant Divide</p></section>
  </div>`;
}

export function bindMainMenu(battle: BattleScene): void {
  const menu = $("start-screen");
  bindFullscreen();
  $("start").addEventListener("click", () => {
    menu.hidden = true;
    battle.start();
  });
  void battle.ready.then(() => {
    $<HTMLButtonElement>("start-tutorial").disabled = false;
  });
  $("start-tutorial").addEventListener("click", () => {
    menu.hidden = true;
    battle.startTutorial();
  });
  $("menu-settings").addEventListener("click", () =>
    openPausingDialog("settings-dialog"),
  );
  bindAlmanac(battle);
  $("menu-help").addEventListener("click", () =>
    openPausingDialog("help-dialog"),
  );
  $("pause-settings").addEventListener("click", () =>
    openPausingDialog("settings-dialog"),
  );
  const toMenu = () => returnToMenu(battle);
  $("pause-menu").addEventListener("click", toMenu);
  $("result-menu").addEventListener("click", toMenu);
}

/** Discards the current match and shows the title screen again. */
export function returnToMenu(battle: BattleScene): void {
  $("result-screen").hidden = true;
  battle.returnToMenu();
  $("start-screen").hidden = false;
  $("start").focus();
}
