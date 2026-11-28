import type { GameState } from "@bac/shared";
import { sound } from "../audio";
import { view } from "../game/session";
import { $ } from "./dom";

/** Must match .restart-flash fade-in / fade-out in main-menu.css (#714). */
const FADE_IN_MS = 450;
const FADE_OUT_MS = 650;
const SAFETY_MS = FADE_IN_MS + FADE_OUT_MS + 200;

type PendingRestart = {
  match: GameState;
  restart: () => void;
  restartRan: boolean;
  timers: ReturnType<typeof setTimeout>[];
};

let pending: PendingRestart | null = null;

/** True while the pause-menu restart effect is in flight; blocks re-confirm. */
export function isRestartFlashPending(): boolean {
  return pending !== null;
}

/** Keeps MatchPanel from showing the pause banner while the effect runs (#717). */
export function restartBannerSuppressed(): boolean {
  return pending !== null;
}

function clearPending(): void {
  if (!pending) return;
  for (const timer of pending.timers) clearTimeout(timer);
  const overlay = $<HTMLElement>("restart-flash");
  overlay.classList.remove("fade-in", "fade-out", "restart-flash-blocking");
  overlay.hidden = true;
  pending = null;
}

function runRestartOnce(): void {
  if (!pending || pending.restartRan) return;
  if (view.state !== pending.match) {
    clearPending();
    return;
  }
  pending.restartRan = true;
  pending.restart();
}

function beginFadeOut(): void {
  const overlay = $<HTMLElement>("restart-flash");
  overlay.classList.remove("fade-in");
  overlay.classList.add("fade-out");
  const endTimer = setTimeout(() => clearPending(), FADE_OUT_MS);
  pending?.timers.push(endTimer);
}

/**
 * Brief full-screen white flash, then runs `restart` at most once. Skipped when
 * the player prefers reduced motion. Pause-menu restart only.
 */
export function playRestartFlash(restart: () => void): void {
  if (pending) return;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    restart();
    return;
  }

  const match = view.state;
  const overlay = $<HTMLElement>("restart-flash");
  pending = {
    match,
    restart,
    restartRan: false,
    timers: [],
  };

  sound("restart-blast");
  overlay.hidden = false;
  overlay.classList.remove("fade-out");
  overlay.classList.remove("fade-in");
  overlay.classList.add("restart-flash-blocking");

  const onFadeInEnd = (event: TransitionEvent) => {
    if (event.target !== overlay || event.propertyName !== "opacity") return;
    overlay.removeEventListener("transitionend", onFadeInEnd);
    runRestartOnce();
    beginFadeOut();
  };

  const onFadeOutEnd = (event: TransitionEvent) => {
    if (event.target !== overlay || event.propertyName !== "opacity") return;
    overlay.removeEventListener("transitionend", onFadeOutEnd);
    clearPending();
  };

  const peakTimer = setTimeout(() => {
    overlay.removeEventListener("transitionend", onFadeInEnd);
    runRestartOnce();
    if (pending) beginFadeOut();
  }, FADE_IN_MS);
  pending.timers.push(peakTimer);

  const safetyTimer = setTimeout(() => {
    runRestartOnce();
    clearPending();
  }, SAFETY_MS);
  pending.timers.push(safetyTimer);

  requestAnimationFrame(() => {
    overlay.classList.add("fade-in");
    overlay.addEventListener("transitionend", onFadeInEnd);
    overlay.addEventListener("transitionend", onFadeOutEnd);
  });
}

/** Test-only cleanup. */
export function resetRestartFlashForTests(): void {
  clearPending();
}
