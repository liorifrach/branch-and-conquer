let context: AudioContext | undefined;
let enabled = true;
export function enableAudio(value: boolean): void {
  enabled = value;
}
export function sound(kind: "order" | "shot" | "produced" | "destroyed"): void {
  if (!enabled) return;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  const oscillator = context.createOscillator(),
    gain = context.createGain();
  const duration =
    kind === "destroyed" ? 0.18 : kind === "produced" ? 0.12 : 0.045;
  const frequency =
    kind === "shot"
      ? 180
      : kind === "destroyed"
        ? 75
        : kind === "produced"
          ? 620
          : 440;
  oscillator.type =
    kind === "shot" || kind === "destroyed" ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(frequency, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(
    frequency * 0.5,
    context.currentTime + duration,
  );
  gain.gain.setValueAtTime(
    kind === "shot" ? 0.025 : 0.045,
    context.currentTime,
  );
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration);
}
