import { existsSync, readFileSync } from "node:fs";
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
const PORTRAITS_DIR = UNITS3D;

/** Matches `apps/web/src/art/units3d/direction.ts` DIRECTIONS. */
export const BATTLEFIELD_DIRECTIONS = 16;

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const BAKE_PIPELINES = new Set([
  "render-studio",
  "legacy-sprite-baker",
  "canvas-pending",
]);
const COMPLIANCE_VALUES = new Set([
  "required-pbr",
  "legacy-pending",
  "canvas-pending",
]);

/**
 * @typedef {{ width: number, height: number }} PngDimensions
 * @typedef {{ frame: number, directional: boolean }} BattlefieldSheetMeta
 */

/**
 * @typedef {object} ArtInventory
 * @property {readonly string[]} entityKinds
 * @property {ReadonlySet<string>} registeredSheets
 * @property {ReadonlyMap<string, BattlefieldSheetMeta>} battlefieldSheets
 * @property {readonly string[]} portraitKinds
 * @property {number} portraitFrame
 * @property {ReadonlyMap<0 | 1, PngDimensions | null>} portraitAtlases
 * @property {ReadonlySet<string>} pbrOwnedSheets
 * @property {ReadonlySet<string>} legacySelectedSheets
 * @property {(sheetKey: string, team: 0 | 1) => PngDimensions | null} teamPng
 */

/**
 * @typedef {object} ArtFinding
 * @property {string} code
 * @property {string} message
 * @property {string} [kind]
 */

/**
 * Read PNG IHDR width/height, or null when missing/not a PNG.
 * @param {string} filePath
 * @returns {PngDimensions | null}
 */
export function readPngDimensions(filePath) {
  if (!existsSync(filePath)) return null;
  let buf;
  try {
    buf = readFileSync(filePath);
  } catch {
    return null;
  }
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return null;
  }
  // IHDR length (16) + type (20) + width/height at body start (24..31).
  if (buf.toString("latin1", 12, 16) !== "IHDR") return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

/** @param {string} sheetKey @param {0 | 1} team */
export function defaultTeamPng(sheetKey, team) {
  return readPngDimensions(path.join(UNITS3D, `${sheetKey}-${team}.png`));
}

/**
 * Both team sheets exist as readable PNGs (signature + IHDR). Prefer
 * frame-geometry checks via `verifyArtContract` when sheet meta is supplied.
 * @param {string} sheetKey
 */
export function defaultHasTeamPng(sheetKey) {
  return (
    defaultTeamPng(sheetKey, 0) !== null && defaultTeamPng(sheetKey, 1) !== null
  );
}

/** @param {0 | 1} team */
export function defaultPortraitAtlas(team) {
  return readPngDimensions(path.join(PORTRAITS_DIR, `portraits-${team}.png`));
}

/**
 * @param {unknown} exception
 * @returns {boolean}
 */
export function isValidException(exception) {
  if (exception === undefined || exception === null) return false;
  if (typeof exception !== "object" || Array.isArray(exception)) return false;
  const issue = /** @type {{ issue?: unknown, reason?: unknown }} */ (exception)
    .issue;
  const reason = /** @type {{ issue?: unknown, reason?: unknown }} */ (
    exception
  ).reason;
  return (
    Number.isInteger(issue) &&
    /** @type {number} */ (issue) > 0 &&
    typeof reason === "string" &&
    reason.trim().length > 0
  );
}

/**
 * @param {unknown} entry
 * @returns {string[]}
 */
export function contractEntryProblems(entry) {
  /** @type {string[]} */
  const problems = [];
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return ["entry must be an object"];
  }
  const e = /** @type {Record<string, unknown>} */ (entry);
  if (!BAKE_PIPELINES.has(/** @type {string} */ (e.bake))) {
    problems.push(`unsupported bake "${String(e.bake)}"`);
  }
  if (!COMPLIANCE_VALUES.has(/** @type {string} */ (e.compliance))) {
    problems.push(`unsupported compliance "${String(e.compliance)}"`);
  }
  if (typeof e.battlefieldRequired !== "boolean") {
    problems.push("battlefieldRequired must be a boolean");
  }
  if (typeof e.heroRequired !== "boolean") {
    problems.push("heroRequired must be a boolean");
  }
  if (
    e.sheetKey !== undefined &&
    (typeof e.sheetKey !== "string" || e.sheetKey.trim().length === 0)
  ) {
    problems.push("sheetKey must be a nonempty string when set");
  }
  if (e.exception !== undefined && !isValidException(e.exception)) {
    problems.push(
      "exception must include a positive issue number and nonempty reason",
    );
  }
  return problems;
}

