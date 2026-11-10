import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { storagePath, workspaceStorage } from "./storage.mjs";

function fixture(t, mounted = true) {
  const base = mkdtempSync(resolve(tmpdir(), "bac-storage-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const state = resolve(base, "state");
  const backing = resolve(base, "ssd");
  const mount = resolve(base, "workspace");
  mkdirSync(state);
  mkdirSync(backing);
  const image = resolve(backing, "Builds.sparsebundle");
  mkdirSync(image);
  const config = {
    version: 1,
    root: resolve(mount, "maintainer"),
    image,
    backing: { mount: backing, uuid: "11111111-1111-1111-1111-111111111111" },
    volume: { mount, uuid: "22222222-2222-2222-2222-222222222222" },
  };
  writeFileSync(resolve(state, "storage.json"), JSON.stringify(config));
  writeFileSync(
    resolve(state, "release-state.json"),
    '{"mode":"frozen","quarantined":["preserve"]}',
  );
  const volumes = new Map([
    [
      backing,
      {
        MountPoint: backing,
        VolumeUUID: config.backing.uuid,
        WritableVolume: true,
      },
    ],
  ]);
  function mountWorkspace() {
    mkdirSync(mount);
    volumes.set(mount, {
      MountPoint: mount,
      VolumeUUID: config.volume.uuid,
      WritableVolume: true,
    });
  }
  if (mounted) mountWorkspace();
  const options = {
    readVolume: (path) => volumes.get(path),
    attach: () => assert.fail("Unexpected attachment"),
  };
  return { state, config, volumes, options, mountWorkspace, base };
}

test("heavy paths move while release state stays on the Mac", (t) => {
  const f = fixture(t);
  assert.equal(
    storagePath(f.state, "runs", f.options),
    resolve(f.config.root, "runs"),
  );
  assert.equal(existsSync(resolve(f.state, "runs")), false);
  assert.match(
    readFileSync(resolve(f.state, "release-state.json"), "utf8"),
    /frozen/,
  );
});

test("missing or wrong SSD never creates fallback workspaces or clears a freeze", (t) => {
  const f = fixture(t, false);
  for (const actual of [
    undefined,
    { MountPoint: f.config.backing.mount, VolumeUUID: f.config.volume.uuid },
  ]) {
    f.volumes.set(f.config.backing.mount, actual);
    assert.throws(
      () => storagePath(f.state, "runs", f.options),
      /SSD is unavailable/,
    );
    assert.equal(existsSync(f.config.root), false);
    assert.equal(existsSync(resolve(f.state, "runs")), false);
    assert.match(
      readFileSync(resolve(f.state, "release-state.json"), "utf8"),
      /quarantined/,
    );
  }
});

test("known connected SSD automatically mounts the workspace and verifies its UUID", (t) => {
  const f = fixture(t, false);
  let attachments = 0;
  f.options.attach = (image, mount) => {
    assert.equal(image, f.config.image);
    assert.equal(mount, f.config.volume.mount);
    attachments++;
    f.mountWorkspace();
  };
  assert.equal(workspaceStorage(f.state, f.options), f.config.root);
  workspaceStorage(f.state, f.options);
  assert.equal(attachments, 1);
});

test("unexpected mount, failed attachment and read-only workspace fail closed", (t) => {
  const f = fixture(t);
  const actual = f.volumes.get(f.config.volume.mount);
  actual.VolumeUUID = f.config.backing.uuid;
  assert.throws(
    () => workspaceStorage(f.state, f.options),
    /Unexpected maintainer workspace/,
  );
  actual.VolumeUUID = f.config.volume.uuid;
  actual.WritableVolume = false;
  assert.throws(() => workspaceStorage(f.state, f.options), /read-only/);
  rmSync(f.config.volume.mount, { recursive: true });
  f.volumes.delete(f.config.volume.mount);
  f.options.attach = () => {};
  assert.throws(
    () => workspaceStorage(f.state, f.options),
    /volume is unavailable/,
  );
  assert.equal(existsSync(f.config.root), false);
});

test("malformed configuration and symlink escapes cannot redirect heavy storage", (t) => {
  const f = fixture(t);
  workspaceStorage(f.state, f.options);
  symlinkSync(f.state, resolve(f.config.root, "runs"));
  assert.throws(
    () => storagePath(f.state, "runs", f.options),
    /escaped its workspace/,
  );
  assert.throws(
    () => storagePath(f.state, "release-state.json", f.options),
    /Unknown/,
  );
  f.config.root = f.state;
  writeFileSync(resolve(f.state, "storage.json"), JSON.stringify(f.config));
  assert.throws(
    () => workspaceStorage(f.state, f.options),
    /Invalid maintainer storage/,
  );
});

test("other checkouts retain the existing storage layout without local configuration", (t) => {
  const f = fixture(t);
  rmSync(resolve(f.state, "storage.json"));
  assert.equal(
    storagePath(f.state, "runs", {
      readVolume: () => assert.fail("No volume probe needed"),
    }),
    resolve(f.state, "runs"),
  );
});
