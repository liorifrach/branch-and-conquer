import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pruneSnapshots } from "./retention.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "bac-retention-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const runs = join(root, "runs");
  mkdirSync(runs);
  function run(char, passed = true, day = 1) {
    const sha = char.repeat(40),
      path = join(runs, sha),
      source = join(path, "source");
    for (const directory of [
      "node_modules/dependency",
      "packages/shared/node_modules",
      "apps/web/dist",
      "test-results",
      "output/playwright",
      ".git",
    ])
      mkdirSync(join(source, directory), { recursive: true });
    writeFileSync(join(source, "source.ts"), "source evidence");
    writeFileSync(join(source, "test-results/failure.zip"), "trace evidence");
    writeFileSync(join(source, "apps/web/dist/game.js"), "build evidence");
    writeFileSync(join(path, "checks.log"), "verification evidence");
    writeFileSync(
      join(path, "result.json"),
      JSON.stringify({
        passed,
        logDigest: "a".repeat(64),
        finishedAt: `2026-11-${String(day).padStart(2, "0")}T00:00:00Z`,
      }),
    );
    return { sha, path, source };
  }
  return { root, runs, run };
}
test("cleanup retains receipts, logs, sources and traces while pruning old reinstallable material", (t) => {
  const f = fixture(t),
    old = f.run("a"),
    recent = f.run("b", true, 2),
    failed = f.run("c", false);
  const dry = pruneSnapshots(f.runs, { keepSuccessful: 1 });
  assert.equal(dry.pruned.length, 1);
  assert.ok(existsSync(join(old.source, "node_modules")));
  pruneSnapshots(f.runs, { keepSuccessful: 1, dryRun: false });
  for (const path of [
    "node_modules",
    "packages/shared/node_modules",
    "apps/web/dist",
  ])
    assert.equal(existsSync(join(old.source, path)), false);
  assert.equal(
    readFileSync(join(old.source, "source.ts"), "utf8"),
    "source evidence",
  );
  assert.ok(existsSync(join(old.source, "test-results/failure.zip")));
  assert.ok(existsSync(join(old.path, "result.json")));
  assert.ok(existsSync(join(old.path, "checks.log")));
  assert.ok(existsSync(join(recent.source, "node_modules")));
  assert.ok(existsSync(join(failed.source, "node_modules")));
});
test("pinned, active, incomplete and mounted-parent snapshots are never cleaned", (t) => {
  const f = fixture(t),
    pinned = f.run("a"),
    active = f.run("b"),
    incomplete = f.run("c", false);
  writeFileSync(
    join(incomplete.path, "result.json"),
    JSON.stringify({ passed: false }),
  );
  assert.equal(
    pruneSnapshots(f.runs, {
      pinned: [pinned.sha],
      activeSources: [active.source],
      keepSuccessful: 0,
      keepFailed: 0,
      dryRun: false,
    }).pruned.length,
    0,
  );
  assert.equal(
    pruneSnapshots(f.runs, {
      activeSources: [f.root],
      keepSuccessful: 0,
      keepFailed: 0,
      dryRun: false,
    }).pruned.length,
    0,
  );
  for (const prefix of ["/host_mnt", "/run/desktop/mnt/host"])
    assert.equal(
      pruneSnapshots(f.runs, {
        activeSources: [prefix + f.root],
        keepSuccessful: 0,
        keepFailed: 0,
        dryRun: false,
      }).pruned.length,
      0,
    );
});
test("old failures lose only dependencies and keep their failed build and diagnostics", (t) => {
  const f = fixture(t),
    failed = f.run("a", false);
  pruneSnapshots(f.runs, { keepSuccessful: 0, keepFailed: 0, dryRun: false });
  assert.equal(existsSync(join(failed.source, "node_modules")), false);
  assert.ok(existsSync(join(failed.source, "apps/web/dist/game.js")));
  assert.ok(existsSync(join(failed.source, "test-results/failure.zip")));
});
test("symlinked runs and sources are refused, and dependency symlinks never delete their targets", (t) => {
  const f = fixture(t),
    run = f.run("a"),
    outside = join(f.root, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "keep.txt"), "preserve");
  rmSync(join(run.source, "node_modules"), { recursive: true });
  symlinkSync(outside, join(run.source, "node_modules"), "dir");
  symlinkSync(outside, join(f.runs, "b".repeat(40)), "dir");
  const escaped = f.run("c");
  rmSync(escaped.source, { recursive: true });
  symlinkSync(outside, escaped.source, "dir");
  pruneSnapshots(f.runs, { keepSuccessful: 0, dryRun: false });
  assert.equal(readFileSync(join(outside, "keep.txt"), "utf8"), "preserve");
  assert.equal(existsSync(join(run.source, "node_modules")), false);
});
