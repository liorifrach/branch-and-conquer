import type { BattleScene } from "../game/BattleScene";
import { headquarters } from "@bac/simulation";
import { UNIT_KINDS } from "@bac/content";
import { view, issue } from "../game/session";
import { enableAudio } from "../audio";
import { toggleAirstrike } from "../input/airstrike";
import { $ } from "./dom";
import { downloadDiagnostics } from "../diagnostics";
import { bindBuildButtons } from "./build-buttons";
export function bindControls(battle: BattleScene): void {
  $("download-diagnostics").addEventListener("click", () =>
    downloadDiagnostics(view.state),
  );
  $("start").addEventListener("click", () => {
    $("start-screen").hidden = true;
    battle.start();
  });
  $("restart").addEventListener("click", () => {
    $("result-screen").hidden = true;
    battle.restart();
  });
  $("restart-match").addEventListener("click", () => battle.restart());
  $("pause").addEventListener("click", () => {
    if (view.started && view.state.outcome === "playing")
      view.paused = !view.paused;
  });
  $("home").addEventListener("click", () => battle.selectHeadquarters());
  $("select-army").addEventListener("click", () => battle.selectArmy());
  $("stop").addEventListener("click", () => battle.stopSelected());
  $("place-mine").addEventListener("click", () => {
    const [sentinelId] = view.selected;
    if (
      view.selected.length === 1 &&
      sentinelId !== undefined &&
      issue({ type: "place-mine", sentinelId })
    )
      view.message = "Mine placement ordered.";
  });
  $("airstrike").addEventListener("click", toggleAirstrike);
  bindBuildButtons();
  $("attack-move").addEventListener("click", () => {
    view.attackMode = !view.attackMode;
  });
  let soundEnabled = localStorage.getItem("bac-sound") !== "off";
  enableAudio(soundEnabled);
  function updateSound() {
    $("audio").setAttribute("aria-pressed", String(soundEnabled));
    $("audio").textContent = soundEnabled ? "♪" : "♩";
    $("audio").title = soundEnabled ? "Sound on" : "Sound off";
  }
  updateSound();
  $("audio").addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    enableAudio(soundEnabled);
    localStorage.setItem("bac-sound", soundEnabled ? "on" : "off");
    updateSound();
  });
  let pausedBeforeHelp = false;
  $("help").addEventListener("click", () => {
    pausedBeforeHelp = view.paused;
    view.paused = true;
    $<HTMLDialogElement>("help-dialog").showModal();
  });
  $("help-dialog").addEventListener("close", () => {
    view.paused = pausedBeforeHelp;
  });
  for (const kind of UNIT_KINDS)
    $(`produce-${kind}`).addEventListener("click", () => {
      const hq = headquarters(view.state, 0);
      if (hq) issue({ type: "produce", headquartersId: hq.id, kind });
    });
  $("cancel-production").addEventListener("click", () => {
    const hq = headquarters(view.state, 0);
    if (hq) issue({ type: "cancel", headquartersId: hq.id });
  });
}
