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
import { readArtifact } from "./artifacts.mjs";
test("host artifact reads reject escaped parents, symlinks and oversized output", (t) => {
  const root = mkdtempSync(join(tmpdir(), "bac-artifacts-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const work = join(root, "work"),
    outside = join(root, "outside");
  mkdirSync(work);
  mkdirSync(outside);
  writeFileSync(join(outside, "report.json"), "private");
  writeFileSync(join(work, "report.json"), "safe");
  assert.equal(readArtifact(work, "report.json").toString(), "safe");
  assert.throws(() => readArtifact(work, "report.json", 2), /bounded regular/);
  symlinkSync(outside, join(work, "output"), "dir");
  assert.throws(
    () => readArtifact(work, "output/report.json"),
    /bounded regular/,
  );
  symlinkSync(join(outside, "report.json"), join(work, "link.json"));
  assert.throws(() => readArtifact(work, "link.json"), /bounded regular/);
});
