import { MAINTAINER_ID } from "./receipt.mjs";
import { isDeepStrictEqual } from "node:util";

export function historyRules() {
  const common = {
    target: "branch",
    enforcement: "active",
    conditions: {
      ref_name: { include: ["refs/heads/game-history"], exclude: [] },
    },
  };
  return [
    {
      ...common,
      name: "Production history publisher only",
      rules: [{ type: "update" }],
      bypass_actors: [
        { actor_id: MAINTAINER_ID, actor_type: "User", bypass_mode: "always" },
      ],
    },
    {
      ...common,
      name: "Preserve production history",
      rules: [{ type: "deletion" }, { type: "non_fast_forward" }],
      bypass_actors: [],
    },
  ];
}
function equivalent(actual, wanted) {
  return [
    "name",
    "target",
    "enforcement",
    "conditions",
    "rules",
    "bypass_actors",
  ].every((key) => isDeepStrictEqual(actual[key], wanted[key]));
}
export async function ensureHistoryProtection(api, repoPath, repair = false) {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = await api(`${repoPath}/rulesets?per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  for (const wanted of historyRules()) {
    const match = all.find((x) => x.name === wanted.name);
    const actual = match ? await api(`${repoPath}/rulesets/${match.id}`) : null;
    if (actual && equivalent(actual, wanted)) continue;
    if (!repair)
      throw new Error(
        `Screenshot history protection needs reconciliation: ${wanted.name}`,
      );
    const saved = await api(
      `${repoPath}/rulesets${match ? `/${match.id}` : ""}`,
      match ? "PUT" : "POST",
      wanted,
    );
    const checked = await api(`${repoPath}/rulesets/${saved.id}`);
    if (!equivalent(checked, wanted))
      throw new Error("GitHub did not apply the required history protection");
  }
}
