import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:4322",
    browserName: "chromium",
    // Deterministic English browser preference: without a stored choice the
    // site detects the browser language, and most tests assert English.
    locale: "en-US",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4322",
    url: "http://127.0.0.1:4322",
    reuseExistingServer: false,
    // Astro 7.2+ auto-backgrounds the preview server when it detects an AI
    // agent, which would make this process exit before serving. Keep it in
    // the foreground so Playwright owns its lifecycle.
    env: { ASTRO_PREVIEW_BACKGROUND: "0" },
  },
});
