import { audible, channel } from "./audio";
import { synthesize, type SynthHandle } from "./soundscape/synth";
import { warNotesAt } from "./soundscape/war-score";
import {
  LOOP_STEPS,
  STEP_SECONDS,
  notesAt,
  themeVoices,
  type MusicNote,
} from "./soundscape/action-score";
export {
  LOOP_STEPS,
  STEP_SECONDS,
  frequency,
  notesAt,
  themeVoices,
} from "./soundscape/action-score";
export type { MusicNote } from "./soundscape/action-score";

/**
 * Original action soundtrack, scheduled slightly ahead with Web Audio so the
 * ostinato, brass and drums stay together even when frames are slow.
 */

/** "stopped" rewinds to the start of the loop; "paused" resumes where it left off. */
export type MusicMode = "playing" | "paused" | "stopped";

/** Decides what the music should do from the match's presentation state. */
export function musicMode(match: {
  started: boolean;
  paused: boolean;
  outcome: string;
  /** The settings dialog pauses the match, but music keeps playing so the player can hear volume changes. */
  settingsOpen?: boolean;
}): MusicMode {
  if (!match.started || match.outcome !== "playing") return "stopped";
  if (match.paused && !match.settingsOpen) return "paused";
  return "playing";
}

/** How far ahead notes are scheduled, and how often the scheduler runs. */
const LOOKAHEAD_SECONDS = 0.2;
const SCHEDULE_MS = 50;
const FADE_SECONDS = 0.08;

let mode: MusicMode = "stopped";
let step = 0;
let nextNoteTime = 0;
let timer: ReturnType<typeof setInterval> | undefined;
/** Fades the music in and out on pause without touching the volume settings. */
let fader: GainNode | undefined;
let battle: GainNode | undefined;
let intensity = 0;
const voices = new Set<SynthHandle>();

function track(
  context: AudioContext,
  output: AudioNode,
  voice: Parameters<typeof synthesize>[2],
  at: number,
): void {
  if (voices.size >= 64) return;
  const handle = synthesize(context, output, voice, at, () =>
    voices.delete(handle),
  );
  voices.add(handle);
}

function play(context: AudioContext, note: MusicNote, at: number): void {
  for (const voice of themeVoices(note)) track(context, fader!, voice, at);
}

function schedule(): void {
  const output = channel("music");
  if (!output || !fader || !battle) return;
  const { context } = output;
  // Hidden tabs throttle timers; skip instead of piling up late notes.
  if (typeof document !== "undefined" && document.hidden) {
    halt();
    return;
  }
  if (nextNoteTime < context.currentTime)
    nextNoteTime = context.currentTime + 0.05;
  while (nextNoteTime < context.currentTime + LOOKAHEAD_SECONDS) {
    for (const note of notesAt(step)) play(context, note, nextNoteTime);
    for (const note of warNotesAt(step))
      track(
        context,
        note.layer === "battle" ? battle : fader,
        note.voice,
        nextNoteTime,
      );
    step = (step + 1) % LOOP_STEPS;
    nextNoteTime += STEP_SECONDS;
  }
}

function start(): void {
  const output = channel("music");
  if (!output) return;
  // A fresh fader per run: notes scheduled ahead by an earlier run stay on
  // the old, fading fader instead of overlapping the new loop.
  fader = output.context.createGain();
  fader.connect(output.input);
  battle = output.context.createGain();
  battle.gain.value = intensity;
  battle.connect(fader);
  nextNoteTime = 0;
  schedule();
  timer = setInterval(schedule, SCHEDULE_MS);
}

function halt(): void {
  clearInterval(timer);
  timer = undefined;
  const old = fader;
  const oldBattle = battle;
  fader = undefined;
  battle = undefined;
  for (const voice of voices) voice.stop();
  voices.clear();
  if (!old) return;
  // Fade out the notes that were already scheduled ahead, then detach.
  old.gain.setTargetAtTime(0, old.context.currentTime, FADE_SECONDS / 3);
  setTimeout(
    () => {
      oldBattle?.disconnect();
      old.disconnect();
    },
    (LOOKAHEAD_SECONDS + FADE_SECONDS) * 1000 + 100,
  );
}

/**
 * Call every frame with the desired mode. Music only runs while it can be
 * heard, so muting or a 0% music volume costs nothing.
 */
export function updateMusic(next: MusicMode, combatIntensity = 0): void {
  if (next === "stopped") step = 0;
  intensity =
    next === "playing" && Number.isFinite(combatIntensity)
      ? Math.max(0, Math.min(1, combatIntensity))
      : 0;
  const running =
    next === "playing" &&
    audible("music") &&
    !(typeof document !== "undefined" && document.hidden);
  if (running && !timer) start();
  else if (!running && timer) halt();
  if (battle)
    battle.gain.setTargetAtTime(intensity, battle.context.currentTime, 0.12);
  mode = next;
}

/** The current mode, for diagnostics and tests. */
export function currentMusicMode(): MusicMode {
  return mode;
}

/** Whether notes are being scheduled right now; false when muted or not playing. */
export function musicRunning(): boolean {
  return timer !== undefined;
}

/** Presentation diagnostics; does not reveal authoritative combat. */
export const musicIntensity = (): number => intensity;
export const musicVoices = (): number => voices.size;
