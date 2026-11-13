/**
 * Keyboard focus on interface controls.
 *
 * A focused button that is hidden or disabled keeps keyboard focus until the
 * browser's focus fixup moves it to the page, which Chromium does a few
 * milliseconds later (3–23 ms measured after Start hid itself, issue #31).
 * A key pressed in that window still targets the control, and Enter or Space
 * would activate it again. These helpers treat such a control as stale.
 */

/**
 * The button, disclosure summary or dialog that a key event's target belongs
 * to, if any. These handle Space and Enter natively. Links and form inputs are
 * not included: the page has none outside dialogs.
 */
export function focusedControl(target: EventTarget | null): HTMLElement | null {
  return (
    (target as HTMLElement | null)?.closest?.("button,summary,dialog") ?? null
  );
}

/** A control can take native activation only while enabled and rendered. */
export function isUsable(control: HTMLElement): boolean {
  if (control instanceof HTMLButtonElement && control.disabled) return false;
  return control.checkVisibility();
}

/**
 * Drops Enter on a stale focused control and moves focus to the page. Runs in
 * the capture phase, before any other handler or the native activation.
 * Space is handled by the battlefield's Space shortcut instead, so that the
 * press still counts as a pause toggle.
 */
export function guardStaleFocus(doc: Document): void {
  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter") return;
      const control = focusedControl(event.target);
      if (!control || isUsable(control)) return;
      event.preventDefault();
      (event.target as HTMLElement).blur();
    },
    true,
  );
}
