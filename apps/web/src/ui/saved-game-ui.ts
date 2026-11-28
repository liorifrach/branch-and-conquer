import { BATTLEFIELDS } from "@bac/content";
import type { Difficulty, GameMode } from "@bac/shared";
import type { BattleScene } from "../game/BattleScene";
import { view } from "../game/session";
import {
  browserSaveStore,
  canSave,
  clearSave,
  parseSavedGame,
  SAVE_KEY,
  peekSavedGame,
  saveGame,
} from "../saved-game";
import { $ } from "./dom";
import { formatMatchTime } from "./match-summary";
import { closeDialogsOnEscape } from "./settings-dialog";
import { disarmRestart } from "./restart-confirmation";

/** Names the menu shows for a saved match's mode and difficulty (#572). */
const MODE_NAMES: Record<GameMode, string> = {
  skirmish: "Skirmish",
  survival: "Survival",
  naval: "Naval Warfare",
  laboratory: "Combat Laboratory",
};
const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  normal: "Normal",
  hard: "Hard",
};

/** Shows or hides Continue on the main menu from what the slot holds. */
export function refreshContinue(): void {
  const saved = peekSavedGame();
  $("continue-note").textContent = "";
  $("continue-game").hidden = !saved;
  const banner = document.getElementById("continue-banner");
  if (banner) banner.hidden = !saved;
  if (!saved) return;
  const when = new Date(saved.savedAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const parts = [
    MODE_NAMES[saved.mode],
    saved.difficulty && DIFFICULTY_NAMES[saved.difficulty],
    BATTLEFIELDS[saved.battlefield].name,
    formatMatchTime(saved.tick),
    `saved ${when}`,
  ].filter(Boolean);
  $("continue-summary").textContent = ` ${parts.join(" · ")}`;
}

/**
 * The match is over, so its slot must not offer it again. Called while the
 * result is on screen; does nothing unless the match was continued from the
 * slot, so finishing an unrelated match leaves a different save alone.
 */
export function settleSavedGame(): void {
  if (!view.resumedFromSave) return;
  view.resumedFromSave = false;
  clearSave();
}

const REPLACE_DIALOG = "replace-save-dialog";

export function replaceSaveDialog(): string {
  return `<dialog id="${REPLACE_DIALOG}" aria-labelledby="replace-save-title" aria-describedby="replace-save-note">
    <div class="section-heading"><h2 id="replace-save-title">Replace saved match?</h2></div>
    <p id="replace-save-note">Saving this match will replace the saved match on this device.</p>
    <form method="dialog">
      <button class="secondary-button" autofocus>Cancel</button>
      <button class="primary-button" id="replace-save-confirm" type="button">Replace and leave</button>
    </form>
  </dialog>`;
}

function readSlot(): string | null | undefined {
  try {
    return browserSaveStore()?.getItem(SAVE_KEY) ?? null;
  } catch {
    return undefined;
  }
}

/** Save and leave in the pause banner, and Continue on the main menu. */
export function bindSavedGame(battle: BattleScene, toMenu: () => void): void {
  const continueButton = $<HTMLButtonElement>("continue-game");
  const saveButton = $("pause-save");
  const dialog = $<HTMLDialogElement>(REPLACE_DIALOG);
  const note = $("replace-save-note");
  const defaultNote = note.textContent;
  let loadedSlot: string | null = null;
  let pending: { state: typeof view.state; slot: string } | null = null;
  closeDialogsOnEscape([REPLACE_DIALOG]);
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    pending = null;
    if (view.started && view.paused) saveButton.focus();
  });

  continueButton.disabled = true;
  void battle.ready.then(() => {
    continueButton.disabled = false;
  });
  continueButton.addEventListener("click", () => {
    const slot = readSlot();
    if (slot === undefined) {
      $("continue-note").textContent =
        "Saved games are not available in this browser.";
      return;
    }
    const result = parseSavedGame(slot);
    // A refused slot changes nothing: the title screen stays and the slot is
    // kept, so a fixed or restored browser profile can still use it.
    if (!result.ok) {
      $("continue-note").textContent = result.reason;
      return;
    }
    $("continue-note").textContent = "";
    $("start-screen").hidden = true;
    battle.loadSaved(result.state);
    loadedSlot = slot;
    disarmRestart();
  });
  const canSaveCurrent = () =>
    view.started && view.paused && canSave(view.state, view.practice);
  const saveAndLeave = () => {
    // The previous slot stays until the new one is stored.
    if (saveGame(view.state)) {
      toMenu();
      return;
    }
    view.message =
      "Could not save: browser storage is full or unavailable, or this match cannot be restored. The match continues.";
  };

  saveButton.addEventListener("click", () => {
    if (!canSaveCurrent() || dialog.open) return;
    const slot = readSlot();
    if (slot && !(view.resumedFromSave && slot === loadedSlot)) {
      pending = { state: view.state, slot };
      note.textContent = defaultNote;
      dialog.showModal();
      return;
    }
    saveAndLeave();
  });
  $("replace-save-confirm").addEventListener("click", () => {
    if (!pending || pending.state !== view.state || !canSaveCurrent()) {
      dialog.close();
      return;
    }
    const slot = readSlot();
    if (slot && slot !== pending.slot) {
      pending.slot = slot;
      note.textContent =
        "The saved match changed. Confirm again to replace the current save.";
      return;
    }
    dialog.close();
    saveAndLeave();
  });
  refreshContinue();
}