/**
 * @param {PngDimensions} dims
 * @param {BattlefieldSheetMeta} meta
 */
export function battlefieldGeometryOk(dims, meta) {
  const { frame, directional } = meta;
  if (!Number.isInteger(frame) || frame <= 0) return false;
  if (dims.width % frame !== 0 || dims.height % frame !== 0) return false;
  const minCols = directional ? BATTLEFIELD_DIRECTIONS : 1;
  return dims.width >= minCols * frame && dims.height >= frame;
}

/**
 * @param {PngDimensions | null} atlas
 * @param {number} index
 * @param {number} frame
 */
export function heroCellOk(atlas, index, frame) {
  if (!atlas || !Number.isInteger(frame) || frame <= 0 || index < 0)
    return false;
  return atlas.width >= (index + 1) * frame && atlas.height >= frame;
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
  const portraitKinds = inventory.portraitKinds ?? [];
  const portraitIndex = new Map(portraitKinds.map((k, i) => [k, i]));
  const portraitFrame = inventory.portraitFrame ?? 128;
  const portraitAtlases =
    inventory.portraitAtlases ??
    new Map([
      [0, null],
      [1, null],
    ]);
  const battlefieldSheets = inventory.battlefieldSheets ?? new Map();
  const teamPng =
    inventory.teamPng ?? ((sheetKey, team) => defaultTeamPng(sheetKey, team));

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

    const schemaProblems = contractEntryProblems(entry);
    for (const problem of schemaProblems) {
      findings.push({
        code: problem.startsWith("exception")
          ? "Invalid Exception Record"
          : "Invalid Art Contract Entry",
        kind,
        message: `Art contract entry for "${kind}": ${problem}.`,
      });
    }

    const sheetKey = sheetKeyFor(kind, entry);
    const needsException =
      entry.compliance === "legacy-pending" ||
      entry.compliance === "canvas-pending" ||
      entry.heroRequired === false ||
      entry.battlefieldRequired === false;

    if (needsException && !isValidException(entry.exception)) {
      // Avoid duplicate Invalid Exception Record when schema already flagged it.
      if (entry.exception === undefined || entry.exception === null) {
        findings.push({
          code: "Missing Exception Record",
          kind,
          message: `Non-complete art path for "${kind}" needs an explicit exception record.`,
        });
      } else if (!schemaProblems.some((p) => p.startsWith("exception"))) {
        findings.push({
          code: "Invalid Exception Record",
          kind,
          message: `Exception for "${kind}" needs a positive issue number and nonempty reason.`,
        });
      }
    }

    if (entry.battlefieldRequired === true) {
      const meta = battlefieldSheets.get(kind);
      if (!inventory.registeredSheets.has(kind) || !meta) {
        findings.push({
          code: "Missing PBR Battlefield Asset",
          kind,
          message: `Kind "${kind}" requires a units3d SHEETS registration.`,
        });
      } else {
        for (const team of /** @type {const} */ ([0, 1])) {
          const dims = teamPng(sheetKey, team);
          if (dims === null) {
            findings.push({
              code: "Missing Team Variant",
              kind,
              message: `Kind "${kind}" requires a readable ${sheetKey}-${team}.png (PNG signature + IHDR).`,
            });
          } else if (!battlefieldGeometryOk(dims, meta)) {
            findings.push({
              code: "Wrong Frame Metadata",
              kind,
              message: `Kind "${kind}" team ${team} sheet is ${dims.width}x${dims.height}; expected multiples of frame ${meta.frame}${meta.directional ? ` with at least ${BATTLEFIELD_DIRECTIONS} columns` : ""}.`,
            });
          }
        }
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

    if (entry.heroRequired === true) {
      const index = portraitIndex.get(kind);
      if (index === undefined) {
        findings.push({
          code: "Missing Hero Portrait",
          kind,
          message: `Kind "${kind}" requires a PORTRAIT_KINDS / 24° hero frame.`,
        });
      } else {
        for (const team of /** @type {const} */ ([0, 1])) {
          const atlas = portraitAtlases.get(team) ?? null;
          if (!heroCellOk(atlas, index, portraitFrame)) {
            findings.push({
              code: "Wrong Hero Atlas Metadata",
              kind,
              message: `Kind "${kind}" needs portrait cell ${index} (${portraitFrame}px) in portraits-${team}.png; atlas is ${atlas ? `${atlas.width}x${atlas.height}` : "missing or not a PNG"}.`,
            });
          }
        }
      }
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
