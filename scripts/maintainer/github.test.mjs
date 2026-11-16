import { test } from "node:test";
import assert from "node:assert/strict";
import {
  client,
  personalEnvironment,
  commentsFor,
  candidate,
  branchUpdateCandidate,
  currentCandidateParents,
  repoPath,
} from "./github.mjs";
import { MARKER, MAINTAINER_ID } from "./receipt.mjs";

test("receipt author alone is insufficient after a collaborator edits the comment", async () => {
  const comments = [
    {
      node_id: "good",
      user: { id: MAINTAINER_ID },
      body: MARKER + " original",
    },
    {
      node_id: "edited",
      user: { id: MAINTAINER_ID },
      body: MARKER + " forged",
    },
    {
      node_id: "missing",
      user: { id: MAINTAINER_ID },
      body: MARKER + " unknown",
    },
  ];
  const api = async (path, method) =>
    path === "/graphql"
      ? (assert.equal(method, "POST"),
        {
          data: {
            nodes: [
              {
                id: "good",
                body: MARKER + " original",
                lastEditedAt: null,
                author: { databaseId: MAINTAINER_ID },
              },
              {
                id: "edited",
                body: MARKER + " forged",
                lastEditedAt: "2026-11-10T12:00:00Z",
                author: { databaseId: MAINTAINER_ID },
              },
              null,
            ],
          },
        })
      : comments;
  const result = await commentsFor(api, 10);
  assert.deepEqual(
    result.map((comment) => comment.unedited),
    [true, false, false],
  );
});

test("an inherited work token or host cannot override personal account selection", () => {
  const source = {
    PATH: "/tools",
    GH_TOKEN: "work-token",
    GITHUB_TOKEN: "work-token",
    GH_ENTERPRISE_TOKEN: "work-token",
    GITHUB_ENTERPRISE_TOKEN: "work-token",
    GH_HOST: "work.example",
  };
  assert.deepEqual(personalEnvironment(source), { PATH: "/tools" });
  assert.deepEqual(personalEnvironment(source, "personal-token"), {
    PATH: "/tools",
    GH_TOKEN: "personal-token",
  });
  assert.equal(source.GH_TOKEN, "work-token");
});

test("a lost read connection is retried, without rerunning successful verification", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++calls === 1) throw new TypeError("fetch failed");
    return new Response(JSON.stringify({ head: "current" }));
  });
  assert.deepEqual(await client("test-token", 0)("/test"), { head: "current" });
  assert.equal(calls, 2);
});

test("a lost mutation response is never automatically repeated", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    throw new TypeError("fetch failed");
  });
  await assert.rejects(
    client("test-token", 0)("/test", "POST", { comment: "once" }),
  );
  assert.equal(calls, 1);
});

function branchFixture(change = {}) {
  const old = "a".repeat(40),
    main = "b".repeat(40),
    head = "c".repeat(40),
    merge = "d".repeat(40);
  const pr = {
    number: 7,
    state: "open",
    draft: false,
    base: { ref: "main", sha: old },
    head: { sha: head },
    mergeable: true,
    merge_commit_sha: merge,
    ...(change.pr ?? {}),
  };
  let reads = 0,
    mainReads = 0;
  const calls = [];
  const api = async (path, method = "GET") => {
    calls.push({ path, method });
    if (path === `${repoPath}/pulls/7`)
      return structuredClone(
        ++reads > 1 ? { ...pr, ...(change.fresh ?? {}) } : pr,
      );
    if (path === `${repoPath}/git/ref/heads/main`)
      return {
        object: { sha: ++mainReads > 1 ? (change.nextMain ?? main) : main },
      };
    if (path === `${repoPath}/git/commits/${merge}`)
      return {
        parents: change.parents ?? [{ sha: main }, { sha: head }],
        tree: { sha: "e".repeat(40) },
      };
    if (path.startsWith(`${repoPath}/compare/`)) {
      const ancestor = path
        .slice(`${repoPath}/compare/`.length)
        .split("...")[0];
      return (
        change.ancestry ?? {
          behind_by: ancestor === old ? 0 : 1,
          merge_base_commit: { sha: ancestor === old ? old : "0".repeat(40) },
        }
      );
    }
    throw new Error("Unexpected request " + path);
  };
  return { api, calls, main, head, old };
}

