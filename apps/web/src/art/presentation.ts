import type { EntityKind } from "@bac/shared";
import { drawSoldier } from "./units/soldier";
import { drawHarvester } from "./units/harvester";
import { drawTank } from "./units/tank";
import { drawHeadquarters } from "./units/headquarters";
import { drawTurret } from "./units/turret";

interface EntityPresentation {
  draw(context: CanvasRenderingContext2D, accent: string): void;
  textureSize: number;
  displaySize: number;
  selectionRadius: number;
  hitRadius: number;
  symbol: string;
  /** `heavy` shots draw a thicker, longer-lived tracer and a lower sound. */
  tracer?: "light" | "heavy";
}

export const PRESENTATION: Record<EntityKind, EntityPresentation> = {
  soldier: {
    draw: drawSoldier,
    textureSize: 64,
    displaySize: 48,
    selectionRadius: 19,
    hitRadius: 500,
    symbol: "↗",
  },
  tank: {
    draw: drawTank,
    textureSize: 96,
    displaySize: 54,
    selectionRadius: 27,
    hitRadius: 700,
    symbol: "▣",
    tracer: "heavy",
  },
  harvester: {
    draw: drawHarvester,
    textureSize: 96,
    displaySize: 50,
    selectionRadius: 25,
    hitRadius: 650,
    symbol: "▱",
  },
  headquarters: {
    draw: drawHeadquarters,
    textureSize: 192,
    displaySize: 164,
    selectionRadius: 64,
    hitRadius: 1650,
    symbol: "⌖",
  },
  turret: {
    draw: drawTurret,
    textureSize: 96,
    displaySize: 54,
    selectionRadius: 24,
    hitRadius: 600,
    symbol: "◈",
  },
};
