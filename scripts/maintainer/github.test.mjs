import { test } from "node:test";
import assert from "node:assert/strict";
import { client, personalEnvironment, commentsFor } from "./github.mjs";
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
