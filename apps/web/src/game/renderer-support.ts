/** Acquire the exact WebGL context Phaser will use before starting any game. */
export function createWebGLCanvas(): {
  canvas: HTMLCanvasElement;
  context: WebGLRenderingContext;
} | null {
  const canvas = document.createElement("canvas");
  try {
    // Match the existing opaque, antialiased Phaser renderer settings.
    const context = canvas.getContext("webgl", {
      alpha: false,
      antialias: true,
      depth: true,
      stencil: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
      powerPreference: "default",
    });
    if (!context || context.isContextLost()) return null;
    return { canvas, context };
  } catch {
    // Browsers may reject graphics creation by returning null or throwing.
    return null;
  }
}

/** Keep the unsupported-device path usable without booting match controls. */
export function showWebGLUnavailable(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "#app button",
  ))
    button.disabled = true;
  const screen = document.getElementById("start-screen")!;
  screen.innerHTML = `
    <section id="webgl-unavailable" class="start-card" role="alert" aria-labelledby="graphics-title">
      <span class="eyebrow">BRANCH & CONQUER</span>
      <h2 id="graphics-title" tabindex="-1">WebGL required.</h2>
      <p class="start-intro">This game needs WebGL graphics. Update your browser and enable graphics acceleration, then try again.</p>
      <div class="briefing"><button id="retry-graphics" class="primary-button">Retry <span aria-hidden="true">↗</span></button></div>
      <div class="support-actions"><a href="https://get.webgl.org/" target="_blank" rel="noopener noreferrer">Check WebGL support ↗</a></div>
    </section>
  `;
  screen.hidden = false;
  document.getElementById("message")!.textContent =
    "WebGL graphics are unavailable.";
  document
    .getElementById("retry-graphics")!
    .addEventListener("click", () => window.location.reload());
  document.getElementById("graphics-title")!.focus();
}
