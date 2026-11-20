import { expect, test, type Page } from "@playwright/test";

type Point = { x: number; y: number };

async function screenPoint(page: Page, world: Point): Promise<Point> {
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  return page.evaluate((world) => {
    const game = window.__BAC__!;
    const state = game.snapshot().state;
    const [blue, red] = state.entities.filter(
      (entity) => entity.kind === "headquarters",
    );
    const a = game.screenPoint(blue!.id)!;
    const b = game.screenPoint(red!.id)!;
    const scale = (b.x - a.x) / (red!.x - blue!.x);
    return {
      x: a.x + (world.x - blue!.x) * scale,
      y: a.y + (world.y - blue!.y) * scale,
    };
  }, world);
}

test("expands to a central deposit and receives Harvester deliveries", async ({
  page,
}, testInfo) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  const harvester = await page.evaluate(() => {
    return window
      .__BAC__!.snapshot()
      .state.entities.find(
        (entity) => entity.kind === "harvester" && entity.owner === 0,
      )!.id;
  });
  const worker = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id)!,
    harvester,
  );
  await page.mouse.click(worker.x, worker.y);
  await expect(page.locator("#selection-title")).toHaveText("Harvester");
  await page.getByRole("button", { name: "Fit map" }).click();
  const deposit = await screenPoint(page, { x: 32500, y: 24500 });
  await page.mouse.click(deposit.x, deposit.y, { button: "right" });
  await expect
    .poll(
      () =>
        page.evaluate((id) => {
          const state = window.__BAC__!.snapshot().state;
          const harvester = state.entities.find((entity) => entity.id === id)!;
          return Math.hypot(harvester.x - 32500, harvester.y - 24500);
        }, harvester),
      { timeout: 45000 },
    )
    .toBeLessThan(500);

  const home = await screenPoint(page, { x: 8500, y: 37500 });
  await page.mouse.click(home.x, home.y);
  const build = page.getByRole("button", { name: /Build Refinery/ });
  await build.click();

  const invalid = await screenPoint(page, { x: 14500, y: 37500 });
  await page.mouse.click(invalid.x, invalid.y);
  await expect(page.locator("#message")).toHaveText(
    "Build the Refinery near an active crystal deposit.",
  );
  await expect(build).toHaveAttribute("aria-pressed", "true");

  const site = await screenPoint(page, { x: 32500, y: 23500 });
  await page.mouse.move(site.x, site.y);
  await expect(page.locator("#message")).toHaveText(
    "Left click to build the Refinery.",
  );
  await page.screenshot({
    path: testInfo.outputPath("refinery-placement.png"),
  });
  await page.mouse.click(site.x, site.y);
  await expect(build).toHaveAttribute("aria-pressed", "false");

  const refineryState = () =>
    page.evaluate(() =>
      window
        .__BAC__!.snapshot()
        .state.entities.find((entity) => entity.kind === "refinery"),
    );
  const refinery = await refineryState();
  expect(refinery).toMatchObject({ x: 32500, y: 23500, owner: 0 });
  expect(refinery!.construction).toBeGreaterThan(0);
  await expect
    .poll(async () => (await refineryState())?.construction, {
      timeout: 30000,
    })
    .toBe(0);

  const harvesterScreen = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id)!,
    harvester,
  );
  await page.mouse.click(harvesterScreen.x, harvesterScreen.y);
  await expect(page.locator("#selection-title")).toHaveText("Harvester");
  await page.mouse.click(deposit.x, deposit.y, { button: "right" });

  await expect
    .poll(() =>
      page.evaluate(
        (id) =>
          window
            .__BAC__!.snapshot()
            .state.entities.find((entity) => entity.id === id)?.order,
        harvester,
      ),
    )
    .toMatchObject({ type: "harvest", depositId: 3 });

  // Keep the match running at normal speed and observe the actual delivery.
  await expect
    .poll(
      () =>
        page.evaluate(
          (id) =>
            window
              .__BAC__!.snapshot()
              .state.events.some(
                (event) =>
                  event.type === "delivered" &&
                  event.entityId === id &&
                  event.receiverKind === "refinery" &&
                  event.amount === 100 &&
                  event.to.x === 32500 &&
                  event.to.y === 23500,
              ),
          harvester,
        ),
      { timeout: 55000, intervals: [200] },
    )
    .toBe(true);

  const built = await screenPoint(page, { x: 32500, y: 23500 });
  await page.mouse.click(built.x, built.y);
  await expect(page.locator("#selection-title")).toHaveText("Refinery");
  await expect(page.locator("#selection-description")).toHaveText(
    "Active · accepts crystal deliveries",
  );
  await page.screenshot({ path: testInfo.outputPath("refinery-in-play.png") });
  await expect(
    page.getByRole("button", { name: /Sell Refinery/ }),
  ).toBeEnabled();
  expect(errors).toEqual([]);
});
