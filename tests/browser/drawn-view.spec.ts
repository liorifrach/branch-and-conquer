import { expect, test } from "@playwright/test";

test("drawn-view readiness rejects pending native minimap/zoom input and accepts rendered no-ops", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());

  // Observe inside the native input handlers, before another frame can hide
  // the stale worldView. These listeners do not change input or render state.
  await page.evaluate(async () => {
    const path = "/src/game/create-renderer.ts";
    const { battle } = (await import(
      path
    )) as typeof import("../../apps/web/src/game/create-renderer");
    const probe = {
      minimap: null as boolean | null,
      zoom: null as boolean | null,
    };
    (window as Window & { drawnProbe?: typeof probe }).drawnProbe = probe;
    document.querySelector("#minimap")!.addEventListener(
      "pointerdown",
      () => {
        probe.minimap = window.__BAC__!.viewDrawn();
      },
      { once: true },
    );
    battle.input.once("wheel", () => {
      probe.zoom = window.__BAC__!.viewDrawn();
    });
  });
  await page.locator("#minimap").click({ position: { x: 10, y: 10 } });
  expect(
    await page.evaluate(
      () =>
        (window as Window & { drawnProbe?: { minimap: boolean } }).drawnProbe!
          .minimap,
    ),
  ).toBe(false);
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
  await page.screenshot({ path: testInfo.outputPath("drawn-minimap.png") });
  await page.locator("#game").hover();
  await page.mouse.wheel(0, -200);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as Window & { drawnProbe?: { zoom: boolean | null } })
            .drawnProbe!.zoom,
      ),
    )
    .toBe(false);
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());

  await page.screenshot({ path: testInfo.outputPath("drawn-zoom.png") });
  const centered = await page.evaluate(async () => {
    const path = "/src/game/create-renderer.ts";
    const { battle } = (await import(
      path
    )) as typeof import("../../apps/web/src/game/create-renderer");
    battle.camera.centerOnScreenPoint(battle.camera.center());
    return window.__BAC__!.viewDrawn();
  });
  expect(centered).toBe(true);
  await page.locator("#minimap").click({ position: { x: 1, y: 1 } });
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
  const clamped = await page.evaluate(async () => {
    const path = "/src/game/create-renderer.ts";
    const { battle } = (await import(
      path
    )) as typeof import("../../apps/web/src/game/create-renderer");
    battle.camera.centerOnScreenPoint({ x: -1e6, y: -1e6 });
    return window.__BAC__!.viewDrawn();
  });
  expect(clamped).toBe(true);
});
