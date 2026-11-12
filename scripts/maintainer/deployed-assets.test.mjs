import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  symlinkSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  deploymentManifest,
  waitForDeploymentAssets,
} from "./deployed-assets.mjs";

const revision = "a".repeat(40);
function fixture(t) {
  const work = mkdtempSync(join(tmpdir(), "bac-deployment-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const dist = join(work, "apps/web/dist");
  mkdirSync(join(dist, "assets"), { recursive: true });
  const files = new Map([
    ["/", '<script src="/assets/current.js"></script>'],
    ["/build-info.json", JSON.stringify({ revision })],
    ["/assets/current.js", "current verified code"],
  ]);
  for (const [path, body] of files)
    writeFileSync(
      join(dist, path === "/" ? "index.html" : path.slice(1)),
      body,
    );
  return { work, dist, files, manifest: deploymentManifest(work, revision) };
}
const options = (fetcher, attempts = 2) => ({
  fetcher,
  attempts,
  pauseMs: 0,
  wait: async () => {},
});

test("plain entry page, metadata and assets must match, without cache-busting", async (t) => {
  const f = fixture(t),
    urls = [];
  await waitForDeploymentAssets(
    "https://game.example/",
    f.manifest,
    options(async (url) => {
      urls.push(url.href);
      assert.equal(url.search, "");
      return new Response(f.files.get(url.pathname));
    }),
  );
  assert.equal(urls.length, f.files.size * 2);
  assert.ok(urls.includes("https://game.example/"));
  assert.ok(urls.includes("https://game.example/build-info.json"));
});

for (const [name, path, body, status] of [
  [
    "old HTML with otherwise current assets",
    "/",
    '<script src="/assets/old.js"></script>',
    200,
  ],
  [
    "stale plain metadata",
    "/build-info.json",
    JSON.stringify({ revision: "b".repeat(40) }),
    200,
  ],
  ["missing JavaScript", "/assets/current.js", "", 404],
  [
    "wrong JavaScript bytes",
    "/assets/current.js",
    "different verified cod",
    200,
  ],
  ["oversized asset", "/assets/current.js", "x".repeat(100), 200],
])
  test(name + " cannot pass preflight", async (t) => {
    const f = fixture(t);
    await assert.rejects(
      waitForDeploymentAssets(
        "https://game.example/",
        f.manifest,
        options(
          async (url) =>
            new Response(
              url.pathname === path ? body : f.files.get(url.pathname),
              { status: url.pathname === path ? status : 200 },
            ),
        ),
      ),
      /did not converge/,
    );
  });

test("convergence is bounded and requires consecutive complete observations", async (t) => {
  const f = fixture(t);
  let round = 0,
    waits = 0;
  const changes = [false, true, false, true, true];
  await waitForDeploymentAssets("https://game.example/", f.manifest, {
    ...options(
      async (url) =>
        new Response(
          url.pathname === "/" && !changes[round]
            ? "old"
            : f.files.get(url.pathname),
        ),
      5,
    ),
    wait: async () => {
      round++;
      waits++;
    },
  });
  assert.equal(waits, 4);
  let calls = 0;
  await assert.rejects(
    waitForDeploymentAssets(
      "https://game.example/",
      f.manifest,
      options(async () => {
        calls++;
        throw new Error("network unavailable");
      }, 3),
    ),
    /did not converge/,
  );
  assert.equal(calls, f.files.size * 3);
});

test("manifest refuses a wrong revision, escaped assets and a symlinked build", (t) => {
  const f = fixture(t);
  assert.throws(
    () => deploymentManifest(f.work, "b".repeat(40)),
    /revision mismatch/,
  );
  symlinkSync(join(f.work, "private"), join(f.dist, "assets/link.js"));
  assert.throws(() => deploymentManifest(f.work, revision), /symlinks/);
  rmSync(join(f.dist, "assets/link.js"));
  rmSync(f.dist, { recursive: true });
  mkdirSync(join(f.work, "outside"));
  symlinkSync(join(f.work, "outside"), f.dist, "dir");
  assert.throws(
    () => deploymentManifest(f.work, revision),
    /regular directory/,
  );
});
