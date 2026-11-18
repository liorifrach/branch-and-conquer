import { expect, test, type Page } from "@playwright/test";

const palette = { friendly: [198, 239, 255], opponent: [255, 221, 171] };

function minimapTeamCenters(page: Page) {
  return page.evaluate(() => {
    const { state } = window.__BAC__!.snapshot();
    const canvas = document.querySelector<HTMLCanvasElement>("#minimap")!;
    const context = canvas.getContext("2d")!;
    const toPixel = canvas.width / (state.map.width * 1000);
    return state.entities
      .filter((entity) => entity.kind === "headquarters")
      .sort((a, b) => a.owner - b.owner)
      .map(({ x, y }) =>
        [...context.getImageData(x * toPixel, y * toPixel, 1, 1).data].slice(
          0,
          3,
        ),
      );
  });
}

async function battlefieldMarkerPixels(page: Page) {
  const png = await page.locator("#game canvas").screenshot();
  return page.evaluate(
    async ({ data, palette }) => {
      const image = await createImageBitmap(
        new Blob([new Uint8Array(data)], { type: "image/png" }),
      );
      const context = new OffscreenCanvas(image.width, image.height).getContext(
        "2d",
      )!;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      let friendly = 0;
      let opponent = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (
          palette.friendly.every((channel, n) => channel === pixels[index + n])
        )
          friendly++;
        if (
          palette.opponent.every((channel, n) => channel === pixels[index + n])
        )
          opponent++;
      }
      return { friendly, opponent };
    },
    { data: [...png], palette },
  );
}

test("the paused minimap and battlefield use the persistent team marker setting", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  await page.locator("#game").hover();
  await page.mouse.wheel(0, 800);
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
  await page.getByRole("button", { name: /^Pause/ }).click();
  const tick = await page.evaluate(() => window.__BAC__!.snapshot().state.tick);
  const colors = [palette.friendly, palette.opponent];
  expect(await minimapTeamCenters(page)).not.toEqual(colors);

  await page.locator("#pause-settings").click();
  const marks = page.getByRole("checkbox", {
    name: "High-contrast team markers",
  });
  await expect(marks).not.toBeChecked();
  await expect(marks).toHaveAccessibleDescription(
    "Circle for your forces. Diamond for the opponent.",
  );
  await marks.focus();
  await page.keyboard.press("Space");
  await expect(marks).toBeChecked();
  await expect.poll(() => minimapTeamCenters(page)).toEqual(colors);
  expect(await page.evaluate(() => window.__BAC__!.snapshot().state.tick)).toBe(
    tick,
  );
  await marks.uncheck();
  await expect.poll(() => minimapTeamCenters(page)).not.toEqual(colors);
  await marks.check();
  await page.getByRole("button", { name: /^Done/ }).click();
  await page.getByRole("button", { name: /^Resume/ }).click();
  await expect
    .poll(async () => {
      const { friendly, opponent } = await battlefieldMarkerPixels(page);
      return Math.min(friendly, opponent);
    })
    .toBeGreaterThan(20);

  await page.screenshot({ path: test.info().outputPath("team-markers.png") });
  await page.addStyleTag({
    content: "#game canvas, #minimap { filter: grayscale(1) }",
  });
  await page.screenshot({
    path: test.info().outputPath("team-markers-grayscale.png"),
  });
  await page.reload();
  await page.locator("#menu-settings").click();
  await expect(marks).toBeChecked();
});
