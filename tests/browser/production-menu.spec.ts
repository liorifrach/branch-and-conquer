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
  await expect(detail).toHaveText("Point or tab to a unit for details.");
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
  // Away from the grid, the line still says why units are blocked, so a
  // reason never depends on hovering a tile. Every unit shares this one, so
  // it is said once.
  await page.locator("#selection-title").hover();
  await expect(detail).toHaveText("Not enough credits.");

  // Income makes a Sentinel affordable again: its tile is enabled, the
  // reason leaves the line, and it is reachable from the keyboard.
  await page.evaluate(async () => {
    const session = "/src/game/session.ts";
    const { view } = await import(/* @vite-ignore */ session);
    view.state.players[0].credits += 50;
  });
  await expect(page.locator("#produce-soldier")).toBeEnabled();
  // Now only the others are blocked, and the line names them.
  await expect(detail).toHaveText(
    "Tank, Shielded Sentinel, Harvester, Medic: Not enough credits.",
  );
  await page.locator("#produce-soldier").focus();
  await expect(page.locator("#produce-soldier")).toBeFocused();
  await expect(detail).toHaveText("Sentinel Basic combat unit");
});

test("keyboard focus shows a tile's details and Enter queues it", async ({
  page,
}) => {
  await start(page);
  const detail = page.locator("#production-detail");
  // The review's case: hover Sentinel and leave the pointer there, focus
  // Sentinel, then Tab to Tank. The focused tile is shown; moving the
  // pointer again shows the tile under it.
  await page.locator("#produce-soldier").hover();
  await expect(detail).toHaveText("Sentinel Basic combat unit");
  await page.locator("#produce-soldier").focus();
  await expect(detail).toHaveText("Sentinel Basic combat unit");
  await expect(page.locator("#produce-soldier")).toHaveAttribute(
    "aria-description",
    "Basic combat unit",
  );
  await page.keyboard.press("Tab");
  await expect(page.locator("#produce-tank")).toBeFocused();
  await expect(detail).toHaveText("Tank Heavy armored unit");
  const harvester = (await page.locator("#produce-harvester").boundingBox())!;
  await page.mouse.move(harvester.x + 10, harvester.y + 10);
  await expect(detail).toHaveText("Harvester Resource collection");
  await page.keyboard.press("Tab");
  await expect(detail).toHaveText(/^Shielded Sentinel /);
  await page.keyboard.press("Shift+Tab");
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

test("with the headquarters selected and a full queue, the grid stays whole and the sidebar scrolls to the rest", async ({
  page,
}) => {
  await start(page);
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  await expect(page.locator("#airstrike")).toBeVisible();
  await page.evaluate(async () => {
    const session = "/src/game/session.ts";
    const { view } = await import(/* @vite-ignore */ session);
    view.state.players[0].credits = 2000;
  });
  for (const kind of [
    "soldier",
    "tank",
    "medic",
    "harvester",
    "shielded-sentinel",
  ])
    await page.locator(`#produce-${kind}`).click();
  await expect(page.locator("#queue-count")).toHaveText("5 / 5");
  await expect(page.locator("#queue .queue-item")).toHaveCount(5);
  // A full queue blocks every tile with the same reason, said once.
  await expect(page.locator("#production-detail")).toHaveText(/queue/i);
  // The grid keeps its two rows of three; each tile is whole on screen when
  // scrolled to, and the queue and Cancel are reachable by scrolling.
  const tiles = page.locator(".production-button");
  await expect(tiles).toHaveCount(5);
  const first = (await tiles.nth(0).boundingBox())!;
  for (let i = 1; i < 5; i++) {
    const box = (await tiles.nth(i).boundingBox())!;
    expect(box.height).toBeCloseTo(first.height, 0);
  }
  const cancel = page.locator("#cancel-production");
  await cancel.scrollIntoViewIfNeeded();
  await expect(cancel).toBeInViewport();
  await cancel.click();
  await expect(page.locator("#queue-count")).toHaveText("4 / 5");
});
