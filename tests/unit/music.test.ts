import { expect, test } from "vitest";
import {
  LOOP_STEPS,
  STEP_SECONDS,
  frequency,
  musicMode,
  notesAt,
  themeVoices,
} from "../../apps/web/src/music";
import { soundCategory, type SoundKind } from "../../apps/web/src/audio";

const match = { started: true, paused: false, outcome: "playing" };

test.each([
  [{ ...match, started: false }, "stopped"],
  [{ ...match, started: false, settingsOpen: true }, "stopped"],
  [{ ...match, outcome: "won" }, "stopped"],
  [{ ...match, outcome: "lost", paused: true }, "stopped"],
  [{ ...match, paused: true }, "paused"],
  [{ ...match, paused: true, settingsOpen: false }, "paused"],
  [{ ...match, paused: true, settingsOpen: true }, "playing"],
  [match, "playing"],
] as const)("music for %j is %s", (state, expected) => {
  expect(musicMode(state)).toBe(expected);
});

test("the action cue repeats after sixteen bars, with short phrase breaks", () => {
  for (let step = 0; step < LOOP_STEPS; step++) {
    expect(notesAt(step + LOOP_STEPS)).toEqual(notesAt(step));
    expect(
      notesAt(step).filter((n) => n.voice === "arpeggio").length,
    ).toBeLessThanOrEqual(1);
  }
  expect(notesAt(-1)).toEqual(notesAt(LOOP_STEPS - 1));
  expect(notesAt(27).some((n) => n.voice === "arpeggio")).toBe(false);
  expect(notesAt(1)).not.toEqual(notesAt(65));
});

test("bass lands on beats one and three of every bar", () => {
  const bassSteps = [...Array(LOOP_STEPS).keys()].filter((step) =>
    notesAt(step).some((n) => n.voice === "bass"),
  );
  expect(bassSteps).toEqual(
    [...Array(LOOP_STEPS / 4).keys()].map((beat) => beat * 4),
  );
});

test("the action cue has a low register, 132 BPM and a developed thirty-second phrase", () => {
  for (let step = 0; step < LOOP_STEPS; step++)
    for (const note of notesAt(step)) {
      const hz = frequency(note.midi);
      expect(hz).toBeGreaterThan(40);
      expect(hz).toBeLessThanOrEqual(440);
    }
  expect(frequency(69)).toBe(440);
  expect(60 / STEP_SECONDS / 2).toBe(132);
  expect(LOOP_STEPS * STEP_SECONDS).toBeGreaterThan(28);
  expect(LOOP_STEPS * STEP_SECONDS).toBeLessThan(32);
});

test("the foreground melody uses filtered detuned strings and brass instead of the old sine beeps", () => {
  const notes = notesAt(0);
  expect(notes.some((n) => n.voice === "brass")).toBe(true);
  const strings = themeVoices(notes.find((n) => n.voice === "arpeggio")!);
  expect(strings.map((v) => v.detune)).toEqual([-6, 6]);
  for (const voice of strings) {
    expect(voice.wave).toBe("sawtooth");
    expect(voice.filter).toBeLessThan(2000);
    expect(voice.sustain).toBeGreaterThan(0);
  }
});

test.each<[SoundKind, string]>([
  ["shot", "combat"],
  ["heavy-shot", "combat"],
  ["destroyed", "combat"],
  ["order", "interface"],
  ["purchase", "interface"],
  ["produced", "interface"],
  ["attack-alert", "interface"],
  ["loss-alert", "interface"],
])("%s plays on the %s volume", (kind, category) => {
  expect(soundCategory(kind)).toBe(category);
});
