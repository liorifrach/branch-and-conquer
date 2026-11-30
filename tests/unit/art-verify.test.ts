import { describe, expect, it } from "vitest";
import { DEFINITIONS } from "../../packages/content/src/index";
import {
  entitySheet,
  PORTRAIT_KINDS,
  PORTRAIT_SHEET,
} from "../../apps/web/src/art/units3d/index";
// @ts-expect-error Plain art-registry modules have no .d.ts
import {
  ART_CONTRACT,
  PBR_PROTECTED_SHEETS,
} from "../../tools/art-registry/contract.mjs";
// @ts-expect-error Plain art-registry modules have no .d.ts
import {
  CONSUMER_FRAME_LAYOUTS,
  defaultPortraitAtlas,
  defaultTeamPng,
  formatFindings,
  readPngDimensions,
  verifyArtContract,
} from "../../tools/art-registry/verify.mjs";
// @ts-expect-error Plain ESM sprite-baker selection helper has no .d.ts
import * as selection from "../../tools/sprite-baker/selection.mjs";

const entityKinds = Object.keys(DEFINITIONS);
const registeredSheets = new Set(
  entityKinds.filter((kind) => entitySheet(kind as never) !== undefined),
);
const battlefieldSheets = new Map(
  [...registeredSheets].flatMap((kind) => {
    const sheet = entitySheet(kind as never);
    if (!sheet) return [];
    const layout = CONSUMER_FRAME_LAYOUTS[kind];
    return [
      [
        kind,
        {
          frame: sheet.frame,
          directional: sheet.directional,
          ...(layout
            ? { columns: layout.columns, rows: layout.rows }
            : undefined),
        },
      ] as const,
    ];
  }),
);
const portraitKinds = [...PORTRAIT_KINDS];
const portraitAtlases = new Map([
  [0 as const, defaultPortraitAtlas(0)],
  [1 as const, defaultPortraitAtlas(1)],
]);
const pbrOwnedSheets = selection.PBR_OWNED_SHEETS as ReadonlySet<string>;
const legacySelectedSheets = new Set(
  (selection.selectLegacySheets as (only?: string) => [string, unknown][])(
    undefined,
  ).map(([name]) => name),
);

function liveInventory(
  overrides: Partial<{
    entityKinds: string[];
    registeredSheets: Set<string>;
    battlefieldSheets: Map<
      string,
      {
        frame: number;
        directional: boolean;
        columns?: number;
        rows?: number;
      }
    >;
    portraitKinds: string[];
    portraitFrame: number;
    portraitAtlases: Map<0 | 1, { width: number; height: number } | null>;
    pbrOwnedSheets: Set<string>;
    legacySelectedSheets: Set<string>;
    teamPng: (
      sheetKey: string,
      team: 0 | 1,
    ) => { width: number; height: number } | null;
  }> = {},
) {
  return {
    entityKinds: overrides.entityKinds ?? entityKinds,
    registeredSheets: overrides.registeredSheets ?? registeredSheets,
    battlefieldSheets: overrides.battlefieldSheets ?? battlefieldSheets,
    portraitKinds: overrides.portraitKinds ?? portraitKinds,
    portraitFrame: overrides.portraitFrame ?? PORTRAIT_SHEET.frame,
    portraitAtlases: overrides.portraitAtlases ?? portraitAtlases,
    pbrOwnedSheets: overrides.pbrOwnedSheets ?? pbrOwnedSheets,
    legacySelectedSheets:
      overrides.legacySelectedSheets ?? legacySelectedSheets,
    teamPng: overrides.teamPng ?? ((key, team) => defaultTeamPng(key, team)),
  };
}

