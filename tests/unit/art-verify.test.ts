import { describe, expect, it } from "vitest";
import { DEFINITIONS } from "../../packages/content/src/index";
import {
  entitySheet,
  PORTRAIT_KINDS,
} from "../../apps/web/src/art/units3d/index";
// @ts-expect-error Plain art-registry modules have no .d.ts
import {
  ART_CONTRACT,
  PBR_PROTECTED_SHEETS,
} from "../../tools/art-registry/contract.mjs";
// @ts-expect-error Plain art-registry modules have no .d.ts
import {
  defaultHasTeamPng,
  formatFindings,
  verifyArtContract,
} from "../../tools/art-registry/verify.mjs";
// @ts-expect-error Plain ESM sprite-baker selection helper has no .d.ts
import * as selection from "../../tools/sprite-baker/selection.mjs";

const entityKinds = Object.keys(DEFINITIONS);
const registeredSheets = new Set(
  entityKinds.filter((kind) => entitySheet(kind as never) !== undefined),
);
const portraitKinds = new Set(PORTRAIT_KINDS);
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
    portraitKinds: Set<string>;
    pbrOwnedSheets: Set<string>;
    legacySelectedSheets: Set<string>;
    hasTeamPng: (sheetKey: string, team: 0 | 1) => boolean;
  }> = {},
) {
  return {
    entityKinds: overrides.entityKinds ?? entityKinds,
    registeredSheets: overrides.registeredSheets ?? registeredSheets,
    portraitKinds: overrides.portraitKinds ?? portraitKinds,
    pbrOwnedSheets: overrides.pbrOwnedSheets ?? pbrOwnedSheets,
    legacySelectedSheets:
      overrides.legacySelectedSheets ?? legacySelectedSheets,
    hasTeamPng:
      overrides.hasTeamPng ?? ((key: string) => defaultHasTeamPng(key)),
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
    const portraits = new Set(portraitKinds);
    portraits.delete("tank");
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
        hasTeamPng: (key) => key !== "tank" && defaultHasTeamPng(key),
      }),
    );
    expect(
      findings.some(
        (f) => f.code === "Missing Team Variant" && f.kind === "tank",
      ),
    ).toBe(true);
  });

  it("fails when a required battlefield registration is missing", () => {
    const sheets = new Set(registeredSheets);
    sheets.delete("tank");
    const findings = verifyArtContract(
      liveInventory({ registeredSheets: sheets }),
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
