import { expect, test } from "vitest";
import { PRODUCTION_SHORTCUTS } from "../../apps/web/src/input/action-shortcuts";
import { keyShortcuts } from "../../apps/web/src/ui/key-hint";
import { productionButtons } from "../../apps/web/src/ui/production-buttons";

test("keyShortcuts names the key for assistive technology (#476)", () => {
  expect(keyShortcuts("R")).toBe(' aria-keyshortcuts="R"');
  expect(keyShortcuts("Space")).toBe(' aria-keyshortcuts="Space"');
});

test("each production tile with a shortcut exposes the key its hint shows", () => {
  const markup = productionButtons();
  for (const [kind, key] of Object.entries(PRODUCTION_SHORTCUTS)) {
    const tile = markup
      .split('<button class="production-button"')
      .find((part) => part.startsWith(` id="produce-${kind}"`))!;
    expect(tile, kind).toContain(`aria-keyshortcuts="${key}"`);
    expect(tile, kind).toContain(`>${key}</kbd>`);
  }
});

test("tiles without a shortcut do not claim one", () => {
  const withoutKey = productionButtons()
    .split('<button class="production-button"')
    .slice(1)
    .filter((tile) => !tile.includes("<kbd"));
  expect(withoutKey.length).toBeGreaterThan(0);
  for (const tile of withoutKey)
    expect(tile).not.toContain("aria-keyshortcuts");
});
