import type { SynthVoice } from "./synth";

/** Original sixteen-bar action cue: minor ostinato, low brass and a driving pulse. */
export const STEP_SECONDS = 60 / 132 / 2;
const CHORDS = [
  { bass: 38, chord: [50, 53, 57] }, // D minor
  { bass: 38, chord: [50, 53, 57] },
  { bass: 34, chord: [46, 50, 53] }, // B flat
  { bass: 34, chord: [46, 50, 53] },
  { bass: 31, chord: [43, 46, 50] }, // G minor
  { bass: 31, chord: [43, 46, 50] },
  { bass: 33, chord: [45, 49, 52] }, // A major: harmonic-minor tension
  { bass: 33, chord: [45, 49, 52] },
  { bass: 38, chord: [50, 53, 57] },
  { bass: 38, chord: [50, 53, 57] },
  { bass: 36, chord: [48, 51, 55] }, // C minor
  { bass: 36, chord: [48, 51, 55] },
  { bass: 39, chord: [51, 55, 58] }, // E flat: a darker turnaround
  { bass: 39, chord: [51, 55, 58] },
  { bass: 33, chord: [45, 49, 52] },
  { bass: 33, chord: [45, 49, 52] },
] as const;
export const LOOP_STEPS = CHORDS.length * 8;
export interface MusicNote {
  midi: number;
  /** The arpeggio voice now plays a short, bowed-synth ostinato. */
  voice: "bass" | "arpeggio" | "brass";
  steps: number;
}
export const frequency = (midi: number): number =>
  440 * 2 ** ((midi - 69) / 12);

export function notesAt(step: number): MusicNote[] {
  const position = ((step % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
  const bar = Math.floor(position / 8),
    beat = position % 8;
  const harmony = CHORDS[bar]!;
  const pattern = bar < 8 ? [0, 0, 2, 0, 1, 0, 2, 3] : [0, 2, 0, 1, 0, 3, 2, 1];
  const index = pattern[beat]!;
  const notes: MusicNote[] = [];
  // Short gaps punctuate each four-bar phrase instead of an unbroken beep.
  if (!(bar % 4 === 3 && (beat === 3 || beat === 7)))
    notes.push({
      midi: index === 3 ? harmony.chord[0] + 12 : harmony.chord[index]!,
      voice: "arpeggio",
      steps: 0.8,
    });
  if (beat % 4 === 0)
    notes.push({ midi: harmony.bass, voice: "bass", steps: 1.7 });
  if ((bar % 2 === 0 && beat === 0) || (bar % 4 === 3 && beat === 4))
    for (const midi of harmony.chord)
      notes.push({ midi, voice: "brass", steps: beat === 0 ? 4 : 2 });
  return notes;
}

/** Shared by the live scheduler and audition rendering, so their timbres match. */
export function themeVoices(note: MusicNote): SynthVoice[] {
  const hz = frequency(note.midi),
    duration = note.steps * STEP_SECONDS;
  if (note.voice === "bass")
    return [
      {
        wave: "triangle",
        hz,
        endHz: hz,
        duration,
        level: 0.055,
        filter: 550,
        attack: 0.008,
        sustain: 0.3,
      },
    ];
  if (note.voice === "brass")
    return [
      {
        wave: "sawtooth",
        hz,
        endHz: hz,
        duration,
        level: 0.012,
        filter: 850,
        attack: 0.075,
        sustain: 0.5,
        detune: -4,
      },
      {
        wave: "triangle",
        hz,
        endHz: hz,
        duration,
        level: 0.009,
        filter: 1400,
        attack: 0.09,
        sustain: 0.5,
        detune: 4,
      },
    ];
  return [-6, 6].map((detune) => ({
    wave: "sawtooth",
    hz,
    endHz: hz,
    duration,
    level: 0.014,
    filter: 1800,
    attack: 0.018,
    sustain: 0.36,
    detune,
  }));
}
