import type Phaser from "phaser";
import { PRESENTATION } from "../art/presentation";
import { entityTexture } from "../art";
import { drawPortrait } from "../art/units3d";
import { almanacEntries, type AlmanacEntry } from "./almanac-data";
import { $, escapeHtml } from "./dom";
import { openPausingDialog } from "./settings-dialog";

function stats(list: AlmanacEntry["headline"], className: string): string {
  return `<dl class="${className}">${list
    .map(
      (s) =>
        `<div><dt>${escapeHtml(s.label)}</dt><dd>${escapeHtml(s.value)}</dd></div>`,
    )
    .join("")}</dl>`;
}

function card(entry: AlmanacEntry): string {
  return `<article class="almanac-card" data-kind="${entry.kind}" aria-labelledby="almanac-${entry.kind}-name">
    <div class="almanac-portrait"><canvas data-portrait="${entry.kind}" hidden></canvas><span aria-hidden="true">${PRESENTATION[entry.kind].symbol}</span></div>
    <div class="almanac-body">
      <h4 id="almanac-${entry.kind}-name">${escapeHtml(entry.name)}</h4>
      <p class="almanac-role">${escapeHtml(entry.role)}</p>
      ${stats(entry.headline, "almanac-headline")}
      ${entry.details.length ? `<details><summary>More stats</summary>${stats(entry.details, "almanac-details")}</details>` : ""}
    </div>
  </article>`;
}

/** The troop and building guide, generated from the game's definitions. */
export function almanacDialog(): string {
  const entries = almanacEntries();
  const section = (group: AlmanacEntry["group"]) => {
    const list = entries.filter((e) => e.group === group);
    return list.length
      ? `<section class="almanac-section" aria-labelledby="almanac-${group.toLowerCase()}"><h3 id="almanac-${group.toLowerCase()}">${group}</h3><div class="almanac-grid">${list.map(card).join("")}</div></section>`
      : "";
  };
  return `<dialog id="almanac-dialog" aria-labelledby="almanac-title"><form method="dialog"><div class="section-heading"><h2 id="almanac-title">Almanac</h2><button class="icon-button" aria-label="Close almanac">×</button></div><p class="almanac-intro">What each troop and building is for, and the numbers that matter when you decide what to buy.</p>${section("Troops")}${section("Buildings")}</form></dialog>`;
}

/** Fills portraits from the same artwork the battlefield uses (blue team). */
function fillPortraits(scene: Phaser.Scene): void {
  // Portraits are drawn straight into canvases: converting them to image
  // URLs (toDataURL) blocks for seconds under software WebGL (#68).
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>(
    "#almanac-dialog canvas[data-portrait]",
  )) {
    if (!canvas.hidden) continue;
    const kind = canvas.dataset.portrait as AlmanacEntry["kind"];
    const key = entityTexture(kind, 0);
    if (!drawPortrait(scene, kind, 0, canvas)) {
      if (!scene.textures?.exists(key)) continue;
      const source = scene.textures
        .get(key)
        .getSourceImage() as HTMLCanvasElement;
      canvas.width = source.width;
      canvas.height = source.height;
      canvas.getContext("2d")!.drawImage(source, 0, 0);
    }
    canvas.hidden = false;
    canvas.nextElementSibling?.setAttribute("hidden", "");
  }
}

export function openAlmanac(scene: Phaser.Scene): void {
  fillPortraits(scene);
  openPausingDialog("almanac-dialog");
}

export function bindAlmanac(scene: Phaser.Scene): void {
  for (const id of ["menu-almanac", "pause-almanac"])
    $(id).addEventListener("click", () => openAlmanac(scene));
}