describe("art:verify live catalogue (#902)", () => {
  it("registers every live EntityKind in the art contract", () => {
    expect(new Set(Object.keys(ART_CONTRACT)).size).toBe(
      Object.keys(ART_CONTRACT).length,
    );
    for (const kind of entityKinds) {
      expect(ART_CONTRACT).toHaveProperty(kind);
    }
  });

  it("passes the live repository inventory", () => {
    const findings = verifyArtContract(liveInventory());
    expect(findings, formatFindings(findings)).toEqual([]);
  });

  it("protects render-studio sheets including jet-ski and warship", () => {
    for (const sheet of PBR_PROTECTED_SHEETS) {
      expect(pbrOwnedSheets.has(sheet)).toBe(true);
      expect(legacySelectedSheets.has(sheet)).toBe(false);
    }
    expect(pbrOwnedSheets.has("jet-ski")).toBe(true);
    expect(pbrOwnedSheets.has("warship")).toBe(true);
  });
});

describe("art:verify negative fixtures (#902)", () => {
  it("fails when a live EntityKind is missing from the registry", () => {
    const contract = { ...ART_CONTRACT };
    delete (contract as Record<string, unknown>).scout;
    const findings = verifyArtContract(liveInventory(), contract);
    expect(findings.some((f) => f.code === "Unregistered Entity Asset")).toBe(
      true,
    );
  });

  it("fails when a required hero portrait is missing", () => {
    const portraits = portraitKinds.filter((k) => k !== "tank");
    const findings = verifyArtContract(
      liveInventory({ portraitKinds: portraits }),
    );
    expect(
      findings.some(
        (f) => f.code === "Missing Hero Portrait" && f.kind === "tank",
      ),
    ).toBe(true);
  });

  it("fails when only one team PNG exists for a required battlefield sheet", () => {
    const findings = verifyArtContract(
      liveInventory({
        teamPng: (key, team) =>
          key === "tank" && team === 1 ? null : defaultTeamPng(key, team),
      }),
    );
    expect(
      findings.some(
        (f) => f.code === "Missing Team Variant" && f.kind === "tank",
      ),
    ).toBe(true);
  });

  it("fails when a team PNG has wrong frame geometry", () => {
    const findings = verifyArtContract(
      liveInventory({
        teamPng: (key, team) =>
          key === "tank"
            ? { width: 64, height: 64 }
            : defaultTeamPng(key, team),
      }),
    );
    expect(
      findings.some(
        (f) => f.code === "Wrong Frame Metadata" && f.kind === "tank",
      ),
    ).toBe(true);
  });

  it("fails when a soldier sheet keeps only the standing row", () => {
    const soldier = entitySheet("soldier" as never)!;
    const findings = verifyArtContract(
      liveInventory({
        teamPng: (key, team) =>
          key === "soldier"
            ? {
                width: CONSUMER_FRAME_LAYOUTS.soldier.columns * soldier.frame,
                height: soldier.frame,
              }
            : defaultTeamPng(key, team),
      }),
    );
    expect(
      findings.some(
        (f) => f.code === "Wrong Frame Metadata" && f.kind === "soldier",
      ),
    ).toBe(true);
  });

  it("fails when a soldier sheet has an extra column that breaks the stride", () => {
    const soldier = entitySheet("soldier" as never)!;
    const layout = CONSUMER_FRAME_LAYOUTS.soldier;
    const findings = verifyArtContract(
      liveInventory({
        teamPng: (key, team) =>
          key === "soldier"
            ? {
                // 17×9 cells: enough rows, but width ≠ 16-column sentinel stride.
                width: (layout.columns + 1) * soldier.frame,
                height: layout.rows * soldier.frame,
              }
            : defaultTeamPng(key, team),
      }),
    );
    expect(
      findings.some(
        (f) => f.code === "Wrong Frame Metadata" && f.kind === "soldier",
      ),
    ).toBe(true);
  });

  it("fails when a drone sheet loses its second flight-phase row", () => {
    const contract = {
      ...ART_CONTRACT,
      "anti-tank-drone": {
        ...ART_CONTRACT["anti-tank-drone"],
        exception: undefined,
      },
    };
    const drone = entitySheet("anti-tank-drone" as never)!;
    const findings = verifyArtContract(
      liveInventory({
        teamPng: (key, team) =>
          key === "anti-tank-drone"
            ? {
                width:
                  CONSUMER_FRAME_LAYOUTS["anti-tank-drone"].columns *
                  drone.frame,
                height: drone.frame,
              }
            : defaultTeamPng(key, team),
      }),
      contract,
    );
    expect(
      findings.some(
        (f) =>
          f.code === "Wrong Frame Metadata" && f.kind === "anti-tank-drone",
      ),
    ).toBe(true);
  });

  it("fails when a repair-depot sheet loses its occupied-bay frame", () => {
    const depot = entitySheet("repair-depot" as never)!;
    const findings = verifyArtContract(
      liveInventory({
        teamPng: (key, team) =>
          key === "repair-depot"
            ? { width: depot.frame, height: depot.frame }
            : defaultTeamPng(key, team),
      }),
    );
    expect(
      findings.some(
        (f) => f.code === "Wrong Frame Metadata" && f.kind === "repair-depot",
      ),
    ).toBe(true);
  });

  it("rejects a missing PNG path", () => {
    expect(readPngDimensions("/no/such/file.png")).toBeNull();
  });

  it("fails when the hero atlas is too short for a required cell", () => {
    const findings = verifyArtContract(
      liveInventory({
        portraitAtlases: new Map([
          [0, { width: PORTRAIT_SHEET.frame, height: PORTRAIT_SHEET.frame }],
          [1, { width: PORTRAIT_SHEET.frame, height: PORTRAIT_SHEET.frame }],
        ]),
      }),
    );
    expect(
      findings.some(
        (f) => f.code === "Wrong Hero Atlas Metadata" && f.kind === "soldier",
      ),
    ).toBe(true);
  });

  it("fails when a required battlefield registration is missing", () => {
    const sheets = new Set(registeredSheets);
    sheets.delete("tank");
    const meta = new Map(battlefieldSheets);
    meta.delete("tank");
    const findings = verifyArtContract(
      liveInventory({ registeredSheets: sheets, battlefieldSheets: meta }),
    );
    expect(
      findings.some(
        (f) => f.code === "Missing PBR Battlefield Asset" && f.kind === "tank",
      ),
    ).toBe(true);
  });

  it("fails when a PBR-owned sheet remains in the legacy baker selection", () => {
    const legacy = new Set(legacySelectedSheets);
    legacy.add("jet-ski");
    const findings = verifyArtContract(
      liveInventory({ legacySelectedSheets: legacy }),
    );
    expect(findings.some((f) => f.code === "Duplicate Bake Ownership")).toBe(
      true,
    );
  });

  it("fails when a pending path lacks an exception record", () => {
    const contract = {
      ...ART_CONTRACT,
      scout: {
        ...ART_CONTRACT.scout,
        exception: undefined,
      },
    };
    const findings = verifyArtContract(liveInventory(), contract);
    expect(findings.some((f) => f.code === "Missing Exception Record")).toBe(
      true,
    );
  });

  it("fails when an exception record is malformed", () => {
    const contract = {
      ...ART_CONTRACT,
      scout: {
        ...ART_CONTRACT.scout,
        exception: { issue: 0, reason: "   " },
      },
    };
    const findings = verifyArtContract(liveInventory(), contract);
    expect(findings.some((f) => f.code === "Invalid Exception Record")).toBe(
      true,
    );
  });

  it("fails when contract discriminators or required booleans are invalid", () => {
    const contract = {
      ...ART_CONTRACT,
      tank: {
        ...ART_CONTRACT.tank,
        bake: "unknown-pipeline",
        battlefieldRequired: "yes",
      },
    };
    const findings = verifyArtContract(liveInventory(), contract as never);
    expect(
      findings.some(
        (f) => f.code === "Invalid Art Contract Entry" && f.kind === "tank",
      ),
    ).toBe(true);
  });

  it("fails when jet-ski is omitted from PBR ownership protection", () => {
    const owned = new Set([...pbrOwnedSheets].filter((s) => s !== "jet-ski"));
    const findings = verifyArtContract(
      liveInventory({ pbrOwnedSheets: owned }),
    );
    expect(
      findings.some((f) => f.code === "Missing PBR Ownership Protection"),
    ).toBe(true);
  });
});
