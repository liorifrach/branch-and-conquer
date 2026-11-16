import { afterEach, expect, test, vi } from "vitest";
import { createWebGLCanvas } from "../../apps/web/src/game/renderer-support";

afterEach(() => vi.unstubAllGlobals());
test.each(["null", "throws", "lost", "supported"])(
  "WebGL context boundary: %s",
  (mode) => {
    const canvas = {
      getContext: vi.fn(() => {
        if (mode === "throws")
          throw new DOMException("rejected", "NotSupportedError");
        return mode === "null"
          ? null
          : { isContextLost: () => mode === "lost" };
      }),
    };
    vi.stubGlobal("document", { createElement: vi.fn(() => canvas) });
    expect(createWebGLCanvas()).toBe(mode === "supported" ? canvas : null);
    expect(canvas.getContext).toHaveBeenCalledWith(
      "webgl",
      expect.objectContaining({
        alpha: false,
        antialias: true,
        preserveDrawingBuffer: false,
      }),
    );
  },
);
