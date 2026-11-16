let context: AudioContext | undefined;
let enabled = true;
/** Master volume from 0 (silent) to 1. */
let volume = 0.8;
export function enableAudio(value: boolean): void {
  enabled = value;
}
/** Sets the master volume from a 0–100 setting. */
export function setVolume(percent: number): void {
  volume = Math.min(100, Math.max(0, percent)) / 100;
}
export function sound(
  kind: "order" | "shot" | "heavy-shot" | "produced" | "destroyed",
): void {
  if (!enabled || volume <= 0) return;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  const oscillator = context.createOscillator(),
    gain = context.createGain();
  const duration =
    kind === "destroyed"
      ? 0.18
      : kind === "produced" || kind === "heavy-shot"
        ? 0.12
        : 0.045;
  const frequency =
    kind === "shot"
      ? 180
      : kind === "heavy-shot"
        ? 95
        : kind === "destroyed"
          ? 75
          : kind === "produced"
            ? 620
            : 440;
  oscillator.type =
    kind === "shot" || kind === "heavy-shot" || kind === "destroyed"
      ? "triangle"
      : "sine";
  oscillator.frequency.setValueAtTime(frequency, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(
    frequency * 0.5,
    context.currentTime + duration,
  );
  // Levels were tuned at full volume; the ramp floor stays below every start.
  const level = (kind === "shot" ? 0.025 : 0.045) * volume;
  gain.gain.setValueAtTime(Math.max(level, 0.0002), context.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    context.currentTime + duration,
  );
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration);
}
