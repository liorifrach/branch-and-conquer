import { sound } from "../audio";
import { $ } from "./dom";

/**
 * Brief full-screen white flash, then runs `restart`. Skipped when the player
 * prefers reduced motion. Pause-menu restart only; does not touch simulation.
 */
export function playRestartFlash(restart: () => void): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    restart();
    return;
  }

  sound("restart-blast");

  const overlay = $<HTMLElement>("restart-flash");
  overlay.hidden = false;
  overlay.classList.remove("fade-out");
  overlay.classList.remove("fade-in");

  const finishOut = (event: TransitionEvent) => {
    if (event.target !== overlay || event.propertyName !== "opacity") return;
    overlay.removeEventListener("transitionend", finishOut);
    overlay.classList.remove("fade-out");
    overlay.hidden = true;
  };

  const peak = (event: TransitionEvent) => {
    if (event.target !== overlay || event.propertyName !== "opacity") return;
    overlay.removeEventListener("transitionend", peak);
    restart();
    overlay.classList.remove("fade-in");
    overlay.classList.add("fade-out");
    overlay.addEventListener("transitionend", finishOut);
  };

  requestAnimationFrame(() => {
    overlay.classList.add("fade-in");
    overlay.addEventListener("transitionend", peak);
  });
}
