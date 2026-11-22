import { expect, test, type Page, type TestInfo } from "@playwright/test";

interface Rect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}
interface Layout {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  overlay: Rect;
  card: Rect;
  controls: { name: string; rect: Rect }[];
}

/** Opens the main menu and waits until its card is laid out with final fonts. */
async function openMenu(page: Page) {
  await page.goto("/");
  await expect(page.locator("#start-screen .start-card")).toBeVisible();
  await expect(page.locator("#start")).toBeEnabled();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Overlay scroll metrics plus the rects of every visible control, as loaded. */
const menuLayout = (page: Page): Promise<Layout> =>
  page.locator("#start-screen").evaluate((overlay) => {
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        left: box.left,
        right: box.right,
      };
    };
    const controls = [
      ...overlay.querySelectorAll<HTMLElement>(
        "button, select, .start-footnote",
      ),
    ]
      .filter((element) => element.checkVisibility())
      .map((element) => ({
        name: `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : `.${element.className}`} "${element.innerText.trim().split("\n")[0]}"`,
        rect: rect(element),
      }));
    return {
      scrollTop: overlay.scrollTop,
      scrollHeight: overlay.scrollHeight,
      clientHeight: overlay.clientHeight,
      overlay: rect(overlay),
      card: rect(overlay.querySelector(".start-card")!),
      controls,
    };
  });

/** Every menu control is fully visible on load, without scrolling. */
async function expectMenuFits(page: Page, info: TestInfo, name: string) {
  const viewport = page.viewportSize()!;
  const where = `viewport ${viewport.width}x${viewport.height}`;
  const layout = await menuLayout(page);
  await page.screenshot({ path: info.outputPath(name) });

  // Guard against a silently empty selector match.
  const names = layout.controls.map((control) => control.name).join(", ");
  for (const id of [
    "difficulty-normal",
    "battlefield-choice",
    "start",
    "start-tutorial",
    "menu-almanac",
  ])
    expect(names, `#${id} visible (${where})`).toContain(`#${id}`);
  expect(names, `footnote visible (${where})`).toContain(".start-footnote");

  // List every clipped control at once so a failure names all of them.
  const visible = layout.overlay;
  const clipped = layout.controls
    .filter(
      ({ rect }) =>
        rect.top < visible.top - 0.5 ||
        rect.bottom > visible.bottom + 0.5 ||
        rect.left < visible.left - 0.5 ||
        rect.right > visible.right + 0.5,
    )
    .map(({ name: control, rect }) => `${control} ${JSON.stringify(rect)}`);
  expect
    .soft(
      clipped,
      `controls outside #start-screen ${JSON.stringify(visible)} (${where})`,
    )
    .toEqual([]);

  expect.soft(layout.scrollTop, `#start-screen scrollTop (${where})`).toBe(0);
  expect
    .soft(
      layout.scrollHeight,
      `#start-screen scrollHeight ${layout.scrollHeight} > clientHeight ${layout.clientHeight} (${where})`,
    )
    .toBeLessThanOrEqual(layout.clientHeight);

  // The card keeps a visible gap below the topbar instead of touching it.
  expect(
    layout.card.top,
    `card top ${layout.card.top} below overlay top ${visible.top} (${where})`,
  ).toBeGreaterThanOrEqual(visible.top + 4);
}

test("main menu fits the configured viewport without scrolling", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openMenu(page);
  const { width, height } = page.viewportSize()!;
  await expectMenuFits(page, info, `main-menu-${width}x${height}.png`);
  expect(errors).toEqual([]);
});

test("main menu fits a short 1440x700 laptop viewport without scrolling", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "One short-viewport run covers this case.",
  );
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 700 });
  await openMenu(page);
  await expectMenuFits(page, info, "main-menu-1440x700.png");
  expect(errors).toEqual([]);
});
