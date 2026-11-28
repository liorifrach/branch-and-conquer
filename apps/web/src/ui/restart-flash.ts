import type { GameState } from "@bac/shared";
import { sound } from "../audio";
import { view } from "../game/session";
import { $ } from "./dom";

/** Must match .restart-flash fade-in / fade-out in main-menu.css (#714). */
const FADE_IN_MS = 450;
const FADE_OUT_MS = 650;
const SAFETY_MS = FADE_IN_MS + FADE_OUT_MS + 200;

type FlashRun = {
  id: number;
  match: GameState;
  restart: () => void;
  restartRan: boolean;
  timers: ReturnType<typeof setTimeout>[];
  onFadeInEnd: ((event: TransitionEvent) => void) | null;
  onFadeOutEnd: ((event: TransitionEvent) => void) | null;
  rafId: number | null;
};

let pending: FlashRun | null = null;
let nextRunId = 1;

/** True while the pause-menu restart effect is in flight; blocks re-confirm. */
export function isRestartFlashPending(): boolean {
  return pending !== null;
}

/** Keeps MatchPanel from showing the pause banner while the effect runs (#717). */
export function restartBannerSuppressed(): boolean {
  return pending !== null;
}

function disposeOverlay(overlay: HTMLElement): void {
  overlay.classList.remove("fade-in", "fade-out", "restart-flash-blocking");
  overlay.style.removeProperty("opacity");
  overlay.setAttribute("aria-hidden", "true");
  overlay.hidden = true;
}

function detachListeners(run: FlashRun, overlay: HTMLElement): void {
  if (run.onFadeInEnd) {
    overlay.removeEventListener("transitionend", run.onFadeInEnd);
    run.onFadeInEnd = null;
  }
  if (run.onFadeOutEnd) {
    overlay.removeEventListener("transitionend", run.onFadeOutEnd);
    run.onFadeOutEnd = null;
  }
}

function finishRun(runId: number): void {
  if (!pending || pending.id !== runId) return;
  const run = pending;
  const overlay = $<HTMLElement>("restart-flash");
  for (const timer of run.timers) clearTimeout(timer);
  if (run.rafId !== null) cancelAnimationFrame(run.rafId);
  detachListeners(run, overlay);
  disposeOverlay(overlay);
  pending = null;
}

function runRestartOnce(runId: number): void {
  if (!pending || pending.id !== runId || pending.restartRan) return;
  if (view.state !== pending.match) {
    finishRun(runId);
    return;
  }
  pending.restartRan = true;
  pending.restart();
}

function beginFadeOut(runId: number): void {
  if (!pending || pending.id !== runId) return;
  const overlay = $<HTMLElement>("restart-flash");
  const run = pending;
  detachListeners(run, overlay);
  overlay.classList.remove("fade-in");
  overlay.classList.add("fade-out");

  const onFadeOutEnd = (event: TransitionEvent) => {
    if (event.target !== overlay || event.propertyName !== "opacity") return;
    if (!pending || pending.id !== runId) return;
    finishRun(runId);
  };
  run.onFadeOutEnd = onFadeOutEnd;
  overlay.addEventListener("transitionend", onFadeOutEnd);

  const endTimer = setTimeout(() => finishRun(runId), FADE_OUT_MS);
  run.timers.push(endTimer);
}

function scheduleFlashTimers(runId: number, overlay: HTMLElement): void {
  if (!pending || pending.id !== runId) return;
  const run = pending;

  const peakTimer = setTimeout(() => {
    if (!pending || pending.id !== runId) return;
    if (pending.onFadeInEnd) {
      overlay.removeEventListener("transitionend", pending.onFadeInEnd);
      pending.onFadeInEnd = null;
    }
    runRestartOnce(runId);
    beginFadeOut(runId);
  }, FADE_IN_MS);
  run.timers.push(peakTimer);

  const safetyTimer = setTimeout(() => {
    if (!pending || pending.id !== runId) return;
    runRestartOnce(runId);
    finishRun(runId);
  }, SAFETY_MS);
  run.timers.push(safetyTimer);
}

function beginFadeIn(runId: number, overlay: HTMLElement): void {
  if (!pending || pending.id !== runId) return;
  const run = pending;
  overlay.classList.add("fade-in");

  const onFadeInEnd = (event: TransitionEvent) => {
    if (event.target !== overlay || event.propertyName !== "opacity") return;
    if (!pending || pending.id !== runId) return;
    if (pending.onFadeInEnd) {
      overlay.removeEventListener("transitionend", pending.onFadeInEnd);
      pending.onFadeInEnd = null;
    }
    runRestartOnce(runId);
    beginFadeOut(runId);
  };
  run.onFadeInEnd = onFadeInEnd;
  overlay.addEventListener("transitionend", onFadeInEnd);
  scheduleFlashTimers(runId, overlay);
}

/**
 * Brief full-screen white flash, then runs `restart` at most once. Pause-menu
 * restart only (#714).
 */
export function playRestartFlash(restart: () => void): void {
  if (pending) return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (reducedMotion) {
    sound("restart-blast");
    restart();
    return;
  }

  const match = view.state;
  const overlay = $<HTMLElement>("restart-flash");
  const runId = nextRunId++;
  pending = {
    id: runId,
    match,
    restart,
    restartRan: false,
    timers: [],
    onFadeInEnd: null,
    onFadeOutEnd: null,
    rafId: null,
  };

  sound("restart-blast");
  overlay.classList.remove("fade-out", "fade-in");
  overlay.style.opacity = "0";
  overlay.setAttribute("aria-hidden", "false");
  overlay.hidden = false;
  overlay.classList.add("restart-flash-blocking");
  // Paint one frame at opacity 0 after leaving [hidden] before targeting opacity 1.
  void overlay.getBoundingClientRect();
  void getComputedStyle(overlay).opacity;

  pending.rafId = requestAnimationFrame(() => {
    if (!pending || pending.id !== runId) return;
    pending.rafId = requestAnimationFrame(() => {
      if (!pending || pending.id !== runId) return;
      pending.rafId = null;
      overlay.style.removeProperty("opacity");
      beginFadeIn(runId, overlay);
    });
  });
}

/** Test-only cleanup. */
export function resetRestartFlashForTests(): void {
  if (!pending) return;
  finishRun(pending.id);
  nextRunId = 1;
}
