import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testMatch: ["**/complete-match.spec.ts", "**/full-match.spec.ts"],
  outputDir: "test-results/match",
});
