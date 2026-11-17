import { helpDialog } from "./help-dialog";
import { AIRSTRIKE_COST, MINE_COST } from "@bac/content";
import { controlGroupBar } from "./ControlGroupPanel";
import { buildButtons } from "./build-buttons";
import { mainMenu } from "./main-menu";
import { fullscreenButton } from "./fullscreen";
import { settingsDialog } from "./settings-dialog";
import { almanacDialog } from "./almanac";
export function mountLayout(root: HTMLElement): void {
  root.innerHTML = `
  <header class="topbar">
    <a class="brand" href="/" aria-label="Branch and Conquer home"><span class="brand-mark" aria-hidden="true">B<span>↗</span></span><span>BRANCH <i>&</i> CONQUER<small>REAL-TIME STRATEGY</small></span></a>
    <div class="operation"><span class="live-dot"></span> SKIRMISH <span class="divider">/</span> VERDANT DIVIDE</div>
    <span id="control-hint" class="topbar-hint" hidden></span>
    <div class="resources"><span class="credit-icon" aria-hidden="true">◆</span><strong id="credits">360</strong><span>CREDITS</span></div>
    <div class="top-actions"><button id="help" class="icon-button" title="How to play" aria-label="How to play">?</button><button id="audio" class="icon-button" aria-pressed="true" aria-label="Toggle sound" title="Toggle sound">♪</button><button id="pause" class="small-button">Pause <kbd>SPACE</kbd></button></div>
  </header>
  <main class="command-layout">
    <section class="battlefield" aria-label="Battlefield">
      <div id="game" aria-label="Real-time strategy battlefield"></div>
      <div class="map-heading"><span class="live-dot"></span><span>VERDANT DIVIDE<small>40 × 28 · FULL VISIBILITY</small></span></div>
      <button class="map-home" id="home" title="Focus headquarters (H)" disabled>⌖ <span>Headquarters</span> <kbd>H</kbd></button>
      ${controlGroupBar()}
      <div class="minimap-panel"><span id="attack-alert" role="status" aria-atomic="true"></span><div class="camera-guide">WASD <span>Pan</span> · SCROLL <span>Zoom</span></div><canvas id="minimap" class="minimap" role="img" aria-label="Minimap of the whole battlefield. Click or drag to move the camera."></canvas></div>
      <div id="paused-banner" class="paused-banner" hidden>MATCH PAUSED<span>Press Space to resume</span><span class="pause-actions"><button id="restart-match" class="text-button">Restart skirmish</button><button id="pause-settings" class="text-button">Settings</button><button id="pause-almanac" class="text-button">Almanac</button>${fullscreenButton("pause-fullscreen", "text-button")}<button id="pause-menu" class="text-button">Main menu</button></span></div>
    </section>
    <aside class="sidebar" aria-label="Command panel">
      <div class="sidebar-header"><span class="eyebrow">BLUE COMMAND</span><span id="match-time">00:00</span></div>
      <section class="objective"><span class="objective-icon" aria-hidden="true">◇</span><div><h2>Break their command.</h2><p>Destroy red HQ · Protect harvesters.</p></div></section>
      <button id="select-army" class="army-button">Select combat units <span id="army-count">03</span></button>
      <section class="selection-panel">
        <div class="selection-overview">
          <div class="portrait-wrap"><canvas id="portrait" hidden></canvas><span id="portrait-placeholder">⌖</span><span class="portrait-team">BLUE</span></div>
          <div class="selection-meta">
            <div class="selection-title"><h1 id="selection-title">Your forces</h1><span id="selection-count">00</span></div>
            <p id="selection-description">Select a unit on the battlefield, or return to your headquarters.</p>
            <div class="selection-health"><span id="health-label">NO SELECTION</span><span id="health-value">—</span></div>
            <div class="health-track"><span id="health-fill"></span></div>
            <div id="selection-shield" class="selection-health selection-shield" hidden><span id="shield-label">NO SHIELD</span><span id="shield-value">—</span></div>
            <div id="shield-track" class="health-track shield-track" hidden><span id="shield-fill"></span></div>
          </div>
        </div>
        <div class="order-actions"><button id="attack-move">Attack move <kbd>E</kbd></button><button id="stop">Stop <kbd>X</kbd></button><button id="place-mine" hidden><span>Place mine</span><span>◆ ${MINE_COST}</span></button><button id="airstrike" aria-pressed="false" hidden><span>Airstrike</span><span>◆ ${AIRSTRIKE_COST}</span></button>${buildButtons()}</div>
      </section>
      <section class="production-panel">
        <div class="section-heading"><h2>Base production</h2><span id="population">4 / 60</span></div>
        ${productionButtons()}
        <div class="queue-heading"><span>PRODUCTION QUEUE</span><span id="queue-count">0 / 5</span></div>
        <div id="queue" class="queue"><p class="empty-queue">Queue a unit to reinforce your base.</p></div>
        <button id="cancel-production" class="text-button" title="Refund for the last unit at its current progress. Training continues until the cancellation is processed." hidden>Cancel last</button>
      </section>
    </aside>
  </main>
  <footer class="statusbar"><div><span class="status-dot"></span><span id="message" role="status">Ready to take the field.</span></div><button id="toggle-control-hint" type="button" aria-controls="control-hint" aria-expanded="true" hidden>Hide control hint</button></footer>
  ${mainMenu()}
  <div id="result-screen" class="screen-overlay result-overlay" hidden><section class="start-card result-card"><span id="result-kicker" class="eyebrow result-kicker">SKIRMISH COMPLETE</span><h2 id="result-title" class="result-title">VICTORY</h2><p id="result-description"></p><div class="result-stats"><div><strong id="result-gathered">0</strong><span>Credits gathered</span></div><div><strong id="result-produced">0</strong><span>Units produced</span></div></div><div class="result-actions"><button id="restart" class="primary-button">Play again <span>↗</span></button><button id="result-menu" class="secondary-button result-menu">Main menu</button></div></section></div>
  ${helpDialog()}
  ${settingsDialog()}
  ${almanacDialog()}
`;
}
import { productionButtons } from "./production-buttons";
