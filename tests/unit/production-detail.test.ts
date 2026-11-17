import { expect, test } from "vitest";
import { detailMarkup } from "../../apps/web/src/ui/production-detail";

test("the detail line names the unit, describes it and gives the blocking reason", () => {
  expect(detailMarkup(null, "")).toBe("Point at a unit for details.");
  expect(detailMarkup("tank", "")).toBe(
    "<strong>Tank</strong> Heavy armored unit",
  );
  expect(detailMarkup("soldier", "Not enough credits.")).toBe(
    "<strong>Sentinel</strong> Basic combat unit<em>Not enough credits.</em>",
  );
  // A reason is text, never markup.
  expect(detailMarkup("tank", "<b>&")).toContain("<em>&lt;b&gt;&amp;</em>");
});
