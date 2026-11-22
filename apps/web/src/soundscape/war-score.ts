import type { SynthVoice } from "./synth";
import { LOOP_STEPS, STEP_SECONDS } from "./action-score";
export interface WarNote {
  layer: "pulse" | "battle";
  voice: SynthVoice;
}
const drum = (hz: number, duration: number, level: number): SynthVoice => ({
  wave: "sine",
  hz,
  endHz: 32,
  duration,
  level,
});
/** Active baseline drums, with extra impacts, cymbals and rolls during fights. */
export function warNotesAt(step: number): WarNote[] {
  const beat = ((step % 8) + 8) % 8;
  const bar = Math.floor((((step % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS) / 8);
  const notes: WarNote[] = [];
  if (beat % 4 === 0)
    notes.push({ layer: "pulse", voice: drum(101, 0.25, 0.055) });
  if (beat === 2 || beat === 6)
    notes.push({ layer: "battle", voice: drum(141, 0.22, 0.065) });
  if (beat === 2 || beat === 6)
    notes.push({
      layer: "pulse",
      voice: {
        wave: "noise",
        hz: 2900,
        endHz: 900,
        duration: 0.12,
        level: 0.025,
      },
    });
  if (beat === 2 || beat === 6)
    notes.push({ layer: "pulse", voice: drum(187, 0.09, 0.014) });
  notes.push({
    layer: "pulse",
    voice: {
      wave: "noise",
      hz: 6500,
      endHz: 3800,
      duration: 0.025,
      level: beat % 2 ? 0.006 : 0.01,
    },
  });
  if (bar % 4 === 3 && beat >= 5)
    notes.push({
      layer: "pulse",
      voice: drum([203, 157, 117][beat - 5]!, 0.16, 0.035),
    });
  if (beat === 7) {
    for (const delay of [STEP_SECONDS / 3, (STEP_SECONDS * 2) / 3])
      notes.push({
        layer: "battle",
        voice: {
          wave: "noise",
          hz: 3400,
          endHz: 1100,
          duration: 0.06,
          level: 0.022,
          delay,
        },
      });
  }
  if (beat === 0 && bar % 4 === 0)
    notes.push({
      layer: "battle",
      voice: {
        wave: "noise",
        hz: 7000,
        endHz: 2000,
        duration: 0.6,
        level: 0.018,
      },
    });
  return notes;
}
