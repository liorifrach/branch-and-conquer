import { audible } from "../audio";
import { musicMode, updateMusic } from "../music";
import { registerCombatSamples } from "./register-samples";
import { ensureSamplesLoaded, stopSampleVoices } from "./sample-bank";
import { stopFiringSounds } from "./weapon-player";
import { stopWorldCombatSounds } from "./world-combat";

function stopCombatAudio(): void {
  stopFiringSounds();
  stopWorldCombatSounds();
  stopSampleVoices();
}

/** Presentation lifecycle for the constant recording and observed firing cues. */
export class MatchAudio {
  constructor() {
    registerCombatSamples();
  }
  update(match: Parameters<typeof musicMode>[0]): void {
    const active =
      match.started &&
      !match.paused &&
      match.outcome === "playing" &&
      !document.hidden;
    if (active && audible("combat")) ensureSamplesLoaded();
    if (!active || !audible("combat")) stopCombatAudio();
    updateMusic(musicMode(match));
  }
  suspend(): void {
    stopCombatAudio();
    updateMusic("paused");
  }
  reset(): void {
    stopCombatAudio();
    updateMusic("stopped");
  }
}
