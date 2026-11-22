import type { Page } from "@playwright/test";

/**
 * Staged fixture, not gameplay: marks the whole battlefield as explored by
 * the player and keeps it in its sight, as if its scouts stood everywhere.
 * Click-targeting cases use it so enemies are drawn and clickable without a
 * long scouting trip; `fog-of-war.spec.ts` and `live-sight.spec.ts` cover
 * sight itself.
 *
 * Sight is otherwise rebuilt every tick from where units stand (#358), so
 * this also asks the development hook to keep explored ground in sight
 * after every tick, for the rest of the page's life.
 */
export async function exploreBattlefield(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // The root-relative session module works from any checkout.
    const session = "/src/game/session.ts";
    const { view } = (await import(/* @vite-ignore */ session)) as {
      view: { state: { explored: number[][]; visible: number[][] } };
    };
    view.state.explored[0]!.fill(1);
    view.state.visible[0]!.fill(1);
    window.__BAC__!.keepExploredInSight();
    // `viewDrawn` only follows the camera. Wait until two frames have been
    // rendered, so drawing everything newly revealed (the shroud, crystals
    // and enemy sprites) is finished before the caller measures or clicks.
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
}
