import type { SynthVoice } from "./synth";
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
/** A steady march beneath the upstream minor theme, with beat-aligned battle drums. */
export function warNotesAt(step: number): WarNote[] {
  const beat = ((step % 8) + 8) % 8;
  const notes: WarNote[] = [];
  if (beat % 4 === 0)
    notes.push({ layer: "pulse", voice: drum(90, 0.22, 0.032) });
  if (beat % 2 === 0)
    notes.push({ layer: "battle", voice: drum(145, 0.2, 0.065) });
  if (beat === 2 || beat === 6)
    notes.push({
      layer: "battle",
      voice: {
        wave: "noise",
        hz: 3400,
        endHz: 1100,
        duration: 0.12,
        level: 0.035,
      },
    });
  notes.push({
    layer: "battle",
    voice: {
      wave: "noise",
      hz: 6500,
      endHz: 3800,
      duration: 0.025,
      level: beat % 2 ? 0.009 : 0.015,
    },
  });
  if (beat === 7)
    notes.push({
      layer: "battle",
      voice: { ...drum(210, 0.12, 0.04), delay: 0.16 },
    });
  return notes;
}
