import { expect, test, type Page } from "@playwright/test";

// The production menu is a grid of tiles with one detail line under it
// (#155). These tests check that the whole menu and the queue fit in the
// sidebar without scrolling, that the detail line follows the pointer and
// keyboard focus and explains a blocked unit, and that a tile still queues
// its unit.

const KINDS = ["soldier", "tank", "shielded-sentinel", "harvester", "medic"];

async function start(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  await expect(page.locator("#produce-soldier")).toBeEnabled();
}

test("every production tile and the queue fit in the sidebar without scrolling", async ({
  page,
}) => {
  await start(page);
  const sidebar = page.locator(".sidebar");
  expect(await sidebar.evaluate((e) => e.scrollTop)).toBe(0);
  const frame = (await sidebar.boundingBox())!;
  const boxes = [];
  for (const kind of KINDS) {
    const tile = page.locator(`#produce-${kind}`);
    await expect(tile).toBeVisible();
    boxes.push((await tile.boundingBox())!);
  }
  const queue = (await page.locator(".queue-heading").boundingBox())!;
  for (const box of [...boxes, queue]) {
    expect(box.y).toBeGreaterThanOrEqual(frame.y);
    expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
  }
  // Three tiles per row, all the same size, in content order.
  const [a, b, c, d, e] = boxes as [
    (typeof boxes)[0],
    (typeof boxes)[0],
    (typeof boxes)[0],
    (typeof boxes)[0],
    (typeof boxes)[0],
  ];
  expect(b.y).toBeCloseTo(a.y, 0);
  expect(c.y).toBeCloseTo(a.y, 0);
  expect(a.x).toBeLessThan(b.x);
  expect(b.x).toBeLessThan(c.x);
  expect(d.y).toBeGreaterThan(a.y + a.height - 1);
  expect(e.y).toBeCloseTo(d.y, 0);
  expect(d.x).toBeCloseTo(a.x, 0);
  for (const box of boxes) {
    expect(box.width).toBeCloseTo(a.width, 0);
    expect(box.height).toBeCloseTo(a.height, 0);
  }
  // A tile carries the name, the cost and the build time, not a sentence.
  const tank = page.locator("#produce-tank");
  await expect(tank).toContainText("Tank");
  await expect(tank).toContainText("◆ 300");
  await expect(tank).toContainText("15 sec");
  await expect(tank).not.toContainText("Heavy armored unit");
});

test("the detail line follows the pointer and explains a blocked unit", async ({
  page,
}) => {
  await start(page);
  const detail = page.locator("#production-detail");
  await expect(detail).toHaveText("Point at a unit for details.");
  await page.locator("#produce-tank").hover();
  await expect(detail).toHaveText("Tank Heavy armored unit");
  await page.locator("#produce-harvester").hover();
  await expect(detail).toHaveText("Harvester Resource collection");

  // Spend the starting 360 credits: a Harvester (220) and a Sentinel (90)
  // leave 50, so no unit is affordable.
  await page.locator("#produce-harvester").click();
  await page.locator("#produce-soldier").click();
  await expect(page.locator("#produce-soldier")).toBeDisabled();
  // A disabled tile still shows its details, with the reason, and the
  // reason stays on the tile for assistive technology.
  await page.locator("#produce-soldier").hover({ force: true });
  await expect(detail).toHaveText(
    "Sentinel Basic combat unitNot enough credits.",
  );
  await expect(page.locator("#production-detail em")).toHaveText(
    "Not enough credits.",
  );
  await expect(page.locator("#produce-soldier")).toHaveAttribute(
    "aria-description",
    "Basic combat unit. Not enough credits.",
  );
  await expect(page.locator("#unavailable-soldier")).toHaveText(
    "Not enough credits.",
  );
  // Leaving the grid clears the line.
  await page.locator("#selection-title").hover();
  await expect(detail).toHaveText("Point at a unit for details.");
});

test("keyboard focus shows a tile's details and Enter queues it", async ({
  page,
}) => {
  await start(page);
  const detail = page.locator("#production-detail");
  await page.locator("#produce-soldier").focus();
  await expect(detail).toHaveText("Sentinel Basic combat unit");
  await expect(page.locator("#produce-soldier")).toHaveAttribute(
    "aria-description",
    "Basic combat unit",
  );
  await page.keyboard.press("Tab");
  await expect(page.locator("#produce-tank")).toBeFocused();
  await expect(detail).toHaveText("Tank Heavy armored unit");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#queue-count")).toHaveText("1 / 5");
  await expect(page.locator("#queue")).toContainText("Sentinel");
  expect(
    await page.evaluate(
      () => window.__BAC__!.snapshot().state.players[0]!.credits,
    ),
  ).toBe(270);
});
