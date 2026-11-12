import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  outputDir: "test-results/development",
  testIgnore: "**/production.spec.ts",
  fullyParallel: false,
  // Match the isolated maintainer container's two-CPU allocation.
  workers: 2,
  // Software WebGL can stall an evaluation beyond the default five seconds.
  // Retain exact assertions and scenario timeouts while allowing that reply.
  expect: { timeout: 15000 },
  use: {
    baseURL: "http://127.0.0.1:5173",
    // Exercise the supported GPU API in isolated/headless environments too.
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { browserName: "chromium", viewport: { width: 1366, height: 768 } },
    },
    {
      name: "large-desktop",
      use: { browserName: "chromium", viewport: { width: 1920, height: 1080 } },
    },
  ],
  webServer: {
    command: "pnpm dev --host 127.0.0.1",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: !process.env.CI,
  },
});