test("lagging base metadata can refresh a clean branch but cannot authorize strict candidate verification", async () => {
  const strict = branchFixture();
  await assert.rejects(candidate(strict.api, 7), /merge candidate changed/);
  const f = branchFixture(),
    result = await branchUpdateCandidate(f.api, 7);
  assert.equal(result.main, f.main);
  assert.equal(result.pr.head.sha, f.head);
  assert.equal(
    result.pr.base.sha,
    f.old,
    "cached base is not fabricated or rewritten",
  );
  assert.ok(
    f.calls.every((x) => x.method === "GET"),
    "selection cannot mutate a branch or create evidence",
  );
});

test("branch refresh rejects wrong parents and PR/main races", async () => {
  const cases = [
    { parents: [{ sha: "f".repeat(40) }, { sha: "c".repeat(40) }] },
    { parents: [{ sha: "b".repeat(40) }, { sha: "f".repeat(40) }] },
    { parents: [{ sha: "b".repeat(40) }] },
    { fresh: { head: { sha: "f".repeat(40) } } },
    { fresh: { merge_commit_sha: "f".repeat(40) } },
    { nextMain: "f".repeat(40) },
  ];
  for (const change of cases) {
    const f = branchFixture(change);
    await assert.rejects(
      branchUpdateCandidate(f.api, 7),
      /clean current-head merge candidate|outside live main history|changed before branch update/,
    );
    assert.ok(f.calls.every((x) => x.method === "GET"));
  }
});

test("a cached synthetic parent must be a proven main ancestor before normal branch refresh", async () => {
  const parents = [{ sha: "a".repeat(40) }, { sha: "c".repeat(40) }];
  const f = branchFixture({ parents });
  assert.equal((await branchUpdateCandidate(f.api, 7)).main, f.main);
  for (const ancestry of [
    { behind_by: 1, merge_base_commit: { sha: "a".repeat(40) } },
    { behind_by: 0, merge_base_commit: { sha: "f".repeat(40) } },
    {},
  ]) {
    await assert.rejects(
      branchUpdateCandidate(branchFixture({ parents, ancestry }).api, 7),
      /outside live main history/,
    );
  }
  assert.ok(f.calls.every((x) => x.method === "GET"));
});

test("verification and the Actions gate reject a fully cached old-base tuple against live main", async () => {
  const f = branchFixture({
    parents: [{ sha: "a".repeat(40) }, { sha: "c".repeat(40) }],
  });
  await assert.rejects(candidate(f.api, 7), /merge candidate changed/);
  const pr = { base: { sha: f.old }, head: { sha: f.head } },
    commit = { parents: [{ sha: f.old }, { sha: f.head }] };
  assert.equal(currentCandidateParents(pr, commit, f.main), false);
  assert.equal(
    currentCandidateParents(
      { ...pr, base: { sha: f.main } },
      { parents: [{ sha: f.main }, { sha: f.head }] },
      f.main,
    ),
    true,
  );
  assert.equal(
    currentCandidateParents(
      { ...pr, base: { sha: f.main } },
      { parents: [{ sha: f.main }, { sha: "f".repeat(40) }] },
      f.main,
    ),
    false,
  );
  assert.equal(currentCandidateParents(pr, null, f.main), false);
});

test("branch refresh retains ready, open, conflict-free main-target and numeric PR guards", async () => {
  for (const pr of [
    { draft: true },
    { state: "closed" },
    { mergeable: false },
    { base: { ref: "other", sha: "a".repeat(40) } },
  ]) {
    const f = branchFixture({ pr });
    await assert.rejects(branchUpdateCandidate(f.api, 7), /ready, mergeable/);
    assert.equal(f.calls.length, 1);
  }
  const f = branchFixture();
  await assert.rejects(branchUpdateCandidate(f.api, "7/merge"), /Invalid PR/);
  assert.equal(f.calls.length, 0);
});
