import { expect, test } from "@playwright/test";

test("new units and buildings paint both team portraits through the shared fallback", async ({
  page,
}) => {
  await page.goto("/");
  const portraits = await page.evaluate(async () => {
    const path = "/src/art/portraits.ts";
    const { drawPortrait } = await import(/* @vite-ignore */ path);
    const scene = {
      textures: { exists: () => false },
    } as unknown as Parameters<typeof drawPortrait>[0];
    return (["flame-trooper", "cryo-trooper", "repair-depot"] as const).flatMap(
      (kind) =>
        ([0, 1] as const).map((owner) => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 128;
          const painted = drawPortrait(scene, kind, owner, canvas);
          const pixels = canvas
            .getContext("2d")!
            .getImageData(0, 0, canvas.width, canvas.height).data;
          let opaque = 0;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i]! > 0) opaque++;
          }
          return { kind, owner, painted, opaque };
        }),
    );
  });
  for (const portrait of portraits) {
    expect(portrait.painted).toBe(true);
    expect(portrait.opaque).toBeGreaterThan(0);
  }
});
