import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ART_CONTRACT,
  PBR_PROTECTED_SHEETS,
  sheetKeyFor,
} from "./contract.mjs";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const UNITS3D = path.join(ROOT, "apps/web/src/art/units3d");

/**
 * @typedef {object} ArtInventory
 * @property {readonly string[]} entityKinds
 * @property {ReadonlySet<string>} registeredSheets
 * @property {ReadonlySet<string>} portraitKinds
 * @property {ReadonlySet<string>} pbrOwnedSheets
 * @property {ReadonlySet<string>} legacySelectedSheets
 * @property {(sheetKey: string, team: 0 | 1) => boolean} hasTeamPng
 */

/**
 * @typedef {object} ArtFinding
 * @property {string} code
 * @property {string} message
 * @property {string} [kind]
 */

/** @param {string} sheetKey */
export function defaultHasTeamPng(sheetKey) {
  return (
    existsSync(path.join(UNITS3D, `${sheetKey}-0.png`)) &&
    existsSync(path.join(UNITS3D, `${sheetKey}-1.png`))
  );
}

/**
 * @param {ArtInventory} inventory
 * @param {Readonly<Record<string, import("./contract.mjs").ArtEntityContract>>} [contract]
 * @returns {ArtFinding[]}
 */
export function verifyArtContract(inventory, contract = ART_CONTRACT) {
  /** @type {ArtFinding[]} */
  const findings = [];
  const contractKinds = Object.keys(contract);
  const live = new Set(inventory.entityKinds);
  const registered = new Set(contractKinds);

  for (const kind of live) {
    if (!registered.has(kind)) {
      findings.push({
        code: "Unregistered Entity Asset",
        kind,
        message: `EntityKind "${kind}" is missing from tools/art-registry/contract.mjs.`,
      });
    }
  }

  for (const kind of contractKinds) {
    if (!live.has(kind)) {
      findings.push({
        code: "Stale Art Contract Entry",
        kind,
        message: `Art contract lists "${kind}" but it is not a live EntityKind.`,
      });
    }
  }

  for (const sheet of PBR_PROTECTED_SHEETS) {
    if (!inventory.pbrOwnedSheets.has(sheet)) {
      findings.push({
        code: "Missing PBR Ownership Protection",
        message: `Sheet "${sheet}" must be listed in PBR_OWNED_SHEETS.`,
      });
    }
    if (inventory.legacySelectedSheets.has(sheet)) {
      findings.push({
        code: "Duplicate Bake Ownership",
        message: `PBR-owned sheet "${sheet}" is still selected by the legacy sprite baker.`,
      });
    }
  }

  for (const [kind, entry] of Object.entries(contract)) {
    if (!live.has(kind)) continue;
    const sheetKey = sheetKeyFor(kind, entry);

    if (
      (entry.compliance === "legacy-pending" ||
        entry.compliance === "canvas-pending" ||
        entry.heroRequired === false ||
        entry.battlefieldRequired === false) &&
      !entry.exception
    ) {
      findings.push({
        code: "Missing Exception Record",
        kind,
        message: `Non-complete art path for "${kind}" needs an explicit exception record.`,
      });
    }

    if (entry.battlefieldRequired) {
      if (!inventory.registeredSheets.has(kind)) {
        findings.push({
          code: "Missing PBR Battlefield Asset",
          kind,
          message: `Kind "${kind}" requires a units3d SHEETS registration.`,
        });
      }
      if (!inventory.hasTeamPng(sheetKey)) {
        findings.push({
          code: "Missing Team Variant",
          kind,
          message: `Kind "${kind}" requires ${sheetKey}-0.png and ${sheetKey}-1.png.`,
        });
      }
    } else if (
      entry.compliance === "required-pbr" &&
      !inventory.registeredSheets.has(kind)
    ) {
      findings.push({
        code: "Legacy Fallback Not Approved",
        kind,
        message: `Required-PBR kind "${kind}" has no battlefield sheet registration.`,
      });
    }

    if (entry.heroRequired && !inventory.portraitKinds.has(kind)) {
      findings.push({
        code: "Missing Hero Portrait",
        kind,
        message: `Kind "${kind}" requires a PORTRAIT_KINDS / 24° hero frame.`,
      });
    }

    if (entry.bake === "render-studio") {
      if (!inventory.pbrOwnedSheets.has(sheetKey)) {
        findings.push({
          code: "Duplicate Bake Ownership",
          kind,
          message: `Render-studio kind "${kind}" (sheet "${sheetKey}") is not PBR-owned.`,
        });
      }
    }

    if (
      entry.bake === "legacy-sprite-baker" &&
      inventory.pbrOwnedSheets.has(sheetKey)
    ) {
      findings.push({
        code: "Duplicate Bake Ownership",
        kind,
        message: `Legacy kind "${kind}" is incorrectly marked PBR-owned.`,
      });
    }
  }

  return findings;
}

export function formatFindings(findings) {
  return findings
    .map((f) =>
      f.kind
        ? `${f.code} (${f.kind}): ${f.message}`
        : `${f.code}: ${f.message}`,
    )
    .join("\n");
}
