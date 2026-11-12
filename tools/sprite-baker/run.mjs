// Bakes tools/sprite-baker/models/soldier.glb into directional sprite sheets.
// Usage: node tools/sprite-baker/run.mjs [--variant=B] [--pitch=55] [--forward=0]
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")),
);
const variant = args.variant ?? "E";
const require = createRequire(import.meta.url);
// require.resolve("three") is .../three/build/three.cjs
const draco = path.join(
  path.dirname(require.resolve("three")),
  "../examples/jsm/libs/draco/gltf/",
);

const server = await createServer({
  root: here,
  configFile: false,
  logLevel: "warn",
  server: { port: 5180, strictPort: true, fs: { allow: [repo] } },
});
await server.listen();
const browser = await chromium.launch({
  args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  const query = new URLSearchParams({
    draco: `/@fs${draco}`,
    pitch: args.pitch ?? "55",
    forward: args.forward ?? "0",
  });
  await page.goto(`http://localhost:5180/?${query}`);
  await page.waitForFunction(() => typeof window.bake === "function");
  const started = Date.now();
  const result = await page.evaluate(() => window.bake());
  const png = (dataUrl) => Buffer.from(dataUrl.split(",")[1], "base64");
  const review = path.join(repo, "output/sprite-baker");
  const game = path.join(repo, "apps/web/src/art/units3d");
  await mkdir(review, { recursive: true });
  await mkdir(game, { recursive: true });
  await writeFile(path.join(review, "contact-sheet.png"), png(result.contact));
  for (const [i, data] of Object.entries(result.debug))
    await writeFile(path.join(review, `debug-frame-${i}.png`), png(data));
  for (const team of [0, 1]) {
    const data = png(result.sheets[`${variant}${team}`]);
    await writeFile(path.join(game, `soldier-${team}.png`), data);
    console.log(`soldier-${team}.png ${(data.length / 1024).toFixed(0)} KB`);
  }
  console.log(
    JSON.stringify({
      variant,
      seconds: (Date.now() - started) / 1000,
      triangles: result.triangles,
      frame: result.frame,
      directions: result.directions,
      origin: result.origin,
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
