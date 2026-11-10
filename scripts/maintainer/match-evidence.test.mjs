import { test } from "node:test";
import assert from "node:assert/strict";
import { matchEvidence } from "./match-evidence.mjs";
const report = {
  stats: { expected: 1, unexpected: 0, skipped: 0, flaky: 0 },
  errors: [],
  suites: [
    {
      specs: [
        {
          tests: [
            { expectedStatus: "passed", results: [{ status: "passed" }] },
          ],
        },
      ],
    },
  ],
};
test("a complete match needs actual passing tests, not an empty or skipped successful process", () => {
  assert.equal(
    matchEvidence(Buffer.from(JSON.stringify(report))).passedTests,
    1,
  );
  for (const field of ["unexpected", "skipped", "flaky"])
    assert.throws(
      () =>
        matchEvidence(
          Buffer.from(
            JSON.stringify({
              ...report,
              stats: { ...report.stats, [field]: 1 },
            }),
          ),
        ),
      /actually pass/,
    );
  assert.throws(
    () => matchEvidence(Buffer.from(JSON.stringify({ ...report, suites: [] }))),
    /actually pass/,
  );
  assert.throws(
    () =>
      matchEvidence(
        Buffer.from(
          JSON.stringify({
            ...report,
            suites: [
              {
                specs: [
                  {
                    tests: [
                      {
                        expectedStatus: "failed",
                        results: [{ status: "failed" }],
                      },
                    ],
                  },
                ],
              },
            ],
          }),
        ),
      ),
    /actually pass/,
  );
});
