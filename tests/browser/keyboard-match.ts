import { expect, type Page } from "@playwright/test";

/**
 * Under SwiftShader WebGL, the first unit selection of a match blocks the main
 * thread for several seconds while the selection portrait is read back with
 * `toDataURL` (2.6 s at 1366×768 and 7.2 s at 1920×1080 in a CPU profile on
 * the two-CPU container). Interface timers cannot run meanwhile, so interface
 * assertions in keyboard tests allow for it.
 */
export const ui = expect.configure({ timeout: 15000 });

/** Opens the page and collects uncaught page errors. */
export async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  return errors;
}

/** Starts a skirmish with the three starting Sentinels selected. */
export async function startMatch(page: Page): Promise<string[]> {
  const errors = await openGame(page);
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);
  await page.getByRole("button", { name: "Select combat units" }).click();
  await expect
    .poll(() => page.evaluate(() => window.__BAC__!.snapshot().selected.length))
    .toBe(3);
  return errors;
}

/** Reads browser interface state that the snapshot hook does not expose. */
export function viewFlags(page: Page) {
  return page.evaluate(async () => {
    const session = "/src/game/session.ts";
    const { view } = await import(/* @vite-ignore */ session);
    return {
      paused: view.paused as boolean,
      attackMode: view.attackMode as boolean,
    };
  });
}
