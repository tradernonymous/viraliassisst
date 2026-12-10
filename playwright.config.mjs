import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/ui",
  timeout: 45000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4398",
    headless: true,
    viewport: { width: 1440, height: 1000 }
  },
  webServer: {
    command: "node scripts/avs.mjs studio --no-open --port 4398",
    url: "http://127.0.0.1:4398",
    reuseExistingServer: true,
    timeout: 30000
  }
});
